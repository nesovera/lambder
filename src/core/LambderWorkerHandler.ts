/**
 * A Lambder server as a Cloudflare Worker: the object a Worker's module
 * exports as its default, whose `fetch` the runtime calls with each request.
 * The request is handed to the server's own handler as the event a gateway
 * would have delivered (LambderWorkerEvent), and the handler's answer goes
 * back as a Response. Nothing of the server runs differently for it: the
 * routes, the API pipeline, the hooks and the finalization are the ones a
 * Lambda runs.
 *
 * Server-only. `@cloudflare/workers-types` is a development dependency: the
 * code below is written against Cloudflare's types, and nothing this module
 * exports names one, since in a project without the package such a name would
 * read as `any`. The exported types are the handler's own, each the narrowest
 * that Cloudflare's `ExportedHandler`, `ExecutionContext` and `Request`
 * satisfy, and tests/package/worker-types.test.ts holds the built package to
 * Cloudflare's.
 */

import { AsyncLocalStorage } from "async_hooks";
import type { ResponseInit as WorkerResponseInit } from "@cloudflare/workers-types";
import { base64ToBytes } from "../shared/util/LambderBase64.js";
import type { LambderHandler } from "./LambderCreateOptions.js";
import type { LambderHttpResponse } from "./LambderResponse.js";
import {
    DEFAULT_WORKER_MAX_REQUEST_BYTES,
    readWorkerRequestBody,
    workerEventOf,
    workerLambdaContextOf,
    workerRequestIdOf,
} from "./LambderWorkerEvent.js";

declare global {
    // Cloudflare's own shape for it: merging with a global namespace takes a
    // namespace, and an interface with nothing in it yet.
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Cloudflare {
        /**
         * The project's bindings: where Cloudflare's own types put them, and
         * what `wrangler types` fills in. Declared empty here, to merge with
         * the project's, so the types below can default to it.
         */
        // eslint-disable-next-line @typescript-eslint/no-empty-object-type
        interface Env {}
    }
}

/** What a Worker's runtime hands `fetch` beside the request and the bindings: the part of Cloudflare's ExecutionContext a handler is given here. */
export type LambderWorkerExecutionContext = {
    /** Keeps the Worker running until the promise settles, after the answer has gone out. */
    waitUntil(promise: Promise<unknown>): void;
};

export type LambderWorkerHandlerOptions = {
    /**
     * The most a request's body may weigh, in bytes; a longer one is answered
     * 413 before the server sees the request. Default: 6 MB, what a Lambda
     * invocation takes, so an app refuses the same requests wherever it runs.
     * The body is held in memory whole, and a Worker has 128 MB of it.
     */
    maxRequestBytes?: number;
};

/** What Lambder.getWorkerHandler returns: a Worker module's default export. `TEnv` is the Worker's bindings, as its `fetch` is handed them. */
export type LambderWorkerHandler<TEnv = Cloudflare.Env> = {
    fetch(request: Request, env: TEnv, ctx: LambderWorkerExecutionContext): Promise<Response>;
};

/** The request a Worker is answering, as its runtime handed it over. */
export type LambderWorkerRequest<TEnv = Cloudflare.Env, TContext extends LambderWorkerExecutionContext = LambderWorkerExecutionContext> = {
    /**
     * The request itself, for what the render context does not carry (its
     * `cf` properties). Its body has been read: `ctx.rawBody`, `ctx.post` and
     * `ctx.event.body` have it.
     */
    request: Request;
    /** The Worker's bindings. */
    env: TEnv;
    /** The Worker's execution context, for `waitUntil`. */
    ctx: TContext;
};

/** The async context a Worker handler opens around each request it hands the server. */
const workerRequestScope = new AsyncLocalStorage<LambderWorkerRequest<unknown>>();

/**
 * The request the calling code is answering on a Worker, from anywhere under
 * it (a route or API handler, a hook, a guard, a library they call); null
 * anywhere else, a Lambda included, so code that runs on both asks and
 * branches.
 *
 * The bindings are the project's own (`Cloudflare.Env`, which `wrangler
 * types` generates), so a binding it does not declare is a type error. A
 * project that keeps its bindings in a type of its own names it as `TEnv`,
 * and one that has Cloudflare's types names its `ExecutionContext` as
 * `TContext` for all of it; nothing checks a type argument named here.
 */
export const currentWorkerRequest = <
    TEnv = Cloudflare.Env,
    TContext extends LambderWorkerExecutionContext = LambderWorkerExecutionContext,
>(): LambderWorkerRequest<TEnv, TContext> | null =>
    // Only a Worker handler opens the scope, with what its runtime handed it.
    (workerRequestScope.getStore() as LambderWorkerRequest<TEnv, TContext> | undefined) ?? null;

/** The statuses whose answers carry no body, which a Response refuses to be built with one for. */
const BODILESS_STATUSES: readonly number[] = [204, 205, 304];

/**
 * The server's answer as the Response a Worker returns.
 *
 * An answer the server compressed (the app named `compression`, a handler
 * forced it, or a handler wrote its own Content-Encoding) is handed over as
 * it is: `encodeBody: "manual"` tells the runtime the body is already in the
 * encoding its header names, where it would otherwise compress the
 * compressed bytes again.
 */
export const workerResponseOf = (answer: LambderHttpResponse, method: string): Response => {
    // The answer to a 2.0 event: single-value headers and a cookies array.
    const headers = new Headers(answer.headers);
    for(const cookie of answer.cookies ?? []) headers.append("set-cookie", cookie);

    const bodiless = method.toUpperCase() === "HEAD" || BODILESS_STATUSES.includes(answer.statusCode) || answer.body === "";
    // The bytes in an array of their own: the decoder's may be a view onto
    // memory it shares, which a Response body is not typed to take.
    const body = bodiless ? null : answer.isBase64Encoded ? new Uint8Array(base64ToBytes(answer.body)) : answer.body;
    const encoding = (headers.get("content-encoding") ?? "").trim().toLowerCase();
    const init: ResponseInit & Pick<WorkerResponseInit, "encodeBody"> = {
        status: answer.statusCode,
        headers,
        ...(body !== null && encoding !== "" && encoding !== "identity" ? { encodeBody: "manual" } : {}),
    };
    return new Response(body, init);
};

/** The answer to a request whose body is over the limit: the server never sees the request. */
const requestTooLargeResponse = (): Response =>
    new Response("Request body too large.", {
        status: 413,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });

/** The Worker handler over a server's handler (Lambder.getHandler()). See Lambder.getWorkerHandler. */
export const workerHandlerOf = <TEnv = Cloudflare.Env>(handler: LambderHandler, options: LambderWorkerHandlerOptions = {}): LambderWorkerHandler<TEnv> => {
    const maxRequestBytes = options.maxRequestBytes ?? DEFAULT_WORKER_MAX_REQUEST_BYTES;
    if(!Number.isSafeInteger(maxRequestBytes) || maxRequestBytes < 0){
        throw new Error(`Lambder: getWorkerHandler's maxRequestBytes must be a whole number of bytes, zero or more (got ${String(maxRequestBytes)})`);
    }
    return {
        async fetch(request, env, ctx){
            const body = await readWorkerRequestBody(request, maxRequestBytes);
            if(body === null) return requestTooLargeResponse();
            const requestId = workerRequestIdOf(request);
            const event = workerEventOf(request, body, requestId);
            const answer = await workerRequestScope.run({ request, env, ctx }, () => handler(event, workerLambdaContextOf(requestId)));
            return workerResponseOf(answer, request.method);
        },
    };
};
