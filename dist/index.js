import Lambder from './core/Lambder.js';
export default Lambder;
export { initLambder } from './core/Lambder.js';
// Modules: guards and rate-limit policies a part of an app declares for its own endpoints.
export { LambderApiModule } from './core/LambderApiModule.js';
// How an endpoint is named, and where a call to it goes.
export { apiCallPath, apiNameOfCallPath, splitApiName, isGroupName, isActionName, LAMBDER_API_NAME_SEGMENT, LAMBDER_CALLER_MEMBER_NAMES, LAMBDER_RESERVED_GROUP_NAMES, LAMBDER_RESERVED_ACTION_NAMES, } from './shared/wire/LambderApiNames.js';
export { default as LambderCaller } from "./client/LambderCaller.js";
export { createIdempotencyKey, createIdempotencyKeyScope } from "./shared/wire/LambderIdempotencyKeyScope.js";
// Transports: how a caller reaches a server (fetch in production, a handler in-process for tests, a cookie jar over either)
export { lambderFetchTransport } from "./client/lambderFetchTransport.js";
export { buildTransportEnvelope, LambderTransportFailure, isLambderTransportFailure } from "./shared/transport/LambderApiTransport.js";
export { lambderCookieJarTransport } from "./shared/transport/lambderCookieJarTransport.js";
export { LambderCookieJar, parseSetCookie } from "./shared/transport/LambderCookieJar.js";
export { LambderExpiringMap, LambderExpiringMapFullError } from "./shared/util/LambderExpiringMap.js";
// Waiting longer after each failure, once: what the upload runner and an app's own retrying code climb.
export { LambderBackoffTimer } from "./shared/util/LambderBackoffTimer.js";
// Signed claims tokens, and the keyed digest, random secret and random code for the secrets an app stores.
export { LambderSignedClaims, keyedDigest, randomSecret, randomCode } from "./shared/util/LambderSignedClaims.js";
export { constantTimeEquals } from "./shared/util/LambderTextDigest.js";
export { lambderHandlerTransport } from "./invoke/lambderHandlerTransport.js";
export { synthesizeLambdaHttpEvent, decodeLambdaHttpResult, localLambdaContext, LAMBDER_INVOKE_HEADER, LAMBDER_INVOKED_BY_HEADER, LAMBDER_PARENT_REQUEST_HEADER, LAMBDER_INVOKE_PROTOCOL, } from "./invoke/LambderLambdaEvent.js";
// The server as a Cloudflare Worker (lambder.getWorkerHandler()), and the request a Worker is answering.
export { currentWorkerRequest } from "./core/LambderWorkerHandler.js";
// The API core: the request, answer, envelope and pipeline both the server and the mock runtime run
export { LambderApiPipeline } from "./api/LambderApiPipeline.js";
export { readApiEnvelope, readApiEnvelopeText, restoreCompressedPayload } from "./api/LambderApiRequest.js";
export { toHttpAnswer } from "./api/LambderApiAnswer.js";
export { LambderAnswerHeaders, getAnswerHeader, setAnswerHeader, addAnswerHeader } from "./shared/wire/LambderAnswerHeaders.js";
export { createApiCallContext } from "./api/LambderApiCallContext.js";
// Per-endpoint signatures: what a client build ships with, digested from the server's own registrations.
export { apiSignatureOf } from "./api/LambderApiSignature.js";
export { apiNameKeyOf, lookupApiSignature, readApiSignature, API_SIGNATURE_HEX_LENGTH, extensibleEnum } from "./shared/wire/LambderApiSignatureMap.js";
export { RELOAD_LOOP_WINDOW_MS } from "./client/LambderReloadLoopBreaker.js";
export { compareDottedVersions, isDottedVersion } from "./shared/wire/LambderVersionOrder.js";
export { successEnvelope, refusalEnvelope, plainRefusalEnvelope, envelopeAnswer, refusalAnswer, validationAnswer, apiNotFoundAnswer, sessionExpiredAnswer, versionExpiredAnswer, invalidPayloadAnswer, crashAnswer, API_ANSWER_CONTENT_TYPE, } from "./api/LambderApiEnvelope.js";
export { LambderApiValidationRefusal, isLambderApiValidationRefusal } from "./api/LambderApiValidationRefusal.js";
export { LambderApiOutputValidationError } from "./api/LambderApiOutputValidationError.js";
export { checkedRefusal } from "./api/LambderApiRefusals.js";
// Calling a Lambder app from another lambda (server-only: the Lambda SDK, zlib)
export { LambderInvokeError, isLambderInvokeError } from "./invoke/LambderInvokeOutcome.js";
export { default as LambderInvokeCaller, LAMBDER_INVOKE_MAX_EVENT_BYTES, } from "./invoke/LambderInvokeCaller.js";
// A crash described for a caller allowed to see it (the envelope's `crash` field)
export { describeCrash, errorFromCrashDetail } from "./shared/wire/LambderCrashDetail.js";
// Typed API refusals (isomorphic: shared code may throw them from anywhere)
export { LambderApiRefusal, isLambderApiRefusal, isLambderRefusalCode, refuse, refusalMessageOf, LAMBDER_REFUSAL_CODES } from "./shared/wire/LambderApiRefusal.js";
export { isObjectPayload } from "./shared/wire/LambderObjectPayload.js";
export { default as LambderResponseBuilder } from "./core/LambderResponseBuilder.js";
export { default as LambderResolver } from "./core/LambderResolver.js";
export { default as LambderSessionManager } from "./session/LambderSessionManager.js";
export { default as LambderSessionController } from "./session/LambderSessionController.js";
export { DEFAULT_SESSION_TOKEN_COOKIE_KEY, DEFAULT_SESSION_CSRF_COOKIE_KEY } from "./shared/wire/LambderSessionCookieNames.js";
export { LambderMemorySessionStore } from "./stores/LambderMemorySessionStore.js";
export { LambderWebCrypto, LambderPlainSessionCrypto, isWebCryptoAvailable } from "./session/LambderSessionCrypto.js";
export { LambderDdbSessionStore } from "./stores/LambderDdbSessionStore.js";
// Response model
export { LambderResponse, } from "./core/LambderResponse.js";
// Type-safe templating (tagged templates with auto-escaping)
export { html, xml, raw, jsonScript, escapeHtml, renderHtmlValue, LambderSafeHtml } from "./shared/LambderHtml.js";
// Comment-based HTML templating engine (build-pipeline-safe slots and conditionals, standalone)
export { LambderTemplatingEngine } from "./core/LambderTemplatingEngine.js";
export { LambderFiles } from "./core/LambderFiles.js";
export { LambderLocalFileSource } from "./stores/LambderLocalFileSource.js";
export { LambderS3FileSource } from "./stores/LambderS3FileSource.js";
export { LambderHttpFileSource } from "./stores/LambderHttpFileSource.js";
// Direct uploads: storage a browser posts a file to with a ticket the server
// signed, the schemas an app's ticket endpoint declares, and the browser runner.
export { LambderS3UploadBucket } from "./stores/LambderS3UploadBucket.js";
export { LambderMemoryUploadBucket } from "./stores/LambderMemoryUploadBucket.js";
export { checkUploadRule } from "./shared/contracts/LambderUploadBucket.js";
export { LambderUploadFileFactsSchema, LambderUploadTicketSchema } from "./shared/wire/LambderUploadSchemas.js";
export { refuseUnacceptedUpload } from "./shared/wire/LambderUploadRefusal.js";
export { LambderUploadRunner, LambderUploadError } from "./client/LambderUploadRunner.js";
// Compression: the option every site shares, and the one codec behind them all.
export { resolveCompressionOption, LAMBDER_ENCODINGS } from "./shared/wire/LambderCompressionOption.js";
// Brotli/gzip plus the bounded, length-verified restore every compressed
// value in Lambder (records at rest, request payloads) goes through.
export { compressText, restoreBytes, restoreText, LambderCompressionError, LAMBDER_RESTORE_FAILURES, } from "./shared/wire/LambderCompressionCodec.js";
export { LambderSessionDataRefreshError, LambderSessionReadError } from "./session/LambderSessionManager.js";
export { LambderSessionNotFoundError, LambderSessionAmbiguousError } from "./session/LambderSessionController.js";
export { LambderDdbCache } from "./stores/LambderDdbCache.js";
export { LambderMemoryCache } from "./stores/LambderMemoryCache.js";
export { LambderStorageBackedCache } from "./stores/LambderStorageBackedCache.js";
// Fixed-window rate limiting: the shared vocabulary, the DynamoDB limiter and the in-memory one
export { RATE_LIMIT_WINDOWS } from "./shared/contracts/LambderRateLimiter.js";
export { LambderDdbRateLimiter } from "./stores/LambderDdbRateLimiter.js";
export { LambderMemoryRateLimiter } from "./stores/LambderMemoryRateLimiter.js";
// Passwords at rest: argon2id PHC strings through node:crypto
export { LambderPasswordHasher } from "./secrets/LambderPasswordHasher.js";
// One-shot secrets: codes and tokens handed out once and taken back once, the
// store interface they live in, and the DynamoDB and in-memory stores
export { LambderOneShotSecrets } from "./secrets/LambderOneShotSecrets.js";
export { LambderDdbOneShotSecretStore } from "./stores/LambderDdbOneShotSecretStore.js";
export { LambderMemoryOneShotSecretStore } from "./stores/LambderMemoryOneShotSecretStore.js";
export { LambderDdbIdempotencyStore } from "./stores/LambderDdbIdempotencyStore.js";
export { LambderMemoryIdempotencyStore } from "./stores/LambderMemoryIdempotencyStore.js";
// Declarative per-API policies: guards
export { lambderGuard, lambderRateLimitKey } from "./core/LambderPolicyBuilders.js";
export { lambderGuardBuilder } from "./api/LambderApiGuards.js";
// Declarative per-API policies: declared refusals
export { LambderApiRefusalValidationError } from "./api/LambderApiRefusals.js";
// Declarative per-API policies: rate limits
export { lambderRateLimitKeyBuilder, rateLimitRefusal, DEFAULT_RATE_LIMIT_REFUSAL } from "./api/LambderApiRateLimits.js";
// The declared options as plain data: what apiOptionEntries() reports and
// writeApiOptions writes, and the readers over the generated tables.
export { apiGuardParam, apiGuardParamExportName, apisWithGuard } from "./shared/wire/LambderApiOptionEntries.js";
// Typed translations (standalone, isomorphic)
export { createLambderI18n } from "./shared/LambderI18n.js";
export { resolveApiOutcome } from "./shared/wire/LambderApiOutcome.js";
export { createContext, isV2HttpEvent } from "./core/LambderContext.js";
// Request payload compression: the wire format LambderCaller and the server share.
export { COMPRESSED_PAYLOAD_GZ_FIELD, COMPRESSED_PAYLOAD_BR_FIELD, COMPRESSED_PAYLOAD_BYTES_FIELD, DEFAULT_REQUEST_COMPRESSION_SETTINGS, DEFAULT_MAX_RESTORED_PAYLOAD_BYTES, 
// The Brotli twin of the browser's compressPayloadGzip, and its defaults.
DEFAULT_INVOKE_REQUEST_COMPRESSION_SETTINGS, compressPayloadBrotli, } from "./shared/wire/LambderRequestPayload.js";
// Cookies (ctx.setCookie / ctx.clearCookie build on these; exported for code holding a LambderResponse)
export { serializeCookie, serializeClearCookie, resolveCookieDomain } from "./shared/wire/LambderCookie.js";
