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
import type { LambderHandler } from "./LambderCreateOptions.js";
import type { LambderHttpResponse } from "./LambderResponse.js";
declare global {
    namespace Cloudflare {
        /**
         * The project's bindings: where Cloudflare's own types put them, and
         * what `wrangler types` fills in. Declared empty here, to merge with
         * the project's, so the types below can default to it.
         */
        interface Env {
        }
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
export declare const currentWorkerRequest: <TEnv = Cloudflare.Env, TContext extends LambderWorkerExecutionContext = LambderWorkerExecutionContext>() => LambderWorkerRequest<TEnv, TContext> | null;
/**
 * The server's answer as the Response a Worker returns.
 *
 * An answer the server compressed (the app named `compression`, a handler
 * forced it, or a handler wrote its own Content-Encoding) is handed over as
 * it is: `encodeBody: "manual"` tells the runtime the body is already in the
 * encoding its header names, where it would otherwise compress the
 * compressed bytes again.
 */
export declare const workerResponseOf: (answer: LambderHttpResponse, method: string) => Response;
/** The Worker handler over a server's handler (Lambder.getHandler()). See Lambder.getWorkerHandler. */
export declare const workerHandlerOf: <TEnv = Cloudflare.Env>(handler: LambderHandler, options?: LambderWorkerHandlerOptions) => LambderWorkerHandler<TEnv>;
