/**
 * A Worker built on the package, under Cloudflare's own types, as an app on
 * Workers compiles one. tests/package/worker-types.test.ts compiles it and
 * expects no error, so every `@ts-expect-error` here is a mistake the types
 * have to catch.
 */

import { currentWorkerRequest, initLambder, type LambderWorkerExecutionContext } from "lambder";

// What `wrangler types` writes for a project's bindings.
declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Cloudflare {
        interface Env { ORDERS: KVNamespace; GREETING: string }
    }
}

const lambder = initLambder().create({}).addRoute("/order", async (_ctx, res) => {
    const worker = currentWorkerRequest();
    if(!worker) return res.text("not on a Worker");
    const order: string | null = await worker.env.ORDERS.get("latest");
    // @ts-expect-error a binding the project does not declare
    void worker.env.NOT_DECLARED;
    worker.ctx.waitUntil(worker.env.ORDERS.put("latest", "apple"));
    const country = worker.request.cf?.country;
    return res.json({ order, country: typeof country === "string" ? country : null });
});

// The handler is one Cloudflare's runtime calls: alone, beside a handler of
// another event, and with the project's bindings named.
export default lambder.getWorkerHandler() satisfies ExportedHandler<Cloudflare.Env>;
export const withSchedule = {
    ...lambder.getWorkerHandler(),
    async scheduled(controller, env, ctx){ ctx.waitUntil(env.ORDERS.put("at", controller.cron)); },
} satisfies ExportedHandler<Cloudflare.Env>;

/** A project that keeps its bindings in a type of its own. */
interface OwnEnv { STOCK: R2Bucket }
export const own = lambder.getWorkerHandler<OwnEnv>() satisfies ExportedHandler<OwnEnv>;
// @ts-expect-error the handler takes other bindings than the Worker has
export const mistaken = lambder.getWorkerHandler<OwnEnv>() satisfies ExportedHandler<{ ORDERS: KVNamespace }>;

/** Cloudflare's execution context is one Lambder takes, and all of it is there for a handler that names it. */
export const contextOf = (ctx: ExecutionContext): LambderWorkerExecutionContext => ctx;
export const allOfTheContext = (): void => {
    const worker = currentWorkerRequest<OwnEnv, ExecutionContext>();
    worker?.ctx.passThroughOnException();
    void worker?.ctx.props;
    void worker?.env.STOCK.head("apple");
};
