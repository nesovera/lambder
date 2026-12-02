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
/**
 * The most a request's body may weigh unless the app says otherwise: what a
 * Lambda invocation takes (6 MB), so an app answers a large request the same
 * way wherever it runs. A Worker's own limit is far above it, and the body is
 * held in memory whole.
 */
export declare const DEFAULT_WORKER_MAX_REQUEST_BYTES: number;
/**
 * The request's id: its Ray ID, so the call summary and a crash report name
 * the request as Cloudflare's own logs do; a random one where the request
 * carries none (a local run, another runtime).
 */
export declare const workerRequestIdOf: (request: Request) => string;
/**
 * The request's body, whole, or null when it is longer than `maxBytes`. A
 * request with no body reads as no bytes.
 *
 * A declared length over the limit is refused unread. The length is the
 * sender's word, though, and a chunked body declares none, so the bytes are
 * counted as they arrive and the read stops at the limit.
 */
export declare const readWorkerRequestBody: (request: Request, maxBytes: number) => Promise<Uint8Array | null>;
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
export declare const workerEventOf: (request: Request, body: Uint8Array, requestId: string) => APIGatewayProxyEventV2;
/**
 * The Lambda context a Worker's invocation runs under: the request's id, and
 * the fields a handler or a crash report might read, filled plausibly. A
 * Worker has no function ARN, log group or memory setting of Lambda's kind.
 */
export declare const workerLambdaContextOf: (requestId: string) => Context;
