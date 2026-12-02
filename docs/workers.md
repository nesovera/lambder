# Running on Cloudflare Workers (getWorkerHandler)

A Lambder app runs as a Cloudflare Worker with one line. The Worker stands
where a gateway stands on Lambda: each request reaches the app as the event
API Gateway would have delivered, and the app's answer goes back as a
`Response`. Nothing of the app is written differently for it. The same
`create()` options, routes, APIs, guards, hooks, `ctx` and `res` run, and the
frontend's `LambderCaller` calls it the same way.

```typescript
// worker.ts
import { lambder } from "./app";

export default lambder.getWorkerHandler();
```

`lambder.getHandler()` is still there beside it, so one app can be deployed
to both.

## Setting the Worker up

The Worker needs the `nodejs_compat` compatibility flag: Lambder uses the
async context, the hashing and the compression Node provides, and the
Workers runtime provides them under that flag.

```jsonc
// wrangler.jsonc
{
    "name": "shop",
    "main": "worker.ts",
    "compatibility_date": "2026-07-01",
    "compatibility_flags": ["nodejs_compat"]
}
```

**The Worker's module exports the handler and nothing else.** The runtime
takes every export of that module for a handler, so an app's other exports
(the instance, a constant a test reads) belong in the module the Worker
imports, as `./app` is above. A type is fine anywhere: it is gone by the time
the Worker runs.

**Bundling.** `wrangler` bundles a Lambder app as it is. Another bundler is
told to leave Node's modules out of the bundle, since the runtime provides
them: by the bare names Lambder imports them under (`async_hooks`, `fs`,
`path`, `zlib`, `crypto`) as well as the `node:` ones.

```typescript
// rolldown
import { builtinModules } from "node:module";

export default {
    input: "worker.ts",
    platform: "neutral",
    external: [...builtinModules, /^node:/],
    resolve: { conditionNames: ["workerd", "worker", "import", "default"], mainFields: ["module", "main"] },
    output: { format: "es", codeSplitting: false },
};
```

```typescript
// esbuild
import { builtinModules } from "node:module";

await build({
    entryPoints: ["worker.ts"],
    bundle: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    conditions: ["workerd", "worker", "import", "default"],
    external: [...builtinModules, "node:*"],
    outfile: "dist/worker.js",
});
```

Leave the AWS SDK out as well (`@aws-sdk/*`) unless the app uses a store or a
file source that loads it.

**Types.** The bindings are the project's own `Cloudflare.Env`, which
`wrangler types` generates, and what `getWorkerHandler()` returns satisfies
Cloudflare's `ExportedHandler`:

```typescript
export default lambder.getWorkerHandler() satisfies ExportedHandler<Cloudflare.Env>;
```

A project that keeps its bindings in a type of its own names it:
`getWorkerHandler<Env>()`, `currentWorkerRequest<Env>()`.

Lambder declares the few types it needs itself and its suite holds them to
`@cloudflare/workers-types`, so an app needs no types package to call this.
A Worker's project sets `skipLibCheck`: Lambder's declarations name Node's
`Buffer`, and Node's types and Cloudflare's declare some of the same names.

## What a handler sees

`ctx.event` is a payload format 2.0 event, as behind an HTTP API or a
Function URL, and `ctx.eventFormat` is `"v2"`.

| | On a Worker |
| --- | --- |
| `ctx.path` | The path decoded exactly once, as on every gateway: `/%2561dmin` is never `/admin`, and a slash inside a segment stays `%2F`. The Worker hands the path over still percent-encoded, as a Function URL does, from a URL the runtime has already normalized: its `.` and `..` segments are resolved, written encoded (`%2e%2e`) or not, and a backslash is a slash |
| `ctx.ip` | The address Cloudflare observed (its `CF-Connecting-IP` header), with no `trustedClientIpHeaders` to configure. On a request another Worker of the same zone sent, it is the address that Worker passed on |
| `ctx.host` | The host the request named |
| `trustedClientIpHeaders`, `trustedHostHeaders` | Not read, unless the app has an `originProof` and the request carries it. Nothing in front of a Worker writes those headers but the visitor, so an app that trusts one for its Lambda deployment (a CloudFront viewer address, a forwarded host) is not led by it here |
| `ctx.header()` | The request's own headers, Cloudflare's among them (`cf-ipcountry`, `cf-ray`). `accept-encoding` is the visitor's own: Cloudflare rewrites that header before a Worker sees it and keeps the visitor's value aside, and Lambder reads it from there |
| `ctx.event.body` | Text for a text, JSON, JavaScript or XML body; base64 with `isBase64Encoded` for anything else, a form's `application/x-www-form-urlencoded` included. `ctx.rawBody` and `ctx.post` read both, as behind a gateway |
| `ctx.lambdaContext.awsRequestId` | The request's Ray ID, so the call summary and a crash report name the request as Cloudflare's own logs do; a random id where the request carries none (a local run) |
| `ctx.arrivedVia` | `"unverified"`, or what `originProof` says when the app configures one |

The address and the Ray ID are headers Cloudflare's network writes. Where
that network is not in front (`wrangler dev`, Miniflare, a test), they are
whatever the client sent: a local run takes a `CF-Connecting-IP` header a
client writes as it is, and has no Ray ID.

## Bindings, `waitUntil` and the request itself

`currentWorkerRequest()` hands back what the runtime handed the Worker: the
bindings, the execution context and the request. It works from anywhere under
a request (a route or API handler, a hook, a guard, a library they call), and
it is `null` anywhere else, a Lambda included, so code that runs on both asks
and branches.

```typescript
import { currentWorkerRequest } from "lambder";

const placeOrder = defineApi({ input, output, guards }, async ({ apiPayload }) => {
    const worker = currentWorkerRequest();
    if(worker){
        await worker.env.ORDERS.put(apiPayload.sku, "placed");
        // After the answer has gone out.
        worker.ctx.waitUntil(notifyWarehouse(apiPayload.sku));
        const country = worker.request.cf?.country;
    }
    return { placed: true };
});
```

A binding the project does not declare is a type error. `ctx` is typed with
`waitUntil` alone; a project with Cloudflare's types names its
`ExecutionContext` for the rest of it (`passThroughOnException`, `props`):

```typescript
const worker = currentWorkerRequest<Cloudflare.Env, ExecutionContext>();
```

Nothing checks a type argument named in that call, so leave `Env` out where
the project has `Cloudflare.Env`.

`request` is the request as the runtime handed it over, for what the context
does not carry (its `cf` properties). Its body has been read: `ctx.rawBody`,
`ctx.post` and `ctx.event.body` have it. Cloudflare's own
`import { env } from "cloudflare:workers"` reaches the bindings too.

## What differs from Lambda

- **Compression is off unless the app names it.** Cloudflare's network
  compresses what a Worker answers, for each visitor as that visitor accepts
  it, so by default Lambder leaves the body alone, as it does behind a REST
  API. With `compression` named at `create()`, `true` included, Lambder
  compresses as it does on Lambda and the answer goes out as it is. That
  spends the Worker's CPU time, which a Worker is limited in, on work the
  network does anyway; name it when an answer has to be compressed before it
  leaves the Worker. A handler's own `compress: true` still forces it for one
  answer.
- **A request body has a limit of the app's choosing.** A body over
  `maxRequestBytes` is answered `413` before the app sees the request:

  ```typescript
  export default lambder.getWorkerHandler({ maxRequestBytes: 1_000_000 });
  ```

  The default is 6 MB, what a Lambda invocation takes, so an app refuses the
  same requests wherever it runs. The body is held in memory whole.
- **`maxResponseBytes` still guards the answer** (default 5,500,000). It is
  there for Lambda's cap, which a Worker does not have; raise it at
  `create()` for an app that answers more.
- **The call summary line is a `console.log` line.** The Workers runtime
  prefixes what is written to standard output, and hands a `console.log` line
  on as it is, so that is where Lambder writes each call's JSON line on a
  Worker. `callSummary` takes a function or `false` as everywhere.
- **A `created` hook, and a lazy group's loader, may run more than once at
  the start.** The runtime answers many requests at once and ends a request's
  work with the request, so no request waits for a run another one started:
  the requests that arrive before the first run has finished each run their
  own. Once one has finished, none runs again. A hook that fetches something
  and keeps it is fine run twice; register routes, APIs and hooks where the
  app is built rather than in a `created` hook.
- **Nothing of Lambda's is there.** `ctx.lambdaContext` carries the request's
  id and plausible values for the rest: a Worker has no function ARN, log
  group or deadline to count down to.

## What does not carry over

- **Files from disk.** A Worker has no disk, so `LambderLocalFileSource`
  finds nothing there. Serve an app's files with Cloudflare's static assets,
  or give `files` a source that reads over the network.
- **State in memory.** The memory stores (`LambderMemorySessionStore` and the
  others) hold what they hold in one instance of the Worker, and Cloudflare
  runs many and replaces them at will, so they are for tests. Sessions, rate
  limits, idempotency, one-shot secrets and the cache need a store every
  instance shares. The DynamoDB stores are not tested on Workers.
- **Calling another function.** `LambderInvokeCaller` is a Lambda invoke.
- **Events that are not requests.** `addAction` answers what Lambda delivers
  that is no HTTP request. A Worker's own (`scheduled`, `queue`) are not
  handed to it: export those beside `fetch` yourself, since what
  `getWorkerHandler()` returns is an object you can spread.

## What the suite runs in the Workers runtime

`tests/worker` bundles an app and runs it in `workerd`, the Workers runtime
itself: a route with its ETag and revalidation, a typed API call and its
refusal, the CORS preflight, a session started and read back from its cookies
(over the memory store), path decoding, a binary answer, a crash, a binding
and `waitUntil` through `currentWorkerRequest()`, the body limit, compression
left alone and compression named, the call summary line, and the app starting
and a lazy group loading after the request that began either ended early. What
is not listed there has not run there.
