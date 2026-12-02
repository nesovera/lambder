/**
 * The fixture shop's Worker module: what tests/worker/workerd.test.ts bundles
 * and the Workers runtime loads. The runtime takes every export of a Worker's
 * module for a handler, so this module exports the handler and nothing else;
 * the shop itself, and what the test reads of it, are shop.ts.
 */

import { compressingShop, LEAVE_EARLY_HEADER, shop, SHOP_MAX_REQUEST_BYTES, slowLoadShop, slowStartShop, type ShopEnv } from "./shop.js";
import type { LambderWorkerHandler } from "../../../src/index.js";

const shopWorker = shop.getWorkerHandler<ShopEnv>({ maxRequestBytes: SHOP_MAX_REQUEST_BYTES });

/** The other instances behind the same Worker, each by the first segment of the paths it answers. */
const workersByFirstSegment = new Map<string, LambderWorkerHandler<ShopEnv>>([
    ["compressed", compressingShop.getWorkerHandler<ShopEnv>()],
    ["slow-start", slowStartShop.getWorkerHandler<ShopEnv>()],
    ["slow-load", slowLoadShop.getWorkerHandler<ShopEnv>()],
]);

const worker: LambderWorkerHandler<ShopEnv> = {
    fetch: async (request, env, ctx) => {
        const answer = (workersByFirstSegment.get(new URL(request.url).pathname.split("/")[1]!) ?? shopWorker).fetch(request, env, ctx);
        if(!request.headers.has(LEAVE_EARLY_HEADER)) return await answer;
        // Long enough for the app to have begun what it is slow at. The
        // answer then ends the request, and the runtime its work with it.
        await new Promise((resolve) => setTimeout(resolve, 200));
        return new Response("left early");
    },
};

export default worker;
