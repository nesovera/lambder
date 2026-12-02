/**
 * A small shop, for tests/worker/workerd.test.ts, which runs it as a
 * Cloudflare Worker in the Workers runtime itself (worker.ts is the Worker's
 * module). It uses what an app would: routes, a typed API, sessions, CORS, a
 * binding and `waitUntil`, with the call summary and the crash report left
 * at their defaults so the runtime's own output carries them.
 */

import { z } from "zod";
import { currentWorkerRequest, html, initLambder, lambderGuard, LambderMemorySessionStore } from "../../../src/index.js";

/** The Worker's bindings, as the test declares them. */
export type ShopEnv = { GREETING: string };

/** The site whose pages call the shop's API from the browser. */
export const SHOP_SITE = "https://shop.example.com";

/** An answer long and plain enough for the server to compress when compression is on. */
export const LONG_ROWS = { rows: Array.from({ length: 400 }, (_, index) => `row number ${index}`) };

/** The bytes the pixel route answers, none of them text. */
export const PIXEL_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe];

/** The longest body the shop takes, set low so a test can pass it. */
export const SHOP_MAX_REQUEST_BYTES = 4096;

type ShopSession = { name: string };

const shopApp = initLambder<ShopSession>().create({
    cors: { origins: [SHOP_SITE], credentials: true },
    session: { store: new LambderMemorySessionStore(), sessionSalt: "a-salt-for-the-worker-fixture-only" },
    guards: {
        open: lambderGuard({ handler: (_ctx, _params, _reason: string) => {} }),
    },
    requireApiGuards: true,
});

const orderApis = shopApp.defineApiGroup("order", {
    place: shopApp.defineApi({
        input: z.object({ sku: z.string().min(1) }),
        output: z.object({ placed: z.literal(true), sku: z.string() }),
        guards: { open: "anyone may order" },
    }, async ({ apiPayload }) => ({ placed: true as const, sku: apiPayload.sku })),
});

/** What a promise handed to `waitUntil` left behind, for the request after it to read. */
let leftAfterAnswer: string | null = null;

export const shop = shopApp.registerApiGroups(orderApis)
    .addRoute({ path: "/hello", method: ["GET", "HEAD"] }, (_ctx, res) => res.html(html`<p>Hello</p>`))
    .addRoute("/admin", (_ctx, res) => res.text("admin"))
    .addRoute("/files/:name", (ctx, res) => res.json({ name: ctx.pathParams.name, path: ctx.path }))
    .addRoute("/pixel", (_ctx, res) => res.raw({ statusCode: 200, headers: { "Content-Type": "image/png" }, body: Buffer.from(PIXEL_BYTES) }))
    .addRoute("/rows", (_ctx, res) => res.json(LONG_ROWS))
    .addRoute("/crash", () => { throw new Error("the handler failed"); })
    .addRoute("/seen", (ctx, res) => res.json({
        ip: ctx.ip,
        connectingIp: ctx.header("cf-connecting-ip") ?? null,
        requestId: ctx.lambdaContext.awsRequestId,
        rayId: ctx.header("cf-ray") ?? null,
        host: ctx.host,
        page: ctx.get.page ?? null,
    }, { etag: false }))
    .addRoute({ path: "/sign-in", method: "POST" }, async (ctx, res) => {
        await ctx.sessionController.createSession("ada", { name: "Ada" });
        return res.json({ signedIn: true });
    })
    .addSessionRoute("/me", (ctx, res) => res.json({ name: ctx.session.data.name }, { etag: false }))
    .addRoute("/greet", (_ctx, res) => {
        const current = currentWorkerRequest<ShopEnv>();
        if(!current) return res.text("not on a Worker", { statusCode: 500 });
        current.ctx.waitUntil(Promise.resolve().then(() => { leftAfterAnswer = "waited"; }));
        return res.json({ greeting: current.env.GREETING, cfIsThere: "cf" in current.request }, { etag: false });
    })
    .addRoute("/after", (_ctx, res) => res.json({ left: leftAfterAnswer }, { etag: false }))
    .addRoute({ path: "/upload", method: "POST" }, (ctx, res) => res.json({ characters: ctx.rawBody.length }));

export type ShopApiContract = typeof shop.ApiContract;

/** Waits longer than any test on its first call, as a slow first reach for something does, and not at all after. */
const slowTheFirstTime = (): (() => Promise<void>) => {
    let calls = 0;
    return async () => {
        calls += 1;
        if(calls === 1) await new Promise((resolve) => setTimeout(resolve, 60_000));
    };
};

/** An app whose `created` hook is slow the first time. */
const reachTheSecretStore = slowTheFirstTime();
export const slowStartShop = initLambder().create({})
    .addHook("created", reachTheSecretStore)
    .addRoute("/slow-start/hello", (_ctx, res) => res.text("started"));

/** An app whose lazy group is slow to load the first time. */
const slowLoadApp = initLambder().create({ apiPath: "/slow-load/api" });
const reachTheGroup = slowTheFirstTime();
const stockApis = slowLoadApp.defineApiGroup("stock", {
    count: slowLoadApp.defineApi({ input: z.object({}), output: z.object({ count: z.number() }) }, async () => ({ count: 3 })),
});
export const slowLoadShop = slowLoadApp.registerApiGroups(slowLoadApp.lazyApiGroup("stock", async () => {
    await reachTheGroup();
    return stockApis;
}));

export type SlowLoadApiContract = typeof slowLoadShop.ApiContract;

/** The header a test sends to have its request answered before the app has answered, which ends the request and its work. */
export const LEAVE_EARLY_HEADER = "x-leave-early";

/** The same rows from an app that names `compression`, so the server compresses them itself. */
export const compressingShop = initLambder().create({ compression: true })
    .addRoute("/compressed/rows", (_ctx, res) => res.json(LONG_ROWS));
