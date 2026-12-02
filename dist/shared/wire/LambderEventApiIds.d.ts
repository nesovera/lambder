/**
 * The `requestContext.apiId` of an event LambderInvokeCaller synthesizes, and
 * what the server reads to tell a Lambda invoke from a gateway's request.
 *
 * A gateway writes its own id there: API Gateway and a Function URL both
 * generate theirs as lowercase letters and digits, so no request through one
 * arrives carrying this hyphenated value, whatever headers it sends. Only a
 * Lambda invoke delivers an event whose sender wrote the id, and a Lambda
 * invoke is authorized by IAM. Declared in shared because the invoke caller
 * writes it and the server reads it, and the two must agree byte for byte.
 */
export declare const LAMBDER_INVOKE_API_ID = "lambder-invoke";
/**
 * The `requestContext.apiId` of a browser-shaped event Lambder synthesizes
 * (lambder/testing, lambderHandlerTransport): a request standing for one a
 * gateway delivered, not an invoke. Hyphenated like LAMBDER_INVOKE_API_ID,
 * so no gateway's event carries it either.
 *
 * The server reads it, like the invoke id, as "Lambder's own event builder
 * wrote this": that builder always delivers a 2.0 event's path decoded, so
 * the path is not decoded a second time whatever host the request names, a
 * Function URL's included. An invoker that writes it gains nothing: it
 * writes the whole event, the path included, either way. Declared beside the
 * invoke id for the same reason: the builder writes it and the server reads
 * it.
 */
export declare const LAMBDER_LOCAL_API_ID = "lambder-local";
/**
 * The `requestContext.apiId` of the event a Worker handler builds from the
 * request its runtime handed it (Lambder.getWorkerHandler): a request that
 * came in over HTTP, delivered by a Worker where a gateway would have
 * delivered it. Hyphenated like the two ids above, so no gateway's event
 * carries it.
 *
 * The server reads it for three things. Its path is still percent-encoded,
 * as a Function URL's is, so the server decodes it, once, whatever host the
 * Worker answers at. Its trusted forwarding headers are read only on a
 * request that carries the origin proof, since nothing else in front of a
 * Worker writes them but the visitor (see createContext). And its answer is
 * compressed only when the app names `compression`, since the network in
 * front of a Worker compresses what the Worker answers (see `compression`
 * at create()). An invoker that writes it on a Lambda gains nothing: it
 * writes the whole event either way. Declared beside the other two for the same reason: the
 * builder writes it and the server reads it.
 */
export declare const LAMBDER_WORKER_API_ID = "lambder-worker";
/**
 * The request id of the invocation that made an invoke, when it runs under a
 * Lambder handler: the invoke event builder writes it, and the callee's call
 * summary records it as its parentRequestId, so a query over both functions'
 * logs joins a call to the calls it made. The server reads it only from an
 * invoke (LAMBDER_INVOKE_API_ID), whose event no gateway lets a client write.
 * Declared here, beside the ids, because the builder writes it and the
 * server reads it.
 */
export declare const LAMBDER_PARENT_REQUEST_HEADER = "x-lambder-parent-request-id";
