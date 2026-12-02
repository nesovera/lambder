/**
 * A request as a Cloudflare Worker receives it, as the event Lambder reads:
 * API Gateway's payload format 2.0, which is what the server's request path
 * and every handler's `ctx.event` already speak. The Worker stands where a
 * gateway stands on Lambda, so this module is that gateway's side of the
 * event: the request's own method, path, query, headers and cookies, the
 * visitor's address as Cloudflare observed it, and the body, read no further
 * than a limit. Lambder.getWorkerHandler runs it (see LambderWorkerHandler).
 *
 * Server-only. It reads the request through the Fetch API alone, but it is
 * written for Cloudflare's runtime: the visitor's address and the request's
 * id are two headers Cloudflare's network writes, and anywhere that network
 * is not in front (a local run, another runtime) they are whatever the
 * client sent.
 */

import type { APIGatewayProxyEventV2, Context } from "aws-lambda";
import type { IncomingRequestCfProperties } from "@cloudflare/workers-types";
import { bytesToBase64 } from "../shared/util/LambderBase64.js";
import { LAMBDER_WORKER_API_ID } from "../shared/wire/LambderEventApiIds.js";

/**
 * The most a request's body may weigh unless the app says otherwise: what a
 * Lambda invocation takes (6 MB), so an app answers a large request the same
 * way wherever it runs. A Worker's own limit is far above it, and the body is
 * held in memory whole.
 */
export const DEFAULT_WORKER_MAX_REQUEST_BYTES = 6 * 1024 * 1024;

/**
 * The header Cloudflare's network writes with the address the request came
 * from, on every request it hands a Worker; a Worker has no other way to
 * learn it. On a request another Worker of the same zone sent, it is the
 * address that Worker passed on. A runtime with no such network in front (a
 * local run) hands on the header the client sent, or none.
 */
const CLIENT_IP_HEADER = "cf-connecting-ip";

/**
 * The header Cloudflare's network writes with the request's Ray ID, the id
 * its own logs and its error pages name the request by.
 */
const RAY_ID_HEADER = "cf-ray";

/** A Ray ID as an invocation's request id: what a log line and a crash report may carry as it is. */
const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{1,128}$/;

/**
 * The request's id: its Ray ID, so the call summary and a crash report name
 * the request as Cloudflare's own logs do; a random one where the request
 * carries none (a local run, another runtime).
 */
export const workerRequestIdOf = (request: Request): string => {
    const rayId = request.headers.get(RAY_ID_HEADER) ?? "";
    return REQUEST_ID_PATTERN.test(rayId) ? rayId : crypto.randomUUID();
};

/**
 * The request's body, whole, or null when it is longer than `maxBytes`. A
 * request with no body reads as no bytes.
 *
 * A declared length over the limit is refused unread. The length is the
 * sender's word, though, and a chunked body declares none, so the bytes are
 * counted as they arrive and the read stops at the limit.
 */
export const readWorkerRequestBody = async (request: Request, maxBytes: number): Promise<Uint8Array | null> => {
    if(request.body === null) return new Uint8Array(0);
    const declared = Number(request.headers.get("content-length") ?? "");
    if(Number.isFinite(declared) && declared > maxBytes) return null;

    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for(;;){
        const { done, value } = await reader.read();
        if(done) break;
        size += value.byteLength;
        if(size > maxBytes){
            await reader.cancel();
            return null;
        }
        chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for(const chunk of chunks){
        body.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return body;
};

/**
 * Whether a body of this type is handed over as text, much as an HTTP API
 * and a Function URL decide it: text, JSON, JavaScript and XML are, and every
 * other type, a form's `application/x-www-form-urlencoded` included, is
 * handed over as base64. The server reads both, and a handler that reads
 * `ctx.event.body` itself goes by `isBase64Encoded`, as behind a gateway.
 */
const isDeliveredAsText = (contentType: string | null): boolean => {
    const type = (contentType ?? "").split(";")[0]!.trim().toLowerCase();
    return type.startsWith("text/")
        || type === "application/json" || type === "application/javascript" || type === "application/xml"
        || type.endsWith("+json") || type.endsWith("+xml");
};

/**
 * What the visitor's browser said it accepts, where the runtime kept it.
 * Cloudflare's network rewrites Accept-Encoding to what it accepts itself
 * before a Worker sees the request, and keeps the visitor's own value on
 * `request.cf`. An answer Lambder compresses goes to the visitor as it is
 * (see workerResponseOf), so the encoding has to be one the visitor asked
 * for, not one the network did.
 */
const clientAcceptEncodingOf = (request: Request & { cf?: Partial<IncomingRequestCfProperties> }): string | null => {
    const value = request.cf?.clientAcceptEncoding;
    return typeof value === "string" ? value : null;
};

/** The bytes as the text they are, or null when they are not UTF-8: text is never handed over with a byte replaced. */
const utf8TextOf = (bytes: Uint8Array): string | null => {
    try {
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
        return null;
    }
};

/**
 * The event for a request and the body read from it.
 *
 * - The path and the query string are the request URL's own, still
 *   percent-encoded: the server decodes the path once (LambderRequestPath),
 *   as it does a Function URL's. The URL is one the runtime has already
 *   normalized, as every URL is: its `.` and `..` segments are resolved,
 *   written encoded (`%2e%2e`) or not, and a backslash is a slash.
 * - The headers are the request's own, but for Accept-Encoding, which is the
 *   visitor's where the runtime kept it (see clientAcceptEncodingOf). The
 *   Cookie header is also handed over split into its pairs, where a 2.0
 *   event carries cookies.
 * - `requestContext.http.sourceIp`, the address `ctx.ip` reads when no
 *   trusted header names one, is the one Cloudflare observed.
 * - `requestContext.apiId` is LAMBDER_WORKER_API_ID, which is how the server
 *   knows a Worker handler built the event.
 */
export const workerEventOf = (request: Request, body: Uint8Array, requestId: string): APIGatewayProxyEventV2 => {
    const url = new URL(request.url);
    const headers: Record<string, string> = {};
    // A Headers object hands its names over lowercased, and a repeated
    // header as one value, comma-joined: the shape a 2.0 event's headers have.
    request.headers.forEach((value, name) => { headers[name] = value; });
    headers.host ??= url.host;
    const clientAcceptEncoding = clientAcceptEncodingOf(request);
    if(clientAcceptEncoding !== null) headers["accept-encoding"] = clientAcceptEncoding;
    const cookies = (headers.cookie ?? "").split(";").map((pair) => pair.trim()).filter(Boolean);

    const text = body.byteLength > 0 && isDeliveredAsText(request.headers.get("content-type")) ? utf8TextOf(body) : null;
    const now = Date.now();
    return {
        version: "2.0",
        routeKey: "$default",
        rawPath: url.pathname,
        rawQueryString: url.search.slice(1),
        headers,
        ...(cookies.length ? { cookies } : {}),
        requestContext: {
            accountId: "",
            apiId: LAMBDER_WORKER_API_ID,
            domainName: url.hostname,
            domainPrefix: url.hostname.split(".")[0] ?? "",
            http: {
                method: request.method,
                path: url.pathname,
                protocol: "HTTP/1.1",
                sourceIp: request.headers.get(CLIENT_IP_HEADER) ?? "",
                userAgent: request.headers.get("user-agent") ?? "",
            },
            requestId,
            routeKey: "$default",
            stage: "$default",
            time: new Date(now).toISOString(),
            timeEpoch: now,
        },
        ...(body.byteLength === 0 ? {} : text !== null ? { body: text } : { body: bytesToBase64(body) }),
        isBase64Encoded: body.byteLength > 0 && text === null,
    };
};

/**
 * How long a Worker's invocation says it has left. A Worker answering a
 * request has no deadline on the clock to count down to (what it is limited
 * in is CPU time), so this is the plausible figure Lambder's own local
 * context gives rather than a countdown.
 */
const WORKER_REMAINING_MILLISECONDS = 30_000;

/**
 * The Lambda context a Worker's invocation runs under: the request's id, and
 * the fields a handler or a crash report might read, filled plausibly. A
 * Worker has no function ARN, log group or memory setting of Lambda's kind.
 */
export const workerLambdaContextOf = (requestId: string): Context => ({
    callbackWaitsForEmptyEventLoop: false,
    functionName: "lambder-worker",
    functionVersion: "$LATEST",
    invokedFunctionArn: "",
    memoryLimitInMB: "128",
    awsRequestId: requestId,
    logGroupName: "",
    logStreamName: "",
    getRemainingTimeInMillis: () => WORKER_REMAINING_MILLISECONDS,
    done: () => {},
    fail: () => {},
    succeed: () => {},
});
