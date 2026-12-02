/**
 * A Lambder server in the Workers runtime itself: the fixture app, bundled
 * the way an app's own build would bundle it, started in workerd (through
 * Miniflare, the runtime Cloudflare's own tools run locally) and called over
 * HTTP, its API with the typed caller.
 *
 * tests/core/worker-handler.test.ts covers the handler in Node, where a
 * Request and a Response are Node's. What only this file can say is that the
 * server starts and runs where a Worker runs: Node's modules by the names
 * the sources import them under, the session crypto, the ETag hash, the
 * codec, the async context, and a compressed answer reaching a client once
 * compressed.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { builtinModules } from 'node:module';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { Miniflare } from 'miniflare';
import { rolldown } from 'rolldown';
import LambderCaller from '../../src/client/LambderCaller.js';
import {
    LEAVE_EARLY_HEADER, LONG_ROWS, PIXEL_BYTES, SHOP_MAX_REQUEST_BYTES, SHOP_SITE,
    type ShopApiContract, type SlowLoadApiContract,
} from '../fixtures/worker-app/shop.js';

/**
 * The fixture as one ES module, as docs/workers.md tells an app to bundle
 * one: Node's built-ins left for the runtime to provide, and the AWS SDK,
 * which the fixture never loads, left out.
 */
const bundleWorker = async (): Promise<string> => {
    const bundle = await rolldown({
        input: fileURLToPath(new URL('../fixtures/worker-app/worker.ts', import.meta.url)),
        platform: 'neutral',
        external: [...builtinModules, /^node:/, /^@aws-sdk\//],
        resolve: { conditionNames: ['workerd', 'worker', 'import', 'default'], mainFields: ['module', 'main'] },
        logLevel: 'silent',
    });
    try {
        const { output } = await bundle.generate({ format: 'es', codeSplitting: false });
        return output[0].code;
    } finally {
        await bundle.close();
    }
};

let miniflare: Miniflare;
let origin: string;
/** What the Worker wrote to its standard output and error, line by line. */
const written: string[] = [];

const collect = (stream: Readable): void => {
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => { written.push(...chunk.split('\n').filter(Boolean)); });
};

beforeAll(async () => {
    miniflare = new Miniflare({
        modules: [{ type: 'ESModule', path: 'worker.js', contents: await bundleWorker() }],
        compatibilityDate: '2026-07-01',
        compatibilityFlags: ['nodejs_compat'],
        bindings: { GREETING: 'good evening' },
        handleRuntimeStdio: (stdout: Readable, stderr: Readable) => { collect(stdout); collect(stderr); },
        port: 0,
    });
    origin = (await miniflare.ready).origin;
}, 60_000);

afterAll(async () => { await miniflare?.dispose(); });

const ask = (path: string, init?: RequestInit): Promise<Response> => fetch(`${origin}${path}`, init);

describe('A Lambder server in the Workers runtime', () => {
    it('answers a route, tags it, and answers the revalidation with a 304', async () => {
        const first = await ask('/hello');
        expect(first.status).toBe(200);
        expect(first.headers.get('content-type')).toContain('text/html');
        expect(await first.text()).toBe('<p>Hello</p>');

        // The ETag is a hash from Node's crypto, which the runtime provides.
        const etag = first.headers.get('etag');
        expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
        const revalidated = await ask('/hello', { headers: { 'if-none-match': etag! } });
        expect(revalidated.status).toBe(304);
        expect(await revalidated.text()).toBe('');

        const head = await ask('/hello', { method: 'HEAD' });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe('');
    });

    it('answers the typed caller, a refusal included', async () => {
        const caller = new LambderCaller<ShopApiContract>({ apiPath: `${origin}/api`, timeoutMs: 10_000 });
        expect(await caller.order.place({ sku: 'apple' })).toEqual({ placed: true, sku: 'apple' });
        expect(await caller.order.place.outcome({ sku: '' })).toMatchObject({ ok: false, reason: 'validation', status: 422 });
    });

    it('answers the browser\'s question before a cross-origin call, for the site it names', async () => {
        const asked = await ask('/api/order/place', {
            method: 'OPTIONS',
            headers: { origin: SHOP_SITE, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
        });
        expect(asked.status).toBe(204);
        expect(asked.headers.get('access-control-allow-origin')).toBe(SHOP_SITE);
        expect(asked.headers.get('access-control-allow-credentials')).toBe('true');

        const stranger = await ask('/api/order/place', {
            method: 'OPTIONS',
            headers: { origin: 'https://elsewhere.example.com', 'access-control-request-method': 'POST' },
        });
        expect(stranger.headers.get('access-control-allow-origin')).toBeNull();
    });

    it('starts a session and reads it back from its cookies', async () => {
        const signedIn = await ask('/sign-in', { method: 'POST' });
        expect(await signedIn.json()).toEqual({ signedIn: true });
        const cookies = signedIn.headers.getSetCookie();
        expect(cookies.length).toBeGreaterThanOrEqual(2);

        const cookie = cookies.map((each) => each.split(';')[0]).join('; ');
        expect(await (await ask('/me', { headers: { cookie } })).json()).toEqual({ name: 'Ada' });
        expect((await ask('/me')).status).not.toBe(200);
    });

    it('decodes a path once', async () => {
        expect(await (await ask('/admin')).text()).toBe('admin');
        expect((await ask('/%2561dmin')).status).toBe(404);
        expect(await (await ask('/files/caf%C3%A9')).json()).toEqual({ name: 'café', path: '/files/café' });
        expect(await (await ask('/files/a%2Fb')).json()).toEqual({ name: 'a/b', path: '/files/a%2Fb' });
    });

    it('answers bytes as bytes', async () => {
        const response = await ask('/pixel');
        expect(response.headers.get('content-type')).toBe('image/png');
        expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(PIXEL_BYTES);
    });

    it('reads the visitor\'s address, the host and the query, and names the invocation', async () => {
        const seen = await (await ask('/seen?page=2')).json() as Record<string, string | null>;
        expect(seen.host).toBe(new URL(origin).host);
        expect(seen.page).toBe('2');
        // The address is the one the runtime's network wrote, with no trusted header configured.
        expect(seen.ip).toBeTruthy();
        expect(seen.ip).toBe(seen.connectingIp);
        // The Ray ID where the runtime wrote one, a random id where it did not.
        if(seen.rayId !== null) expect(seen.requestId).toBe(seen.rayId);
        else expect(seen.requestId).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('answers a crash as the server does', async () => {
        const response = await ask('/crash');
        expect(response.status).toBe(500);
        expect(await response.text()).not.toContain('the handler failed');
    });

    it('hands a handler the Worker\'s bindings, its request and its execution context', async () => {
        expect(await (await ask('/greet')).json()).toEqual({ greeting: 'good evening', cfIsThere: true });
        expect(await (await ask('/after')).json()).toEqual({ left: 'waited' });
    });

    it('answers a body over the limit 413, and takes one within it', async () => {
        const within = await ask('/upload', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x'.repeat(SHOP_MAX_REQUEST_BYTES) });
        expect(await within.json()).toEqual({ characters: SHOP_MAX_REQUEST_BYTES });
        const over = await ask('/upload', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x'.repeat(SHOP_MAX_REQUEST_BYTES + 1) });
        expect(over.status).toBe(413);
    });

    // The runtime ends a request's work with the request, so what the first
    // request was still doing never settles. No later request may wait for it.
    it('starts the app for the next request when the one starting it ended early', async () => {
        const left = await ask('/slow-start/hello', { headers: { [LEAVE_EARLY_HEADER]: '1' } });
        expect(await left.text()).toBe('left early');
        for(let request = 0; request < 2; request += 1){
            const next = await ask('/slow-start/hello', { signal: AbortSignal.timeout(5_000) });
            expect(await next.text()).toBe('started');
        }
    }, 15_000);

    it('loads a lazy group for the next call when the one loading it ended early', async () => {
        const stock = new LambderCaller<SlowLoadApiContract>({ apiPath: `${origin}/slow-load/api`, timeoutMs: 5_000 }).stock;
        const left = await ask('/slow-load/api/stock/count', {
            method: 'POST',
            headers: { 'content-type': 'application/json', [LEAVE_EARLY_HEADER]: '1' },
            body: JSON.stringify({ payload: {} }),
        });
        expect(await left.text()).toBe('left early');
        expect(await stock.count({})).toEqual({ count: 3 });
        expect(await stock.count({})).toEqual({ count: 3 });
    }, 15_000);

    // Whoever compressed an answer, the client sees a Content-Encoding: the
    // runtime compresses what a Worker answers uncompressed, as Cloudflare's
    // network does. What tells the two apart is the server's own mark on an
    // answer it compressed: an ETag named for the encoding, and a Vary.
    it('leaves compressing to the runtime unless the app names it', async () => {
        const response = await ask('/rows', { headers: { 'accept-encoding': 'br, gzip' } });
        expect(response.headers.get('etag')).toMatch(/^"[0-9a-f]{32}"$/);
        expect(response.headers.get('vary') ?? '').not.toContain('Accept-Encoding');
        expect(await response.json()).toEqual(LONG_ROWS);
    });

    it('sends an answer the server compressed once compressed, and readable', async () => {
        for(const encoding of ['br', 'gzip']){
            const response = await ask('/compressed/rows', { headers: { 'accept-encoding': encoding } });
            expect(response.headers.get('content-encoding'), encoding).toBe(encoding);
            expect(response.headers.get('etag'), encoding).toMatch(new RegExp(`^"[0-9a-f]{32}-${encoding}"$`));
            expect(response.headers.get('vary'), encoding).toContain('Accept-Encoding');
            // fetch decodes the body by the header: an answer compressed a
            // second time on its way out would decode to compressed bytes.
            expect(await response.json(), encoding).toEqual(LONG_ROWS);
        }
        const plain = await ask('/compressed/rows', { headers: { 'accept-encoding': 'identity' } });
        expect(plain.headers.get('content-encoding')).toBeNull();
        expect(await plain.json()).toEqual(LONG_ROWS);
    });

    it('writes each call\'s summary as a line of JSON, with nothing the runtime put before it', async () => {
        await ask('/admin');
        const summaryOf = () => written
            .filter((line) => line.startsWith('{"kind":"lambder.call"'))
            .map((line) => JSON.parse(line) as { route: string | null; status: number })
            .find((summary) => summary.route === '/admin');
        await expect.poll(summaryOf).toMatchObject({ route: '/admin', status: 200 });
        // What the runtime does to a line written to process.stdout instead.
        expect(written.filter((line) => line.startsWith('stdout: '))).toEqual([]);
    });
});
