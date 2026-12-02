/**
 * A Lambder server as a Cloudflare Worker (getWorkerHandler): a Fetch API
 * request in, the server's own answer out as a Response, with nothing of the
 * server running differently. Driven here with the Request and Response Node
 * has; tests/worker runs the same handler in the Workers runtime itself.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { z } from 'zod';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import Lambder, { initLambder } from '../../src/core/Lambder.js';
import { lambderGuard } from '../../src/core/LambderPolicyBuilders.js';
import LambderCaller from '../../src/client/LambderCaller.js';
import { currentWorkerRequest, type LambderWorkerExecutionContext, type LambderWorkerHandler } from '../../src/core/LambderWorkerHandler.js';
import type { LambderCallSummary } from '../../src/core/LambderCallSummary.js';
import { LAMBDER_WORKER_API_ID } from '../../src/shared/wire/LambderEventApiIds.js';
import { html } from '../../src/shared/LambderHtml.js';
import { createMockContext, createMockEventV2 } from '../helpers.js';

const ORIGIN = 'https://shop.example.com';

/** What a Worker's runtime hands `fetch` beside the request: the promises it was asked to wait for. */
const executionContext = (): LambderWorkerExecutionContext & { waited: Promise<unknown>[] } => {
    const waited: Promise<unknown>[] = [];
    return { waited, waitUntil: (promise) => { waited.push(promise); } };
};

/** One request to a Worker handler, as the runtime would make it. */
const ask = <TEnv>(worker: LambderWorkerHandler<TEnv>, path: string, init: RequestInit & { env?: TEnv } = {}): Promise<Response> => {
    const { env, ...requestInit } = init;
    return worker.fetch(new Request(`${ORIGIN}${path}`, requestInit), env as TEnv, executionContext());
};

/** A body long and plain enough for the server to compress when compression is on. */
const LONG_ROWS = { rows: Array.from({ length: 400 }, (_, index) => `row number ${index}`) };

afterEach(() => { vi.unstubAllGlobals(); });

describe('A Worker handler', () => {
    it('answers a route with the server\'s own answer', async () => {
        const worker = new Lambder()
            .addRoute('/hello', (_ctx, res) => res.html(html`<p>Hello</p>`, { headers: { 'X-One': 'x' } }))
            .getWorkerHandler();

        const response = await ask(worker, '/hello');
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('text/html');
        expect(response.headers.get('x-one')).toBe('x');
        expect(await response.text()).toBe('<p>Hello</p>');

        expect((await ask(worker, '/nothing-here')).status).toBe(404);
    });

    it('hands the server the request: method, path, query, body, cookies, host and the visitor\'s address', async () => {
        const worker = new Lambder()
            .addRoute({ path: '/orders/:id', method: 'POST' }, (ctx, res) => res.json({
                method: ctx.method,
                path: ctx.path,
                id: ctx.pathParams.id,
                page: ctx.get.page,
                note: ctx.post.note,
                session: ctx.cookie.session,
                host: ctx.host,
                ip: ctx.ip,
                arrivedVia: ctx.arrivedVia,
                eventFormat: ctx.eventFormat,
                apiId: ctx.event.requestContext.apiId,
            }))
            .getWorkerHandler();

        const response = await ask(worker, '/orders/caf%C3%A9?page=2', {
            method: 'POST',
            headers: { 'content-type': 'application/json', cookie: 'session=abc; theme=dark', 'cf-connecting-ip': '203.0.113.9' },
            body: JSON.stringify({ note: 'leave at the door' }),
        });
        expect(await response.json()).toEqual({
            method: 'POST',
            path: '/orders/café',
            id: 'café',
            page: '2',
            note: 'leave at the door',
            session: 'abc',
            host: 'shop.example.com',
            // With no trustedClientIpHeaders: the address is the event's own.
            ip: '203.0.113.9',
            arrivedVia: 'unverified',
            eventFormat: 'v2',
            apiId: LAMBDER_WORKER_API_ID,
        });
    });

    it('decodes a path once, so an escaped escape names its text and never another route', async () => {
        const worker = new Lambder()
            .addRoute('/admin', (_ctx, res) => res.text('admin'))
            .addRoute('/files/:name', (ctx, res) => res.json({ name: ctx.pathParams.name, path: ctx.path }))
            .getWorkerHandler();

        expect(await (await ask(worker, '/admin')).text()).toBe('admin');
        expect((await ask(worker, '/%2561dmin')).status).toBe(404);
        // An encoded slash stays inside its segment.
        expect(await (await ask(worker, '/files/a%2Fb')).json()).toEqual({ name: 'a/b', path: '/files/a%2Fb' });
    });

    it('resolves a path\'s dot segments before the server sees it, as the runtime\'s URL does', async () => {
        const worker = new Lambder()
            .addRoute('/admin', (_ctx, res) => res.text('admin'))
            .addRoute('/x/:rest', (ctx, res) => res.json({ rest: ctx.pathParams.rest }))
            .getWorkerHandler();

        // Not smuggled past the server: the URL itself names /admin, written this way or that.
        expect(await (await ask(worker, '/x/%2e%2e/admin')).text()).toBe('admin');
        expect(await (await ask(worker, '/x/../admin')).text()).toBe('admin');
        // An escaped escape is text, and stays inside its segment.
        expect(await (await ask(worker, '/x/%252e%252e')).json()).toEqual({ rest: '%2e%2e' });
    });

    it('answers an API call from the typed caller', async () => {
        const shop = initLambder().create({
            guards: { open: lambderGuard({ handler: (_ctx, _params, _reason: string) => {} }) },
            requireApiGuards: true,
        });
        const lambder = shop.registerApiGroups(shop.defineApiGroup('order', {
            place: shop.defineApi({
                input: z.object({ sku: z.string().min(1) }),
                output: z.object({ placed: z.literal(true), sku: z.string(), ip: z.string() }),
                guards: { open: 'anyone may order' },
            }, async ({ apiPayload, ip }) => ({ placed: true as const, sku: apiPayload.sku, ip })),
        }));
        const worker = lambder.getWorkerHandler();
        vi.stubGlobal('fetch', (url: string, init: RequestInit) => worker.fetch(
            new Request(url, { ...init, headers: { ...init.headers as Record<string, string>, 'cf-connecting-ip': '198.51.100.4' } }),
            {}, executionContext(),
        ));

        const caller = new LambderCaller<typeof lambder.ApiContract>({ apiPath: `${ORIGIN}/api` });
        expect(await caller.order.place({ sku: 'apple' })).toEqual({ placed: true, sku: 'apple', ip: '198.51.100.4' });
        const refused = await caller.order.place.outcome({ sku: '' });
        expect(refused).toMatchObject({ ok: false, reason: 'validation', status: 422 });
    });

    it('keeps each Set-Cookie its own header', async () => {
        const worker = new Lambder()
            .addRoute('/set', (ctx, res) => {
                ctx.addResponseHeader('Set-Cookie', 'a=1; Path=/; Expires=Wed, 09 Jun 2027 10:18:14 GMT');
                ctx.addResponseHeader('Set-Cookie', 'b=2; Path=/');
                return res.text('ok');
            })
            .getWorkerHandler();

        const response = await ask(worker, '/set');
        expect(response.headers.getSetCookie()).toEqual(['a=1; Path=/; Expires=Wed, 09 Jun 2027 10:18:14 GMT', 'b=2; Path=/']);
    });

    it('answers bytes as bytes', async () => {
        const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe]);
        const worker = new Lambder()
            .addRoute('/pixel', (_ctx, res) => res.raw({ statusCode: 200, headers: { 'Content-Type': 'image/png' }, body: bytes }))
            .getWorkerHandler();

        const response = await ask(worker, '/pixel');
        expect(response.headers.get('content-type')).toBe('image/png');
        expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    });

    it('answers a HEAD, an empty answer and a revalidation without a body', async () => {
        const worker = new Lambder()
            .addRoute({ path: '/page', method: ['GET', 'HEAD'] }, (_ctx, res) => res.text('the page'))
            .addRoute('/gone', (_ctx, res) => res.raw({ statusCode: 204, body: null }))
            .getWorkerHandler();

        const head = await ask(worker, '/page', { method: 'HEAD' });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe('');

        const empty = await ask(worker, '/gone');
        expect(empty.status).toBe(204);
        expect(empty.body).toBeNull();

        const first = await ask(worker, '/page');
        const etag = first.headers.get('etag')!;
        expect(etag).toBeTruthy();
        const revalidated = await ask(worker, '/page', { headers: { 'if-none-match': etag } });
        expect(revalidated.status).toBe(304);
        expect(revalidated.body).toBeNull();
    });

    it('answers a crash as the server does, rather than throwing', async () => {
        const worker = new Lambder({ crashes: { report: () => {} } })
            .addRoute('/crash', () => { throw new Error('the handler failed'); })
            .getWorkerHandler();

        const response = await ask(worker, '/crash');
        expect(response.status).toBe(500);
        expect(await response.text()).not.toContain('the handler failed');
    });

    it('names the invocation by the request\'s Ray ID', async () => {
        const summaries: LambderCallSummary[] = [];
        const worker = new Lambder({ callSummary: (summary) => { summaries.push(summary); } })
            .addRoute('/hello', (_ctx, res) => res.text('hi'))
            .getWorkerHandler();

        await ask(worker, '/hello', { headers: { 'cf-ray': '230b030023ae2822-SJC' } });
        expect(summaries).toMatchObject([{ route: '/hello', status: 200, requestId: '230b030023ae2822-SJC' }]);
    });
});

describe('The headers an app trusts a proxy to write', () => {
    // An app deployed twice: behind a proxy on Lambda, whose headers it
    // trusts, and as a Worker, where nothing but the visitor writes them.
    const whoami = (options: ConstructorParameters<typeof Lambder>[0]) => new Lambder({
        trustedClientIpHeaders: ['x-viewer-address'],
        trustedHostHeaders: ['x-forwarded-host'],
        ...options,
    }).addRoute('/whoami', (ctx, res) => res.json({ ip: ctx.ip, host: ctx.host, arrivedVia: ctx.arrivedVia, proof: ctx.header('x-origin-proof') ?? null }, { etag: false }));

    const claimed = { 'cf-connecting-ip': '203.0.113.9', 'x-viewer-address': '10.9.8.7', 'x-forwarded-host': 'elsewhere.example.com' };

    it('are not read on a Worker, where the visitor would be the one writing them', async () => {
        const response = await ask(whoami({}).getWorkerHandler(), '/whoami', { headers: claimed });
        expect(await response.json()).toEqual({ ip: '203.0.113.9', host: 'shop.example.com', arrivedVia: 'unverified', proof: null });
    });

    it('are still read behind a gateway, as they were', async () => {
        const result = await whoami({}).getHandler()(
            createMockEventV2('/whoami', { headers: { host: 'localhost', ...claimed } }),
            createMockContext(),
        );
        expect(JSON.parse(result.body)).toMatchObject({ ip: '10.9.8.7', host: 'elsewhere.example.com' });
    });

    it('are read on a Worker for a request that carries the origin proof, and for no other', async () => {
        const worker = whoami({ originProof: { header: 'x-origin-proof', secrets: ['the-secret-the-proxy-sends-0123456789abcdef'] } }).getWorkerHandler();

        const proven = await ask(worker, '/whoami', { headers: { ...claimed, 'x-origin-proof': 'the-secret-the-proxy-sends-0123456789abcdef' } });
        expect(await proven.json()).toEqual({ ip: '10.9.8.7', host: 'elsewhere.example.com', arrivedVia: 'proxy', proof: null });

        const direct = await ask(worker, '/whoami', { headers: { ...claimed, 'x-origin-proof': 'a-guess' } });
        expect(await direct.json()).toEqual({ ip: '203.0.113.9', host: 'shop.example.com', arrivedVia: 'direct', proof: null });
    });
});

describe('Compression on a Worker', () => {
    const rows = (options: ConstructorParameters<typeof Lambder>[0] = {}) =>
        new Lambder(options).addRoute('/rows', (_ctx, res) => res.json(LONG_ROWS));

    it('is left to the network unless the app names it', async () => {
        const response = await ask(rows().getWorkerHandler(), '/rows', { headers: { 'accept-encoding': 'br, gzip' } });
        expect(response.headers.get('content-encoding')).toBeNull();
        expect(await response.json()).toEqual(LONG_ROWS);
    });

    it('leaves the same app compressing behind an HTTP API, as it did', async () => {
        const result = await rows().getHandler()(
            createMockEventV2('/rows', { headers: { host: 'localhost', 'accept-encoding': 'br, gzip' } }),
            createMockContext(),
        );
        expect(result.headers?.['Content-Encoding']).toBe('br');
    });

    it('is the server\'s own when the app names it, in the encoding the visitor asked for', async () => {
        const worker = rows({ compression: true }).getWorkerHandler();

        const brotli = await ask(worker, '/rows', { headers: { 'accept-encoding': 'br, gzip' } });
        expect(brotli.headers.get('content-encoding')).toBe('br');
        expect(JSON.parse(brotliDecompressSync(Buffer.from(await brotli.arrayBuffer())).toString('utf8'))).toEqual(LONG_ROWS);

        // The network's rewritten header says br; the visitor's own, kept on request.cf, does not.
        const request = new Request(`${ORIGIN}/rows`, { headers: { 'accept-encoding': 'br, gzip' } });
        Object.defineProperty(request, 'cf', { value: { clientAcceptEncoding: 'gzip' } });
        const gzip = await worker.fetch(request, {}, executionContext());
        expect(gzip.headers.get('content-encoding')).toBe('gzip');
        expect(JSON.parse(gunzipSync(Buffer.from(await gzip.arrayBuffer())).toString('utf8'))).toEqual(LONG_ROWS);

        const identity = await ask(worker, '/rows');
        expect(identity.headers.get('content-encoding')).toBeNull();
    });

    it('stays off when the app turns it off', async () => {
        const response = await ask(rows({ compression: false }).getWorkerHandler(), '/rows', { headers: { 'accept-encoding': 'br, gzip' } });
        expect(response.headers.get('content-encoding')).toBeNull();
    });
});

describe('A request body over the limit', () => {
    it('is answered 413 before the server sees the request', async () => {
        let reached = 0;
        const worker = new Lambder()
            .addRoute({ path: '/upload', method: 'POST' }, (ctx, res) => {
                reached += 1;
                return res.json({ bytes: ctx.rawBody.length });
            })
            .getWorkerHandler({ maxRequestBytes: 16 });

        const within = await ask(worker, '/upload', { method: 'POST', body: 'x'.repeat(16), headers: { 'content-type': 'text/plain' } });
        expect(await within.json()).toEqual({ bytes: 16 });

        const over = await ask(worker, '/upload', { method: 'POST', body: 'x'.repeat(17), headers: { 'content-type': 'text/plain' } });
        expect(over.status).toBe(413);
        expect(over.headers.get('cache-control')).toBe('no-store');
        expect(reached).toBe(1);
    });

    it('takes a whole number of bytes for the limit and nothing else', () => {
        const lambder = new Lambder();
        for(const maxRequestBytes of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]){
            expect(() => lambder.getWorkerHandler({ maxRequestBytes }), String(maxRequestBytes)).toThrow(/maxRequestBytes/);
        }
        expect(() => lambder.getWorkerHandler({ maxRequestBytes: 0 })).not.toThrow();
    });
});

describe('currentWorkerRequest', () => {
    type Env = { GREETING: string };

    it('hands a handler the request, the bindings and the execution context it runs under', async () => {
        const worker = new Lambder()
            .addRoute('/greet', (_ctx, res) => {
                const current = currentWorkerRequest<Env>()!;
                current.ctx.waitUntil(Promise.resolve('after the answer'));
                return res.json({ greeting: current.env.GREETING, url: current.request.url });
            })
            .getWorkerHandler<Env>();

        const ctx = executionContext();
        const response = await worker.fetch(new Request(`${ORIGIN}/greet`), { GREETING: 'good evening' }, ctx);
        expect(await response.json()).toEqual({ greeting: 'good evening', url: `${ORIGIN}/greet` });
        expect(await Promise.all(ctx.waited)).toEqual(['after the answer']);
    });

    it('keeps requests answered at the same time apart', async () => {
        const worker = new Lambder()
            .addRoute('/greet', async (ctx, res) => {
                await new Promise((resolve) => setTimeout(resolve, ctx.get.wait === 'long' ? 20 : 1));
                return res.json({ greeting: currentWorkerRequest<Env>()!.env.GREETING });
            })
            .getWorkerHandler<Env>();

        const [slow, fast] = await Promise.all([
            ask(worker, '/greet?wait=long', { env: { GREETING: 'first' } }),
            ask(worker, '/greet', { env: { GREETING: 'second' } }),
        ]);
        expect(await slow.json()).toEqual({ greeting: 'first' });
        expect(await fast.json()).toEqual({ greeting: 'second' });
    });

    it('is null anywhere but under a Worker handler, a Lambda included', async () => {
        expect(currentWorkerRequest()).toBeNull();
        let seen: unknown = 'unset';
        const lambder = new Lambder().addRoute('/hello', (_ctx, res) => {
            seen = currentWorkerRequest();
            return res.text('hi');
        });
        await lambder.getHandler()(createMockEventV2('/hello'), createMockContext());
        expect(seen).toBeNull();
    });
});
