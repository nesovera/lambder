import type { z } from "zod";
import type { LambderApiSignatureMap } from "../shared/wire/LambderApiSignatureMap.js";

import type { Context, APIGatewayProxyHandler, APIGatewayProxyHandlerV2 } from "aws-lambda";
import type LambderResolver from "./LambderResolver.js";
import type LambderResponseBuilder from "./LambderResponseBuilder.js";
import type { LambderResponse, LambderHttpResponse, LambderResponseCompressionOption, LambderResponseCompressionSettings } from "./LambderResponse.js";
import type { LambderRenderContext, LambderSessionRenderContext, LambderHttpEvent, LambderOriginProof } from "./LambderContext.js";
import type { LambderCallSummaryOption } from "./LambderCallSummary.js";
import type { LambderFilesOption } from "./LambderFiles.js";
import type { LambderCorsConfig } from "./LambderCors.js";
import type { LambderSessionDataRefreshConfig } from "../session/LambderSessionManager.js";
import type { LambderSessionStore } from "../shared/contracts/LambderSessionStore.js";
import type { LambderSessionCookieOptions } from "../session/LambderSessionController.js";
import type { LambderSessionCrypto } from "../session/LambderSessionCrypto.js";
import type { LambderApiGuard, LambderGuardMetaMap, LambderGuardNamesInputLacks, LambderSessionGuardNames } from "../api/LambderApiGuards.js";
import type { LambderApiFactsSchema } from "../api/LambderApiFacts.js";
import type { LambderApiRateLimitPolicyConfig, LambderApiRateLimitsConfig, LambderPolicyNamesInputLacks } from "../api/LambderApiRateLimits.js";
import type { LambderApiIdempotencyConfig } from "../api/LambderApiIdempotency.js";
import { assertRefusalCodesDeclared, readRefusalVocabulary, type LambderRefusalVocabulary } from "../api/LambderApiRefusals.js";
import type { LambderNoExtraKeys } from "../shared/util/LambderTypeUtilities.js";
import type { LambderGuardNamesIn, LambderJsonOf } from "../shared/wire/LambderApiContract.js";
import type { LambderRateLimitMessage } from "../shared/wire/LambderApiOptionValues.js";
import type { LambderMaybePromise } from "../shared/util/LambderTypeUtilities.js";
import { assertPositiveInteger } from "../shared/util/LambderOptionChecks.js";

/*
 * What an instance is configured with, and the shapes of what an app
 * registers on it.
 *
 * Everything create() takes lives here, beside the rule for which keys it
 * accepts (LambderNoExtraKeys and the nested checks under it) and the checks
 * that refuse a value, so an option is looked up in one place.
 */

export type LambderRouteHandler = (ctx: LambderRenderContext, resolver: LambderResolver) => LambderMaybePromise<LambderResponse>;
export type LambderSessionRouteHandler<SessionData = any> = (
    ctx: LambderSessionRenderContext<any, SessionData>,
    resolver: LambderResolver,
) => LambderMaybePromise<LambderResponse>;

// ---------------------------------------------------------------------------
// Hooks
// The "created" hook is declared beside the class in Lambder.ts instead: its
// parameter is the instance, and an options module that names the class
// cannot be read without it.
// ---------------------------------------------------------------------------
export type LambderHookEvent = "created" | "beforeRender" | "afterRender" | "fallback";
/** Return the (possibly replaced) ctx to continue, a LambderResponse to short-circuit, or an Error to fail. */
export type LambderBeforeRenderHook = (ctx: LambderRenderContext, resolver: LambderResolver) => LambderMaybePromise<LambderRenderContext | LambderResponse | Error>;
export type LambderAfterRenderHook = (ctx: LambderRenderContext, resolver: LambderResolver, response: LambderResponse) => LambderMaybePromise<LambderResponse | Error>;
export type LambderFallbackHook = (ctx: LambderRenderContext, resolver: LambderResolver) => void | Promise<void>;

export type LambderGlobalErrorHandler = (
    err: Error,
    ctx: LambderRenderContext | null,
    response: LambderResponseBuilder,
) => LambderMaybePromise<LambderResponse>;

// ---------------------------------------------------------------------------
// Crashes: what the instance tells the app about a thrown error, wherever it
// was thrown, and who may read one in the answer.
// ---------------------------------------------------------------------------
/**
 * Where a crash happened.
 *
 * - `api`: an API call, from its hooks, guards or handler.
 * - `route`: any other HTTP request (a route, a served file or page, a
 *   fallback). `ctx` is null when the request could not be read at all.
 * - `event`: a non-HTTP invocation (a schedule, SNS, SQS) whose action threw,
 *   or that no action matched. The error is rethrown to Lambda after the
 *   report, so retries and dead-letter queues keep working.
 * - `startup`: a `created` hook failed before the invocation could start.
 */
export type LambderCrashSite =
    | { kind: "api"; ctx: LambderRenderContext; lambdaContext: Context }
    | { kind: "route"; ctx: LambderRenderContext | null; lambdaContext: Context }
    | { kind: "event"; event: unknown; lambdaContext: Context }
    | { kind: "startup"; lambdaContext: Context };

/**
 * Told every crash, awaited before the answer goes out (a Lambda may be
 * frozen the moment it answers, so a report left running might never land),
 * for up to `reportTimeoutMs`. A refusal is never a crash and never reaches
 * it. Anything it throws is logged and swallowed, so a broken reporter
 * cannot turn one failure into two, and a stalled one cannot turn every
 * crash into a function timeout.
 *
 * `site.ctx` is the request's context, the one a beforeRender hook handed
 * back when one did, secrets included (the session cookie, a login's
 * password in the body, the session record): forward the fields a crash
 * needs rather than the whole context to an error tracker.
 */
export type LambderCrashReporter = (error: Error, site: LambderCrashSite) => LambderMaybePromise<void>;

/** The `crashes` option of create(). */
export type LambderCrashOptions = {
    /** Told every crash on every path; see LambderCrashReporter. Default: none, and the framework's own 500 logs the crash to the console instead. */
    report?: LambderCrashReporter;
    /**
     * How long a crash's answer waits for the reporter, in milliseconds. A
     * report still running then is logged, with the crash, as unfinished,
     * and the request is answered. Default: 3000.
     */
    reportTimeoutMs?: number;
    /**
     * Whether the caller behind this request may read the crash: when true,
     * the framework's 500 carries it in full (describeCrash on an API call's
     * `crash` field, beside the call's logList; the stack as text on a
     * route). For a developer's own browser or a trusted invoker. It governs
     * the framework's answer only: an app that sets a global error handler
     * writes its own answer, and describeCrash is there for it. A reveal
     * that throws counts as no. Default: nobody.
     */
    reveal?: (ctx: LambderRenderContext) => LambderMaybePromise<boolean>;
};
export type LambderFallbackHandler = (ctx: LambderRenderContext, resolver: LambderResolver) => LambderMaybePromise<LambderResponse>;
export type LambderInputValidationHandler = (ctx: LambderRenderContext, resolver: LambderResolver, zodError: z.ZodError) => LambderMaybePromise<LambderResponse>;


// ---------------------------------------------------------------------------
// Actions: one handler list entry that can match on the raw Lambda event
// (non-HTTP triggers) or on the HTTP context.
// ---------------------------------------------------------------------------
/**
 * Second argument of an addAction handler. Discriminated on `ctx`: HTTP
 * invocations get the full context and a resolver, non-HTTP invocations get
 * null for both.
 */
export type LambderActionTools =
    | { ctx: LambderRenderContext; res: LambderResolver; lambdaContext: Context }
    | { ctx: null; res: null; lambdaContext: Context };

export type LambderActionFilter = (event: unknown, ctx: LambderRenderContext | null) => boolean;
export type LambderActionHandler<TEvent = unknown> = (event: TEvent, tools: LambderActionTools) => LambderMaybePromise<unknown>;

/** Overloaded handler type returned by getHandler(): HTTP events get a typed response, others dispatch to actions. */
export type LambderHandler = {
    (event: LambderHttpEvent, context: Context): Promise<LambderHttpResponse>;
    (event: unknown, context: Context): Promise<unknown>;
};

// Compile-time guarantees: getHandler() output is a valid official AWS handler.
type AssertAssignable<T extends true> = T;
type _AssertHandlerV1 = AssertAssignable<LambderHandler extends APIGatewayProxyHandler ? true : false>;
type _AssertHandlerV2 = AssertAssignable<LambderHandler extends APIGatewayProxyHandlerV2 ? true : false>;

// ---------------------------------------------------------------------------
// Named maps: the guards and the rate-limit policies, each declared in one
// map or in a list of maps (one per part of an app), merged in order.
// ---------------------------------------------------------------------------
// The named-maps option (one map, or a list of them) lives with the shared
// utilities, since the refusal vocabulary takes it too; re-exported here,
// where its users import it.
export { mergeNamedMaps, type LambderMergedNamedMaps, type LambderNamedMapsOption } from "../shared/util/LambderNamedMaps.js";
import type { LambderMergedNamedMaps, LambderNamedMapsOption, LambderNoRepeatedNames } from "../shared/util/LambderNamedMaps.js";

/** Session configuration (the `session` option of create/new): where sessions rest, and how their cookies are scoped. */
export type LambderSessionOptions<TSessionData = any> = {
    /**
     * Where sessions rest: a LambderDdbSessionStore over your table, a
     * LambderMemorySessionStore in tests, or your own LambderSessionStore.
     *
     * Deliberately typed over `any`, not TSessionData. The session data type
     * is the app's declaration (initLambder<SessionData>()), and a store holds
     * whatever the app puts in it; naming TSessionData here would make
     * `new Lambder({ session: { store } })` INFER the session data type from
     * the store, so ctx.session.data would be typed by the table.
     */
    store: LambderSessionStore<any>;
    /**
     * The HMAC key that turns a sessionKey into the store's partition key, so
     * a table read does not reveal whose sessions it holds. A subkey derived
     * from it (HKDF) also keys the at-rest digests of the caller's fields in
     * every rate-limit key and idempotency scope. Changing it signs every
     * session out and starts every rate-limit counter and idempotency record
     * afresh. Treat as a secret.
     */
    sessionSalt: string;
    enableSlidingExpiration?: boolean;
    /** Min seconds between sliding-expiration writes. Default: max(60, 5% of TTL). */
    slidingWriteIntervalSeconds?: number;
    /** Session cookie attributes, e.g. { domain: ".example.com" } for cross-subdomain sessions. `domain` may be a (hostname) => string function for multi-domain deployments. */
    cookie?: LambderSessionCookieOptions;
    /** Session cookie names. Defaults: LMDRSESSIONTKID / LMDRSESSIONCSTK. */
    tokenCookieKey?: string;
    csrfCookieKey?: string;
    /** Hashing and randomness for the session tokens. Default: WebCrypto. */
    crypto?: LambderSessionCrypto;
} & (
    | {
        /** The schema of session.data, checked on every read; data that does not match ends the session. See LambderSessionDataOptions. */
        dataSchema?: z.ZodType<TSessionData>;
        dataRefresh?: undefined;
    }
    | {
        /** The schema of session.data, checked on every read and on every refresh's output; data that does not match refreshes at once. Required beside dataRefresh. See LambderSessionDataOptions. */
        dataSchema: z.ZodType<TSessionData>;
        /**
         * Opt-in freshness for session.data derived from external state (roles,
         * permissions, feature flags...). Every session read renews data past
         * its ttlSeconds via your refresh callback, persisting in place on the
         * same record: same tokens, same cookies. Return null from refresh to
         * end the session. See LambderSessionDataRefreshConfig for the exact
         * semantics.
         */
        dataRefresh: LambderSessionDataRefreshConfig<TSessionData>;
    }
);

/** One map of the server's guards, each pinned to the render contexts of the app's session type. */
export type LambderGuardsMap<TSessionData = any> =
    Record<string, LambderApiGuard<any, any, any, LambderRenderContext<any, Record<string, string>, {}, TSessionData>, LambderSessionRenderContext<any, TSessionData>>>;

/** One map of the server's rate-limit policies. */
export type LambderRateLimitPoliciesMap = Record<string, LambderApiRateLimitPolicyConfig<LambderRenderContext>>;

/** The `rateLimits` option of create(): the engine's config, with `policies` as one map or a list of maps. */
export type LambderCreateRateLimitsOption = Omit<LambderApiRateLimitsConfig<LambderRateLimitPoliciesMap>, "policies"> & {
    /**
     * Named policies referenced (typed) from defineApi: one map, or a list of
     * maps merged in order. Left out where every policy is declared by the
     * app's modules (defineApiModule), which count on this limiter.
     */
    policies?: LambderNamedMapsOption<LambderRateLimitPoliciesMap>;
};

/** The options as the instance holds them: the guards and the rate-limit policies merged into one map each. */
export type LambderMergedCreateOptions<TSessionData = any> = Omit<LambderCreateOptions<TSessionData>, "guards" | "rateLimits"> & {
    guards?: LambderGuardsMap<TSessionData>;
    rateLimits?: LambderApiRateLimitsConfig<LambderRateLimitPoliciesMap>;
};

/**
 * Everything an instance is configured with, in ONE declaration: base
 * serving options plus the type-affecting policy layer (rate limits, guards,
 * idempotency) and session/CORS config. The instance is born fully
 * configured and fully typed (via initLambder), so there are no ordering
 * rules and no partially-configured instance type.
 */
export type LambderCreateOptions<TSessionData = any> = {
    /**
     * Where the app's files come from, for servePublicFiles, serveIndexHtml,
     * res.file and res.templateFile: a LambderLocalFileSource over a folder
     * (the build output bundled with the deployment), a LambderS3FileSource
     * (S3, R2), or any LambderFileSource; or `{ source, memoryCache }` to
     * tune or disable the in-memory file cache. Required by those features.
     */
    files?: LambderFilesOption;
    apiPath?: string;
    /**
     * Stamped on every API answer's envelope as `apiVersion`, so a client can
     * tell which build answered. Staleness is decided per endpoint by the
     * signature a client sends (see Lambder.apiSignatures()); only
     * `minApiVersion` reads this string. Dotted numbers ("1.2.10"), as the
     * floor compares them, so a commit sha or a build date is refused rather
     * than read as zero.
     */
    apiVersion?: string;
    /**
     * The oldest client build still served: a call naming a `version` below
     * it answers `versionExpired` whatever its signature says. The lever for
     * a change the signatures cannot see (a security fix, a field whose
     * meaning changed under the same shape). Dotted numbers ("1.2.10"),
     * compared segment by segment; a call naming no version is not judged. A
     * floor above `apiVersion` throws at creation, since it would refuse this
     * build's own clients. Default: none.
     */
    minApiVersion?: string;
    /**
     * The generated signature map (Lambder.apiSignatures()), the same file
     * the frontend ships with. Enables the signature gate: a call carrying a
     * signature that is not this map's entry for its endpoint answers
     * `versionExpired`. Generated once, at build time, and handed to both
     * sides, so nothing is digested at request time and the two sides cannot
     * disagree on a digest. Default: none, and no gate.
     */
    apiSignatures?: LambderApiSignatureMap;
    /**
     * Automatic compression for compressible responses. `true` is
     * `{ minBytes: 860, encodings: ["br", "gzip"], quality: 5 }`, the default
     * behind an HTTP API or a Function URL; behind a REST API it is off unless
     * named here, since a REST API decodes base64 only for its
     * binaryMediaTypes, and so it is on a Cloudflare Worker
     * (getWorkerHandler), whose network compresses what the Worker answers.
     * `false` disables it. `encodings` is a preference order, so `["gzip"]` opts out
     * of Brotli for a client or CDN that mishandles it, and `quality` is the
     * Brotli quality, the same field the at-rest stores take.
     */
    compression?: LambderResponseCompressionOption;
    /** Automatic ETag + If-None-Match 304 on GET/HEAD 200 responses. Default: true. */
    etag?: boolean;
    /** Guard threshold for Lambda's ~6MB response cap. Default: 5,500,000. */
    maxResponseBytes?: number;
    /**
     * Ceiling on what a gzipped request payload may restore to (Lambda's
     * ~6MB invoke cap already bounds the compressed bytes). Default:
     * 20,000,000. Requests over it are refused rather than decompressed.
     * The restored JSON is parsed in full before any policy or session
     * check, so size it to the function's memory.
     */
    maxRequestPayloadBytes?: number;
    /**
     * Headers that may name the caller's own address, in order of preference,
     * e.g. ["cf-connecting-ip"] behind Cloudflare or ["x-forwarded-for"]
     * behind a proxy that rewrites it. Default: none, so ctx.ip is the address
     * the gateway observed.
     *
     * Only list a header something in front of this app always overwrites:
     * `per: "ip"` rate limits key off ctx.ip, and an address the caller picks
     * per request is not a limit. API Gateway APPENDS to x-forwarded-for, so
     * behind API Gateway alone the leftmost entry is the client's own claim
     * and the header should be left out. A Lambda invoke reads none of these:
     * its ctx.ip is the invoker's `clientIp`. Nor does a Cloudflare Worker
     * (getWorkerHandler), whose ctx.ip is the address Cloudflare observed,
     * except on a request that carries the `originProof`.
     */
    trustedClientIpHeaders?: readonly string[];
    /**
     * Headers that may name the host the viewer asked for, in order of
     * preference, e.g. ["x-forwarded-host"] for a Function URL behind
     * CloudFront, which sends the origin its own lambda-url Host. Default:
     * none, so ctx.host is the Host the gateway received.
     *
     * The same rule as trustedClientIpHeaders: ctx.host decides cookie
     * domains and host-matched routes, and a host a client picks is a tenant
     * a client picks. A Lambda invoke reads none of these: its ctx.host is the
     * invoker's `host`.
     */
    trustedHostHeaders?: readonly string[];
    /**
     * Proof that a request came through the proxy the trusted headers are
     * trusted for: `{ header, secrets, proxyHeaders? }`, a header the proxy
     * sets on every request it forwards (a Cloudflare transform rule, a
     * CloudFront origin custom header) and the secret it carries, with the
     * previous one beside it during a rotation. The trusted client address
     * and host headers are read only from a request that carries it. One
     * sent to the origin directly (an API Gateway's own execute-api URL, a
     * Function URL) has its address and host from the gateway, whatever
     * headers it wrote, so a `per: "ip"` limit counts it by the address it
     * really came from, and the trusted headers and `proxyHeaders` (the
     * other headers only the proxy writes) are taken off `ctx.headers` and
     * `ctx.header()` on it. `ctx.arrivedVia` says which it was: "proxy" or
     * "direct", or "invoke" for a Lambda invoke. The proof header itself is
     * always taken off, so no handler or hook meets the secret. Default:
     * none, so the trusted headers are read on every request, which is right
     * only for an origin nothing but the proxy can reach, and
     * `ctx.arrivedVia` is "unverified" on all but an invoke.
     */
    originProof?: LambderOriginProof;
    /**
     * One summary per API call, and per request a route answered, written
     * when it is answered: the endpoint or the route as registered, how it
     * ended (success, a refusal and its code, a flag, a validation refusal, a
     * crash; a route's read from its status), the status, the duration and
     * the handler's own time, whether an idempotent answer was replayed,
     * whether the invocation was the process's first, and its request id
     * with the id of the invocation that called it over invoke. Nothing from
     * the input, the path, the session, the cookies or the caller's address.
     * See LambderCallSummary.
     *
     * Default: each summary as one JSON line on stdout, which a Lambda
     * function's log group keeps and CloudWatch Logs Insights reads field by
     * field. A function receives each summary instead (another logger, a
     * metrics client); false writes none.
     */
    callSummary?: LambderCallSummaryOption;
    /** CORS: true allows any origin; or pass a LambderCorsConfig. Default: off. */
    cors?: boolean | LambderCorsConfig;
    /** Sessions over a store of your choosing; required for a guard that needs a session, and for addSessionRoute. */
    session?: LambderSessionOptions<TSessionData>;
    /**
     * Declarative per-API rate limiting: your limiter plus named policies APIs
     * reference (typed) via the `rateLimit` option. `policies` is one map, or
     * a list of maps (one per part of the app) that the instance merges.
     */
    rateLimits?: LambderCreateRateLimitsOption;
    /**
     * Named guards APIs reference (typed) via the `guards` option; build each
     * with `initLambder<SessionData>().guard()`, whose handlers see the app's
     * session type, or lambderGuard(). Pinned to the render contexts, so a
     * guard built for another adapter, or for another session type, is
     * rejected here rather than reading fields that are not on its context.
     * One map, or a list of maps (one per part of the app) that the instance
     * merges.
     */
    guards?: LambderNamedMapsOption<LambderGuardsMap<TSessionData>>;
    /**
     * The guards every session endpoint runs, before its own and in this
     * order: names of the guards above, never a module's. What an app
     * decides for every call of a session endpoint at once (a session that
     * may only read, an account on hold) is written once here; repeated in
     * each guard endpoints declare, the one that forgot it would let the
     * call through. A session endpoint is one whose guards need a session:
     * a public endpoint or a route that reads a session itself is not one,
     * and these do not run for it.
     * Such a guard needs a session (`session: true`), reads the context
     * alone (no input, no parameter: no endpoint declares it) and returns
     * nothing. Its refusal codes join those of every session endpoint, so
     * each one's contract lists them and its callers narrow on them; an
     * endpoint that names one in its own `guards` is refused. Its context
     * carries the endpoint's `apiFacts`, which is how one guard decides
     * endpoint by endpoint. Needs the guards and session options.
     */
    sessionGuards?: readonly string[];
    /**
     * The facts the app's endpoints state about themselves, as an object
     * schema with one key per fact: plain data an endpoint writes in its
     * `facts` option, a guard reads as `ctx.apiFacts`, and the generated
     * options record. A fact with a default may be left out; one without
     * has to be stated by every endpoint.
     *
     * An app declares it with `initLambder().declareApiFacts()`, which hands
     * it here and types the init's guard() to it; it is written here only
     * when the class is constructed directly.
     */
    apiFacts?: LambderApiFactsSchema;
    /**
     * The app's refusal vocabulary: every code an API or a guard may refuse
     * with, each declared once with the schema of its data (`{ data: schema }`
     * or none), the status every refusal with it leaves with and whether it
     * sets the notAuthorized flag. An API names the codes it may refuse with
     * in its own `refusals` option, a guard in its own, and a refusal
     * carrying any other code is a crash rather than an answer
     * (LambderApiRefusalValidationError). The codes are what goes on the
     * wire, so they may not start with the framework's `lambder/`; a code's
     * data is an object or an array, as an output is.
     *
     * An app declares it with `initLambder().declareRefusals()`, which hands
     * it here and types the init's guard() and refuse to it; it is written
     * here only when the class is constructed directly.
     */
    refusals?: LambderRefusalVocabulary;
    /**
     * Whether every refusal an API answers with has to name a declared code
     * (or a framework code): an uncoded refuse() is then a crash rather than
     * an answer, and ctx.refuse requires a code. Set through
     * declareRefusals()'s `requireCodes`, as `refusals` is. Default false.
     */
    requireRefusalCodes?: boolean;
    /**
     * Make an authorization declaration part of declaring an endpoint: every
     * defineApi must declare `guards`, at the type level (a missing `guards`
     * is a compile error) and at registration (a plain-JS caller throws).
     *
     * An endpoint is open by default, which is the right default, so this is
     * off unless an app decides otherwise. Turned on, every endpoint's
     * authorization becomes a written decision rather than an omission: one
     * anybody may call declares a named no-op guard carrying the reason, one
     * whose session is the whole authorization (the signed-in user's own
     * account) a named no-op session guard, and one that authorizes its
     * caller some other way (a signature, a device secret, a one-shot token)
     * names where that happens. One grep over the guard names then lists
     * every door and why it opens. Needs a guards map to pick from. Default:
     * false.
     */
    requireApiGuards?: boolean;
    /** Declarative idempotency: your store plus replay defaults; APIs opt in via `idempotency: true | { ttlSeconds }`. */
    idempotency?: LambderApiIdempotencyConfig;
    /** Crash reporting on every path, and who may read a crash in the answer. See LambderCrashOptions. */
    crashes?: LambderCrashOptions;
};

/**
 * What the `guards` field asks for when an API on a requireApiGuards
 * instance declares none. With nothing to infer from, the inference parameter
 * defaults to `never`, and "Property 'guards' is missing ... but required in
 * type { guards: never }" would read as though nothing could be written
 * there; the property name says what is wanted.
 */
type LambderGuardsDeclarationRequired = {
    readonly "lambder: this instance requires every API to declare guards. Name the guard that authorizes this API, or the named no-op guard that records why it needs nothing more.": never;
};

/**
 * What addSessionRoute needs of the instance it is called on. Nothing
 * satisfies it without the session option, so registering a session route
 * on an instance that has no sessions is a compile error rather than only a
 * throw when it is first requested.
 */
type LambderSessionOptionRequired = {
    readonly "lambder: sessions are not configured on this instance. Pass the session option to create() before registering a session route.": never;
};

/**
 * Intersected into what addSessionRoute takes, so an instance created
 * without the session option refuses the registration at the call site.
 * `unknown` once sessions are configured, which intersects away to nothing.
 */
export type LambderSessionEnabledInstance<TSessionsEnabled extends boolean> = TSessionsEnabled extends true ? unknown : LambderSessionOptionRequired;

/**
 * An API answers with an object or an array (see isObjectPayload), so a
 * caller's success is never null, false, 0 or "". Intersected onto an API's
 * options: an output schema whose wire form is anything else (z.void(),
 * z.boolean(), a nullable or an optional object, a Date) is refused where it
 * is written, and the property name is the message.
 */
export type LambderObjectOutputCheck<TOutput extends z.ZodType> =
    // An any schema says nothing about its value: the runtime check is all there is for it.
    0 extends 1 & z.output<TOutput> ? unknown
    // undefined is read off the schema's own output, before the JSON form:
    // JSON drops it from a union as it drops an undefined member, so an
    // optional object would otherwise read as the object alone. A void
    // output is undefined too.
    : undefined extends z.output<TOutput> ? LambderObjectOutputRefusal
    // JSON writes a bigint, a symbol or a function as nothing, which reads as never here.
    : [LambderJsonOf<z.output<TOutput>>] extends [never] ? LambderObjectOutputRefusal
    : [LambderJsonOf<z.output<TOutput>>] extends [object] ? unknown
    : LambderObjectOutputRefusal;
type LambderObjectOutputRefusal = { output: { readonly "lambder: an API answers with an object or an array. One with nothing to answer declares output: z.object({}) and returns {}.": never } };

/**
 * An API's guards and rate limits held to its input once the input is known.
 * Intersected onto an API's options: a guard or a policy that reads fields
 * the input does not carry is refused on the option that names it, the
 * property name is the message and its value the names at fault.
 *
 * The options' own constraints admit every name the instance declares, and
 * the input is asked about here instead, on purpose. A constraint that reads
 * the API's input is rebuilt for every API while that input is still being
 * inferred, over every name the instance declares, so the compiler's work
 * grows with an app's APIs times its keyed guards and policies, exponentially
 * in the worst case. Here the question is asked once per API, of the names
 * that API declared.
 */
export type LambderPayloadSliceCheck<TGuards, TPolicies, TGuardsOpt, TRateOpt, TPayload> =
    LambderGuardsSliceCheck<LambderGuardNamesInputLacks<TGuards, LambderGuardNamesIn<TGuardsOpt>, TPayload>>
    & LambderRateLimitSliceCheck<LambderPolicyNamesInputLacks<TPolicies, LambderGuardNamesIn<TRateOpt>, TPayload>>;
type LambderGuardsSliceCheck<TLacking> = [TLacking] extends [never] ? unknown
    : { guards: { readonly "lambder: these guards read fields this API's input does not carry": TLacking } };
type LambderRateLimitSliceCheck<TLacking> = [TLacking] extends [never] ? unknown
    : { rateLimit: { readonly "lambder: these rate limits are keyed by fields this API's input does not carry": TLacking } };

/**
 * The `guards` field of an API's options: optional by default, required once
 * create() received requireApiGuards, so that an authorization declaration
 * cannot be forgotten at the type level.
 */
export type LambderRequirableGuardsField<TRequired extends boolean, TGuardsOpt> = TRequired extends true
    ? {
        /** Named guards, run in declared order before input validation (after it for a guard declared runAt: "afterInputValidation"): a name, a non-empty list of names, or a non-empty { name: param } map for parameterized guards. Required on this instance: an API that needs no authorization declares a named no-op guard, so every opt-out is explicit and one grep lists them all. Their input requirements merge into this API's contract input; their return values land typed on ctx.guardData. */
        guards: [TGuardsOpt] extends [never] ? LambderGuardsDeclarationRequired : TGuardsOpt;
    }
    : {
        /** Named guards, run in declared order before input validation (after it for a guard declared runAt: "afterInputValidation"): a name, a non-empty list of names, or a non-empty { name: param } map for parameterized guards. Their input requirements merge into this API's contract input; their return values land typed on ctx.guardData. */
        guards?: TGuardsOpt;
    };


// The surplus-key rule lives with the shared type utilities, since the mock's
// declareRefusals() applies it too; re-exported here, where its users import it.
export type { LambderNoExtraKeys };

/**
 * What create() was actually given for one option, or undefined when the
 * literal does not carry the key at all.
 *
 * `TOptions[TKey]` on its own answers with the CONSTRAINT's type for a key
 * the literal omits, so a flag nobody passed reads as `boolean | undefined`,
 * which is "somebody might have set it" rather than "nobody did".
 */
export type LambderGivenOption<TOptions, TKey extends PropertyKey> = TKey extends keyof TOptions ? TOptions[TKey] : undefined;

/**
 * One option's declared shape, read back off LambderCreateOptions rather than
 * named a second time, so the nested checks below cannot drift from the
 * option they check.
 */
type LambderOptionShape<TSessionData, TKey extends keyof LambderCreateOptions<TSessionData>> =
    NonNullable<LambderCreateOptions<TSessionData>[TKey]>;

/**
 * A guard's `refusals` against the vocabulary given beside it: the guard is
 * built before the instance, so a code it names that the vocabulary does not
 * hold is caught here, on the guard's entry in the guards option.
 */
type LambderGuardRefusalsKnown<TGuard, TRefusals> =
    TGuard extends { refusals?: infer TNamed }
        ? NonNullable<TNamed> extends readonly (infer TCode extends string)[]
            // A guard read through its wide shape (the options type itself,
            // which inference falls back to while a context-sensitive option
            // is still untyped) names `string`, which says nothing to check.
            ? string extends TCode ? unknown
            : [Exclude<TCode, keyof NonNullable<TRefusals> & string>] extends [never]
                ? unknown
                : { refusals: readonly (keyof NonNullable<TRefusals> & string)[] }
            : unknown
        : unknown;

/*
 * The policies and the guards are checked map by map. A map of a list is
 * held to its own entries, never to the merged map: two maps declaring one
 * name differently would meet there as one impossible entry, and that
 * conflict would be reported in place of the repeated name.
 */

/** Every policy in a map, or in each map of a list, held to the policy shape, its message included; a list also declares no name twice. */
export type LambderRateLimitPolicyChecks<TPolicies> = TPolicies extends readonly unknown[]
    ? { [TIndex in keyof TPolicies]: LambderRateLimitPolicyChecks<TPolicies[TIndex]> } & LambderNoRepeatedNames<TPolicies>
    : {
        [TPolicy in keyof TPolicies]:
            LambderNoExtraKeys<TPolicies[TPolicy], LambderApiRateLimitPolicyConfig<LambderRenderContext>>
            // A code or data on the message: a rate limit is always the
            // framework's code, so nothing there would reach a client.
            & (TPolicies[TPolicy] extends { refusal: infer TMessage }
                ? { refusal?: LambderNoExtraKeys<TMessage, LambderRateLimitMessage> }
                : unknown);
    };

/** Every guard in a map, or in each map of a list, held to the guard shape and its refusals to the vocabulary; a list also declares no name twice. */
export type LambderGuardChecks<TSessionData, TGuards, TRefusals> = TGuards extends readonly unknown[]
    ? { [TIndex in keyof TGuards]: LambderGuardChecks<TSessionData, TGuards[TIndex], TRefusals> } & LambderNoRepeatedNames<TGuards>
    : {
        [TGuard in keyof TGuards]:
            LambderNoExtraKeys<TGuards[TGuard], LambderGuardsMap<TSessionData>[string]>
            & LambderGuardRefusalsKnown<TGuards[TGuard], TRefusals>;
    };

/**
 * The names create()'s sessionGuards may hold, read off the guards given
 * beside it. Guards read through their wide shape (a separately typed
 * options object, whose guard names are any string) say nothing to check,
 * so any name passes and creation checks it.
 */
type LambderSessionGuardsCheck<TGuards> =
    LambderMergedNamedMaps<TGuards> extends infer TMerged
        ? string extends keyof TMerged ? readonly string[]
        : readonly LambderSessionGuardNames<LambderGuardMetaMap<TMerged>>[]
        : never;

/**
 * The surplus-key rule one level down, over the option objects a typo is
 * worst on. Excess-property checking is off for the WHOLE literal under
 * `const TOptions`, nested objects included, and the top-level rule does not
 * reach inside them. Unchecked, `idempotency: { failOpn: false }` would leave
 * the engine failing open, `callerIdentitiy` would leave every public replay
 * key a bearer token, `session: { tokenCookieKe }` would leave the session
 * cookie under its default name, and `guards: { g: { sesion: true } }` would
 * leave a guard reading a context with no session. Each nested object is
 * checked against its own option's shape, so the error lands on the
 * misspelled key.
 */
export type LambderNestedOptionChecks<TSessionData, TOptions extends LambderCreateOptions<TSessionData>, TRefusals = TOptions["refusals"]> = {
    session?: LambderNoExtraKeys<NonNullable<TOptions["session"]>, LambderOptionShape<TSessionData, "session">> & {
        cookie?: LambderNoExtraKeys<NonNullable<NonNullable<TOptions["session"]>["cookie"]>, LambderSessionCookieOptions>;
    };
    idempotency?: LambderNoExtraKeys<NonNullable<TOptions["idempotency"]>, LambderOptionShape<TSessionData, "idempotency">>;
    crashes?: LambderNoExtraKeys<NonNullable<TOptions["crashes"]>, LambderOptionShape<TSessionData, "crashes">>;
    originProof?: LambderNoExtraKeys<NonNullable<TOptions["originProof"]>, LambderOptionShape<TSessionData, "originProof">>;
    rateLimits?: LambderNoExtraKeys<NonNullable<TOptions["rateLimits"]>, LambderOptionShape<TSessionData, "rateLimits">> & {
        policies?: LambderRateLimitPolicyChecks<NonNullable<NonNullable<TOptions["rateLimits"]>["policies"]>>;
    };
    guards?: LambderGuardChecks<TSessionData, NonNullable<TOptions["guards"]>, TRefusals>;
    // Held to the guards given beside it: a name that is no guard, or a
    // guard that could not run on every session endpoint (one that needs no
    // session, takes an input or a parameter, or returns a value), is
    // refused on the name.
    sessionGuards?: LambderSessionGuardsCheck<NonNullable<TOptions["guards"]>>;
    // The object form of `files` (`{ source, memoryCache }`); a bare source
    // is a class instance and has nothing to misspell.
    files?: TOptions["files"] extends { source: unknown }
        ? LambderNoExtraKeys<TOptions["files"], Extract<LambderFilesOption, { source: unknown }>>
        : unknown;
    // `cors` and `compression` are `boolean | object`, so the check applies
    // only to the object form. cors matters most: a typo beside a valid key
    // (`{ origns: [...] }`) would leave the config with no allowlist, which
    // allowedCorsOriginOf reads as `"*"`, every origin allowed.
    cors?: TOptions["cors"] extends object
        ? LambderNoExtraKeys<TOptions["cors"], LambderCorsConfig>
        : unknown;
    compression?: TOptions["compression"] extends object
        ? LambderNoExtraKeys<TOptions["compression"], LambderResponseCompressionSettings>
        : unknown;
};


/**
 * Everything create() refuses before an instance exists, in one place: a
 * value that cannot work is a startup error naming the option, not a 404 on
 * every API call (an apiPath with no leading slash) or a 500 on every
 * response (maxResponseBytes: 0) that an app discovers in production.
 */
export const assertCreateOptions = (options: LambderMergedCreateOptions<any>): void => {
    // The path is compared to ctx.path, which always starts with a slash, so
    // apiPath: "api" would make every API call a 404 with no reason given.
    if(options.apiPath !== undefined && (options.apiPath === "" || !options.apiPath.startsWith("/"))){
        throw new Error(`Lambder: apiPath must be a path starting with "/", got ${JSON.stringify(options.apiPath)}.`);
    }
    // 0 or a negative ceiling would turn every response into the size guard's own 500.
    if(options.maxResponseBytes !== undefined) assertPositiveInteger(options.maxResponseBytes, "maxResponseBytes");
    // 0 or a negative bound would give up on every report before it started.
    if(options.crashes?.reportTimeoutMs !== undefined) assertPositiveInteger(options.crashes.reportTimeoutMs, "crashes.reportTimeoutMs");

    // Credentials with every origin allowed would echo whatever Origin asked,
    // so any website could read a signed-in user's session routes. The usual
    // reason to turn credentials on (SameSite=None cookies) is exactly the
    // setting in which that is reachable.
    const cors = options.cors;
    if(typeof cors === "object" && cors.credentials && (cors.origins === undefined || cors.origins === "*")){
        throw new Error('Lambder: cors.credentials needs cors.origins to be an allowlist or a predicate. With every origin allowed, any website could make credentialed calls and read the answers.');
    }

    // The vocabulary, and every code a guard names against it: a guard built
    // by the standalone lambderGuard() meets the vocabulary here first.
    const vocabulary = readRefusalVocabulary(options.refusals);
    for(const [name, guard] of Object.entries(options.guards ?? {})){
        assertRefusalCodesDeclared(`guard "${name}"`, (guard?.refusals ?? []) as readonly string[], vocabulary);
    }
    if(options.requireRefusalCodes && !vocabulary){
        throw new Error("Lambder: requireRefusalCodes needs a refusals vocabulary to name codes from; declare one with initLambder().declareRefusals().");
    }

    if(options.requireApiGuards && !options.guards){
        throw new Error("Lambder: requireApiGuards needs a guards map at creation for APIs to declare from.");
    }
    if(options.sessionGuards !== undefined && !options.guards){
        throw new Error("Lambder: sessionGuards needs a guards map at creation to name guards from.");
    }

    if(options.originProof !== undefined) assertOriginProof(options);

    if(options.callSummary !== undefined && options.callSummary !== false && typeof options.callSummary !== "function"){
        throw new Error("Lambder: callSummary is false, or a function that receives each call's summary.");
    }
};

/** Shortest secret an origin proof takes: one a sender could guess is no proof. 32 characters of hex or base64 is 128 bits or more. */
export const MIN_ORIGIN_PROOF_SECRET_LENGTH = 32;

/** A header name as a proxy writes one. */
const HEADER_NAME_PATTERN = /^[A-Za-z0-9-]+$/;

/**
 * An origin proof that proves something: a header name, secrets long enough
 * not to guess, and proxy headers that are header names. It needs no
 * trusted header to guard: ctx.arrivedVia is worth having on its own.
 */
const assertOriginProof = (options: LambderMergedCreateOptions<any>): void => {
    const proof = options.originProof!;
    if(typeof proof?.header !== "string" || !HEADER_NAME_PATTERN.test(proof.header)){
        throw new Error("Lambder: originProof.header must be a header name, such as \"x-origin-proof\".");
    }
    if(!Array.isArray(proof.secrets) || proof.secrets.length === 0){
        throw new Error("Lambder: originProof.secrets must list the secret the proxy sets, with the previous one beside it during a rotation.");
    }
    for(const secret of proof.secrets){
        if(typeof secret !== "string" || secret.length < MIN_ORIGIN_PROOF_SECRET_LENGTH){
            throw new Error(`Lambder: every originProof secret must be a string of at least ${MIN_ORIGIN_PROOF_SECRET_LENGTH} characters; a shorter one could be guessed, and a guessed proof proves nothing.`);
        }
    }
    const proxyHeaders: unknown = proof.proxyHeaders ?? [];
    if(!Array.isArray(proxyHeaders) || proxyHeaders.some((name) => typeof name !== "string" || !HEADER_NAME_PATTERN.test(name))){
        throw new Error("Lambder: originProof.proxyHeaders must list header names the proxy writes, such as [\"cf-ipcountry\"].");
    }
    const proxyWritten: string[] = [...(options.trustedClientIpHeaders ?? []), ...(options.trustedHostHeaders ?? []), ...proxyHeaders];
    if(proxyWritten.some((name) => name.toLowerCase() === proof.header.toLowerCase())){
        throw new Error(`Lambder: originProof.header "${proof.header}" is also a trusted or proxy header; the proof is its own header, which the app never reads.`);
    }
};
