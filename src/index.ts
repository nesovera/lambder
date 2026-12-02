import Lambder from './core/Lambder.js';

export default Lambder;
export { initLambder } from './core/Lambder.js';
// The created hook's parameter is the instance, so it is declared beside the class.
export type { LambderCreatedHook, LambderInitCreateOptions } from './core/Lambder.js';
// The declaration builders an instance and a module hand out, each a named
// type, so an app's declaration files name a builder rather than spelling it,
// and the context the handler a builder takes is handed.
export type {
    LambderDefineApi,
    LambderDefineApiGroup,
    LambderDefineLazyApiGroup,
    LambderApiHandlerContext,
} from './core/LambderApiBuilders.js';
// Modules: guards and rate-limit policies a part of an app declares for its own endpoints.
export { LambderApiModule } from './core/LambderApiModule.js';
export type { LambderApiModuleOptions, LambderApiModuleOptionChecks, LambderModuleAppTypes } from './core/LambderApiModule.js';
export type { LambderApiModuleDeclarations } from './api/LambderApiModules.js';
// Endpoints as values: what defineApi, defineApiGroup, lazyApiGroup and registerApiGroups build and read.
export type {
    LambderAppTypes,
    LambderPlainAppTypes,
    LambderApiDeclaration,
    LambderApiDeclarations,
    LambderApiGroup,
    LambderLazyApiGroup,
    LambderRegistrableApiGroup,
    LambderApiModeOf,
    LambderEntryOf,
    LambderContractOfGroups,
    LambderRegisteredGroupsCheck,
    // The checks the builders' signatures intersect onto what they take: an
    // app's declaration file names them wherever it writes a builder out.
    LambderActionNamesCheck,
    LambderGroupNameCheck,
    LambderGroupPartsCheck,
    LambderMergedParts,
    LambderPublicSessionPolicyCheck,
    LambderSessionModeCheck,
} from './api/LambderApiDeclarations.js';
// How an endpoint is named, and where a call to it goes.
export {
    apiCallPath,
    apiNameOfCallPath,
    splitApiName,
    isGroupName,
    isActionName,
    LAMBDER_API_NAME_SEGMENT,
    LAMBDER_CALLER_MEMBER_NAMES,
    LAMBDER_RESERVED_GROUP_NAMES,
    LAMBDER_RESERVED_ACTION_NAMES,
} from './shared/wire/LambderApiNames.js';
export type { LambderReservedGroupName, LambderReservedActionName } from './shared/wire/LambderApiNames.js';
export type { LambderContractGroupsOf, LambderContractNamesInGroup, LambderContractActionOf } from './shared/wire/LambderApiGroupCalls.js';
export { default as LambderCaller } from "./client/LambderCaller.js";
export type { LambderApiOutcome, LambderApiFailureReason, LambderValidationError, LambderCallOptions, LambderCallerOptions, LambderGuardInputsProvider, LambderProvidedGuardInputs, LambderLogListHandler, LambderCallerEndpoint, LambderCallerGroupCalls, LambderCallerMembers } from "./client/LambderCaller.js";
export { createIdempotencyKey, createIdempotencyKeyScope } from "./shared/wire/LambderIdempotencyKeyScope.js";
export type { LambderIdempotencyKeyScope } from "./shared/wire/LambderIdempotencyKeyScope.js";

// Transports: how a caller reaches a server (fetch in production, a handler in-process for tests, a cookie jar over either)
export { lambderFetchTransport } from "./client/lambderFetchTransport.js";
export { buildTransportEnvelope, LambderTransportFailure, isLambderTransportFailure } from "./shared/transport/LambderApiTransport.js";
export { lambderCookieJarTransport } from "./shared/transport/lambderCookieJarTransport.js";
export type { LambderApiTransport, LambderApiTransportRequest, LambderTransportFailureReason } from "./shared/transport/LambderApiTransport.js";
export { LambderCookieJar, parseSetCookie } from "./shared/transport/LambderCookieJar.js";
export { LambderExpiringMap, LambderExpiringMapFullError } from "./shared/util/LambderExpiringMap.js";
// Waiting longer after each failure, once: what the upload runner and an app's own retrying code climb.
export { LambderBackoffTimer } from "./shared/util/LambderBackoffTimer.js";
export type { LambderBackoffTimerOptions } from "./shared/util/LambderBackoffTimer.js";
// Signed claims tokens, and the keyed digest, random secret and random code for the secrets an app stores.
export { LambderSignedClaims, keyedDigest, randomSecret, randomCode } from "./shared/util/LambderSignedClaims.js";
export type { LambderSignedClaimsOptions } from "./shared/util/LambderSignedClaims.js";
export { constantTimeEquals } from "./shared/util/LambderTextDigest.js";
export type { LambderStoredCookie } from "./shared/transport/LambderCookieJar.js";
export { lambderHandlerTransport } from "./invoke/lambderHandlerTransport.js";
export type { LambderHandlerTransportOptions } from "./invoke/lambderHandlerTransport.js";
export {
    synthesizeLambdaHttpEvent,
    decodeLambdaHttpResult,
    localLambdaContext,
    LAMBDER_INVOKE_HEADER,
    LAMBDER_INVOKED_BY_HEADER,
    LAMBDER_PARENT_REQUEST_HEADER,
    LAMBDER_INVOKE_PROTOCOL,
} from "./invoke/LambderLambdaEvent.js";
export type { LambderSynthesizedRequest, LambderLambdaHttpResult, LambderInvokeSession } from "./invoke/LambderLambdaEvent.js";
// The server as a Cloudflare Worker (lambder.getWorkerHandler()), and the request a Worker is answering.
export { currentWorkerRequest } from "./core/LambderWorkerHandler.js";
export type {
    LambderWorkerHandler,
    LambderWorkerHandlerOptions,
    LambderWorkerRequest,
    LambderWorkerExecutionContext,
} from "./core/LambderWorkerHandler.js";

// The API core: the request, answer, envelope and pipeline both the server and the mock runtime run
export { LambderApiPipeline } from "./api/LambderApiPipeline.js";
export type { LambderApiPipelineOptions, LambderApiSessionsConfig, LambderApiInputRefusal, LambderApiRunResult, LambderApiExec } from "./api/LambderApiPipeline.js";
export { readApiEnvelope, readApiEnvelopeText, restoreCompressedPayload } from "./api/LambderApiRequest.js";
export type { LambderApiRequest, LambderApiRequestInfo, LambderCompressedPayloadFields, LambderRestorePayloadResult } from "./api/LambderApiRequest.js";
export { toHttpAnswer } from "./api/LambderApiAnswer.js";
export type { LambderApiAnswer } from "./api/LambderApiAnswer.js";
export { LambderAnswerHeaders, getAnswerHeader, setAnswerHeader, addAnswerHeader } from "./shared/wire/LambderAnswerHeaders.js";
export { createApiCallContext } from "./api/LambderApiCallContext.js";
export type { LambderApiCallContext, LambderApiCallTrace, LambderResponseTools } from "./api/LambderApiCallContext.js";
export type { LambderApiDefinition } from "./api/LambderApiDefinition.js";
// Per-endpoint signatures: what a client build ships with, digested from the server's own registrations.
export { apiSignatureOf } from "./api/LambderApiSignature.js";
export type { LambderApiSignatureEntry } from "./api/LambderApiSignature.js";
export { apiNameKeyOf, lookupApiSignature, readApiSignature, API_SIGNATURE_HEX_LENGTH, extensibleEnum } from "./shared/wire/LambderApiSignatureMap.js";
export type { LambderApiSignatureMap } from "./shared/wire/LambderApiSignatureMap.js";
export { RELOAD_LOOP_WINDOW_MS } from "./client/LambderReloadLoopBreaker.js";
export { compareDottedVersions, isDottedVersion } from "./shared/wire/LambderVersionOrder.js";
export {
    successEnvelope, refusalEnvelope, plainRefusalEnvelope, envelopeAnswer, refusalAnswer, validationAnswer, apiNotFoundAnswer,
    sessionExpiredAnswer, versionExpiredAnswer, invalidPayloadAnswer, crashAnswer, API_ANSWER_CONTENT_TYPE,
} from "./api/LambderApiEnvelope.js";
export type { LambderValidationAnswerBody } from "./api/LambderApiEnvelope.js";
export { LambderApiValidationRefusal, isLambderApiValidationRefusal } from "./api/LambderApiValidationRefusal.js";
export { LambderApiOutputValidationError } from "./api/LambderApiOutputValidationError.js";
export { checkedRefusal } from "./api/LambderApiRefusals.js";

// Calling a Lambder app from another lambda (server-only: the Lambda SDK, zlib)
export { LambderInvokeError, isLambderInvokeError } from "./invoke/LambderInvokeOutcome.js";
export type {
    LambderInvokeOutcome,
    LambderInvokeFailure,
    LambderInvokeValidationFailure,
    LambderInvokeCrashFailure,
    LambderInvokePayloadTooLargeFailure,
    LambderInvokeEnvelopeFailure,
    LambderInvokeDeliveryFailure,
    LambderInvokeFailureReason,
    LambderInvokeFunctionError,
} from "./invoke/LambderInvokeOutcome.js";
export {
    default as LambderInvokeCaller,
    LAMBDER_INVOKE_MAX_EVENT_BYTES,
} from "./invoke/LambderInvokeCaller.js";
export type {
    LambderInvokeCallerOptions,
    LambderInvokeCallOptions,
    LambderInvokeFailureHandler,
    LambderInvokeCallCheck,
    LambderInvokeLogListHandler,
    LambderInvokeTransport,
    LambderInvokeTransportResult,
    LambderInvokeRequestInit,
    LambderInvokeEventInit,
    LambderInvokeEndpoint,
    LambderInvokeGroupCalls,
} from "./invoke/LambderInvokeCaller.js";

// A crash described for a caller allowed to see it (the envelope's `crash` field)
export { describeCrash, errorFromCrashDetail } from "./shared/wire/LambderCrashDetail.js";
export type { LambderCrashDetail, LambderCrashCause } from "./shared/wire/LambderCrashDetail.js";

// Typed API refusals (isomorphic: shared code may throw them from anywhere)
export { LambderApiRefusal, isLambderApiRefusal, isLambderRefusalCode, refuse, refusalMessageOf, LAMBDER_REFUSAL_CODES } from "./shared/wire/LambderApiRefusal.js";
export type {
    LambderApiRefusalOptions,
    LambderRefusalMessage,
    LambderPlainRefusalMessage,
    LambderRateLimitRefusalData,
    LambderUncheckedRefusalMessage,
    LambderRefusalCode,
    LambderRefuseOptions,
    LambderDeclaredRefuseOptions,
    LambderDeclaredRefuse,
} from "./shared/wire/LambderApiRefusal.js";
export { isObjectPayload } from "./shared/wire/LambderObjectPayload.js";
export { default as LambderResponseBuilder } from "./core/LambderResponseBuilder.js";
export { default as LambderResolver } from "./core/LambderResolver.js";
export { default as LambderSessionManager } from "./session/LambderSessionManager.js";
export type { LambderSessionManagerOptions } from "./session/LambderSessionManager.js";
export { default as LambderSessionController } from "./session/LambderSessionController.js";
export { DEFAULT_SESSION_TOKEN_COOKIE_KEY, DEFAULT_SESSION_CSRF_COOKIE_KEY } from "./shared/wire/LambderSessionCookieNames.js";
export type { LambderSessionControllerOptions, LambderSessionRequestInfo } from "./session/LambderSessionController.js";
export type { LambderSessionStore, LambderSessionRecord, LambderSessionChanges, LambderSessionUpdateResult } from "./shared/contracts/LambderSessionStore.js";
export { LambderMemorySessionStore } from "./stores/LambderMemorySessionStore.js";
export { LambderWebCrypto, LambderPlainSessionCrypto, isWebCryptoAvailable } from "./session/LambderSessionCrypto.js";
export type { LambderSessionCrypto } from "./session/LambderSessionCrypto.js";
export { LambderDdbSessionStore } from "./stores/LambderDdbSessionStore.js";
export type { LambderDdbSessionStoreOptions } from "./stores/LambderDdbSessionStore.js";

// Response model
export {
    LambderResponse,
    type LambderHttpResponse,
    type LambderHeadersInput,
    type LambderResponseCompressionSettings,
    type LambderResponseCompressionOption,
} from "./core/LambderResponse.js";
// The status union every refusal option names, from the module that declares it.
export type { LambderHttpStatusCode, LambderRefusalStatusCode } from "./shared/wire/LambderHttpStatus.js";

// Type-safe templating (tagged templates with auto-escaping)
export { html, xml, raw, jsonScript, escapeHtml, renderHtmlValue, LambderSafeHtml, type LambderHtmlValue, type LambderJsonScriptOptions } from "./shared/LambderHtml.js";

// Comment-based HTML templating engine (build-pipeline-safe slots and conditionals, standalone)
export { LambderTemplatingEngine } from "./core/LambderTemplatingEngine.js";
export type { LambderTemplateData, LambderTemplatingEngineOptions } from "./core/LambderTemplatingEngine.js";
export type {
    LambderResponseOptions,
    LambderRawResponseInit,
    LambderTemplateFileOptions,
} from "./core/LambderResponseBuilder.js";

// Routing / configuration types
export type { LambderRouteMatcher, LambderRouteConditionFn, LambderRouteCondition, LambderPathParamsOf, LambderRoutePath } from "./core/LambderRouting.js";
export type { LambderCorsConfig } from "./core/LambderCors.js";
export type {
    LambderCreateOptions,
    LambderSessionOptions,
    LambderActionTools,
    LambderHandler,
    // What create() and the builders hold what they take to, which an app's
    // declaration file names wherever it writes the init's create() or a
    // builder out.
    LambderGivenOption,
    LambderNamedMapsOption,
    LambderMergedNamedMaps,
    LambderNestedOptionChecks,
    LambderObjectOutputCheck,
    LambderPayloadSliceCheck,
    LambderRequirableGuardsField,
    LambderSessionEnabledInstance,
} from "./core/LambderCreateOptions.js";
export type { LambderIndexHtmlOptions } from "./core/LambderIndexHtml.js";
// The handlers and hooks an app writes, so one can be declared apart from its registration
export type {
    LambderRouteHandler,
    LambderSessionRouteHandler,
    LambderActionHandler,
    LambderActionFilter,
    LambderHookEvent,
    LambderBeforeRenderHook,
    LambderAfterRenderHook,
    LambderFallbackHook,
    LambderGlobalErrorHandler,
    LambderFallbackHandler,
    LambderInputValidationHandler,
    LambderCrashOptions,
    LambderCrashReporter,
    LambderCrashSite,
} from "./core/LambderCreateOptions.js";

// Public file serving
// The handler itself is reached through servePublicFiles(), like its
// LambderIndexHtmlHandler sibling; only its options are named by an app.
export type { LambderPublicFilesOptions } from "./core/LambderPublicFiles.js";
export { LambderFiles } from "./core/LambderFiles.js";
export type { LambderFilesOption, LambderFileMemoryCacheOption, LambderReadFile } from "./core/LambderFiles.js";
export { LambderLocalFileSource } from "./stores/LambderLocalFileSource.js";
export type { LambderFileSource, LambderFile } from "./shared/contracts/LambderFileSource.js";
export { LambderS3FileSource } from "./stores/LambderS3FileSource.js";
export type { LambderS3FileSourceOptions } from "./stores/LambderS3FileSource.js";
export { LambderHttpFileSource } from "./stores/LambderHttpFileSource.js";
export type { LambderHttpFileSourceOptions } from "./stores/LambderHttpFileSource.js";

// Direct uploads: storage a browser posts a file to with a ticket the server
// signed, the schemas an app's ticket endpoint declares, and the browser runner.
export { LambderS3UploadBucket } from "./stores/LambderS3UploadBucket.js";
export type { LambderS3UploadBucketOptions } from "./stores/LambderS3UploadBucket.js";
export { LambderMemoryUploadBucket } from "./stores/LambderMemoryUploadBucket.js";
export type { LambderMemoryUploadBucketOptions, LambderMemoryUploadObject } from "./stores/LambderMemoryUploadBucket.js";
export { checkUploadRule } from "./shared/contracts/LambderUploadBucket.js";
export type {
    LambderUploadBucket,
    LambderUploadRule,
    LambderUploadFileFacts,
    LambderUploadTicket,
    LambderUploadMethod,
    LambderUploadVerdict,
    LambderUploadRuleVerdict,
    LambderUploadObjectOptions,
    LambderUploadContentDisposition,
} from "./shared/contracts/LambderUploadBucket.js";
export { LambderUploadFileFactsSchema, LambderUploadTicketSchema } from "./shared/wire/LambderUploadSchemas.js";
export { refuseUnacceptedUpload } from "./shared/wire/LambderUploadRefusal.js";
export { LambderUploadRunner, LambderUploadError } from "./client/LambderUploadRunner.js";
export type { LambderUploadRunnerOptions, LambderUploadProgress, LambderUploadPhase, LambderUploadFailureReason } from "./client/LambderUploadRunner.js";

// Session types
export type { LambderSessionCookieOptions } from "./session/LambderSessionController.js";
export type { LambderCreatedSession, LambderSessionDataOptions, LambderSessionDataRefreshConfig } from "./session/LambderSessionManager.js";
// Compression: the option every site shares, and the one codec behind them all.
export { resolveCompressionOption, LAMBDER_ENCODINGS } from "./shared/wire/LambderCompressionOption.js";
export type {
    LambderCompressionOption,
    LambderCompressionSettings,
    LambderCompressionSettingsBase,
    LambderEncoding,
} from "./shared/wire/LambderCompressionOption.js";
// Brotli/gzip plus the bounded, length-verified restore every compressed
// value in Lambder (records at rest, request payloads) goes through.
export {
    compressText,
    restoreBytes,
    restoreText,
    LambderCompressionError,
    LAMBDER_RESTORE_FAILURES,
} from "./shared/wire/LambderCompressionCodec.js";
export type { LambderRestoreFailure, LambderRestoreBound } from "./shared/wire/LambderCompressionCodec.js";
export { LambderSessionDataRefreshError, LambderSessionReadError } from "./session/LambderSessionManager.js";
export { LambderSessionNotFoundError, LambderSessionAmbiguousError } from "./session/LambderSessionController.js";

// Caches (standalone): the interface they all implement, the DynamoDB-backed
// compressed one (server-only), its in-memory twin for tests, and the one
// over storage an app supplies, which brings the same rules itself
export type {
    LambderCache,
    LambderCacheKey,
    LambderCacheSetOptions,
    LambderCacheGetOrSetOptions,
    LambderCacheListOptions,
} from "./shared/contracts/LambderCache.js";
export { LambderDdbCache } from "./stores/LambderDdbCache.js";
export type { LambderDdbCacheOptions } from "./stores/LambderDdbCache.js";
export { LambderMemoryCache } from "./stores/LambderMemoryCache.js";
export type { LambderMemoryCacheOptions } from "./stores/LambderMemoryCache.js";
export { LambderStorageBackedCache } from "./stores/LambderStorageBackedCache.js";
export type {
    LambderStorageBackedCacheOptions,
    LambderCacheStorage,
    LambderCacheStoredEntry,
} from "./stores/LambderStorageBackedCache.js";
export type { LambderCacheAddress } from "./stores/LambderCacheKeys.js";

// Fixed-window rate limiting: the shared vocabulary, the DynamoDB limiter and the in-memory one
export { RATE_LIMIT_WINDOWS } from "./shared/contracts/LambderRateLimiter.js";
export type {
    LambderRateLimiter,
    LambderRateLimitWindow,
    LambderRateLimitPolicy,
    LambderRateLimitExceeded,
    LambderRateLimitResult,
} from "./shared/contracts/LambderRateLimiter.js";
export { LambderDdbRateLimiter } from "./stores/LambderDdbRateLimiter.js";
export type { LambderDdbRateLimiterOptions } from "./stores/LambderDdbRateLimiter.js";
export { LambderMemoryRateLimiter } from "./stores/LambderMemoryRateLimiter.js";

// Passwords at rest: argon2id PHC strings through node:crypto
export { LambderPasswordHasher } from "./secrets/LambderPasswordHasher.js";
export type { LambderPasswordHasherOptions } from "./secrets/LambderPasswordHasher.js";

// One-shot secrets: codes and tokens handed out once and taken back once, the
// store interface they live in, and the DynamoDB and in-memory stores
export { LambderOneShotSecrets } from "./secrets/LambderOneShotSecrets.js";
export type {
    LambderOneShotSecretKind,
    LambderOneShotSecretsOptions,
    LambderOneShotIssueResult,
    LambderOneShotRedeemResult,
    LambderOneShotCodeKindNames,
    LambderOneShotTokenKindNames,
} from "./secrets/LambderOneShotSecrets.js";
export type {
    LambderOneShotSecretStore,
    LambderOneShotSecretRecord,
    LambderOneShotSecretDraft,
    LambderOneShotSecretShape,
    LambderOneShotIssueOutcome,
} from "./shared/contracts/LambderOneShotSecretStore.js";
export { LambderDdbOneShotSecretStore } from "./stores/LambderDdbOneShotSecretStore.js";
export type { LambderDdbOneShotSecretStoreOptions } from "./stores/LambderDdbOneShotSecretStore.js";
export { LambderMemoryOneShotSecretStore } from "./stores/LambderMemoryOneShotSecretStore.js";

// Idempotency records: the store interface, the DynamoDB store and the in-memory one
export type {
    LambderIdempotencyStore,
    LambderIdempotencyBeginResult,
    LambderIdempotencyDoneRecord,
} from "./shared/contracts/LambderIdempotencyStore.js";
export { LambderDdbIdempotencyStore } from "./stores/LambderDdbIdempotencyStore.js";
export type { LambderDdbIdempotencyStoreOptions } from "./stores/LambderDdbIdempotencyStore.js";
export { LambderMemoryIdempotencyStore } from "./stores/LambderMemoryIdempotencyStore.js";

// Declarative per-API policies: guards
export { lambderGuard, lambderRateLimitKey } from "./core/LambderPolicyBuilders.js";
export { lambderGuardBuilder } from "./api/LambderApiGuards.js";
export type {
    LambderGuardBuilder,
    LambderApiGuard,
    LambderGuardMeta,
    LambderGuardMetaMap,
    LambderGuardRunAt,
    LambderAllowedGuardNames,
    LambderGuardNamesInputLacks,
    LambderParamlessGuardNames,
    LambderGuardsOption,
    LambderGuardDataOf,
    LambderGuardInputsOf,
    LambderGuardRefusals,
    LambderGuardRefusalNamesOf,
    LambderSessionGuardNames,
    LambderSessionGuardRefusalNamesOf,
} from "./api/LambderApiGuards.js";

// What an endpoint states about itself: API facts
export type {
    LambderApiFactsSchema,
    LambderApiFactsSchemaCheck,
    LambderApiFactsTypes,
    LambderNoApiFacts,
    LambderApiFactsOf,
    LambderApiFactsWith,
    LambderApiFactsField,
    LambderApiFactsContext,
} from "./api/LambderApiFacts.js";

// Declarative per-API policies: declared refusals
export { LambderApiRefusalValidationError } from "./api/LambderApiRefusals.js";
export type {
    LambderRefusalDeclaration,
    LambderRefusalVocabulary,
    LambderRefusalVocabularyOption,
    LambderRefusalVocabularyOptionChecks,
    LambderMergedRefusalVocabulary,
    LambderApiAllowedRefusal,
    LambderApiAllowedRefusals,
    LambderEndpointRefusals,
    LambderRefusalsOption,
    LambderRefusalNamesIn,
    LambderHandlerRefusalsOf,
    LambderWireRefusalsOf,
} from "./api/LambderApiRefusals.js";

// Declarative per-API policies: rate limits
export { lambderRateLimitKeyBuilder, rateLimitRefusal, DEFAULT_RATE_LIMIT_REFUSAL } from "./api/LambderApiRateLimits.js";
export type { LambderRateLimitKeyBuilder } from "./api/LambderApiRateLimits.js";
export type {
    LambderContextRateLimit,
    LambderContextRateLimitCheck,
    LambderRateLimitCheckResult,
    LambderChargeablePolicyNames,
    LambderChargeKeyArgs,
    LambderRateLimitKeyFn,
    LambderRateLimitPer,
    LambderRateLimitBudget,
    LambderRateLimitChargeAt,
    LambderApiRateLimitPolicyConfig,
    LambderApiRateLimitsConfig,
    LambderAllowedPolicyNames,
    LambderPolicyNamesInputLacks,
    LambderRateLimitOption,
    LambderPolicyPerOf,
} from "./api/LambderApiRateLimits.js";
// The type utilities the builders' and create()'s signatures are written
// with, which an app's declaration file names wherever it writes them out.
export type { LambderMaybePromise, LambderNoExtraKeys } from "./shared/util/LambderTypeUtilities.js";

// Declarative per-API policies: idempotency
export type { LambderApiIdempotencyConfig } from "./api/LambderApiIdempotency.js";

// The runtime shapes of the declarative options, declared below both the
// contract that records them and the engines that read them.
export type {
    LambderGuardsOptionValue,
    LambderRateLimitMessage,
    LambderRateLimitOverride,
    LambderRateLimitOptionValue,
    LambderRefusalsOptionValue,
    LambderApiIdempotencyOption,
} from "./shared/wire/LambderApiOptionValues.js";

// The declared options as plain data: what apiOptionEntries() reports and
// writeApiOptions writes, and the readers over the generated tables.
export { apiGuardParam, apiGuardParamExportName, apisWithGuard } from "./shared/wire/LambderApiOptionEntries.js";
export type {
    LambderApiOptionEntries,
    LambderApiOptionEntry,
    LambderRateLimitPolicyEntry,
    LambderGuardDeclarationEntry,
    LambderApisWithGuard,
    LambderApisGuardedBy,
    LambderApisWithMode,
    LambderGuardParamOf,
    LambderApiGuardParam,
} from "./shared/wire/LambderApiOptionEntries.js";

// Typed translations (standalone, isomorphic)
export { createLambderI18n } from "./shared/LambderI18n.js";
export type {
    LambderLanguageMeta,
    LambderI18nConfig,
    LambderI18nInstance,
    LambderI18nReadonlyInstance,
    LambderI18nTranslator,
    LambderI18nExtractParams,
    LambderI18nDictionaryLoader,
    LambderI18nDictionaryEntry,
    LambderI18nPluralEntry,
    LambderI18nPluralCategory,
    LambderI18nCodes,
    LambderI18nKeys,
    LambderI18nTranslatorFor,
} from "./shared/LambderI18n.js";

// Type-safe API contract utilities and the wire envelope
export type {
    LambderApiContractShape,
    LambderApiMode,
    LambderApiEnvelopeBody,
    LambderApiSuccessEnvelope,
    LambderApiRefusalEnvelope,
    LambderRefusalEnvelopeFields,
    LambderApiRefusalConfig,
    LambderContractEntry,
    LambderGuardNamesIn,
    LambderContractMode,
    LambderContractKeysWithMode,
    LambderContractKeysWithGuard,
    LambderJsonOf,
    LambderContractRefusalsOf,
    LambderContractRefusalMessage,
    LambderContractRefusals,
    LambderContractAnyRefusalMessage,
    LambderContractGuardsOf,
    LambderContractGuardNames,
    LambderContractGuardInputsOf,
    LambderContractGuardInput,
    LambderContractGuardInputNames,
    LambderContractRateLimitOf,
    LambderContractRateLimitNames,
    LambderContractIdempotencyOf,
} from "./shared/wire/LambderApiContract.js";

// Context types and utilities
export type { LambderRenderContext, LambderSessionRenderContext, LambderHttpEvent, LambderHttpEventFormat } from "./core/LambderContext.js";
// One instance's context, named from `typeof` the instance, for a helper typed apart from its handlers.
export type { LambderRenderContextOf, LambderSessionRenderContextOf } from "./core/LambderContext.js";
export type {
    LambderApiAnswerOutcome,
    LambderApiSuccessOutcome,
    LambderApiFailure,
    LambderApiCallFailure,
    LambderApiValidationFailure,
    LambderApiEnvelopeFailure,
    LambderApiHttpAnswer,
} from "./shared/wire/LambderApiOutcome.js";
export { resolveApiOutcome } from "./shared/wire/LambderApiOutcome.js";
export { createContext, isV2HttpEvent } from "./core/LambderContext.js";
export type { LambderContextOptions, LambderOriginProof, LambderRequestArrival } from "./core/LambderContext.js";

// One summary line per API call and per request a route answered (the callSummary option)
export type { LambderCallSummary, LambderCallSummaryOption } from "./core/LambderCallSummary.js";
export type { LambderCallOutcome, LambderCallOutcomeHint } from "./shared/wire/LambderCallOutcome.js";

// Request payload compression: the wire format LambderCaller and the server share.
export {
    COMPRESSED_PAYLOAD_GZ_FIELD,
    COMPRESSED_PAYLOAD_BR_FIELD,
    COMPRESSED_PAYLOAD_BYTES_FIELD,
    DEFAULT_REQUEST_COMPRESSION_SETTINGS,
    DEFAULT_MAX_RESTORED_PAYLOAD_BYTES,
    // The Brotli twin of the browser's compressPayloadGzip, and its defaults.
    DEFAULT_INVOKE_REQUEST_COMPRESSION_SETTINGS,
    compressPayloadBrotli,
} from "./shared/wire/LambderRequestPayload.js";
export type {
    LambderCompressedGzipPayload,
    LambderCompressedBrotliPayload,
    LambderRequestCompressionOption,
    LambderRequestCompressionSettings,
} from "./shared/wire/LambderRequestPayload.js";

// Cookies (ctx.setCookie / ctx.clearCookie build on these; exported for code holding a LambderResponse)
export { serializeCookie, serializeClearCookie, resolveCookieDomain } from "./shared/wire/LambderCookie.js";
export type { LambderCookieOptions, LambderClearCookieOptions, LambderCookieDomain } from "./shared/wire/LambderCookie.js";
