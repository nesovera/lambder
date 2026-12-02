/**
 * The event a Worker handler builds from the request its runtime hands it:
 * what a gateway would have delivered, read off a Fetch API Request. The
 * handler itself, and the server behind it, are worker-handler.test.ts.
 */

import { describe, it, expect } from 'vitest';
import {
    DEFAULT_WORKER_MAX_REQUEST_BYTES,
    readWorkerRequestBody,
    workerEventOf,
    workerLambdaContextOf,
    workerRequestIdOf,
} from '../../src/core/LambderWorkerEvent.js';
import { createContext, isV2HttpEvent } from '../../src/core/LambderContext.js';
import { LAMBDER_WORKER_API_ID } from '../../src/shared/wire/LambderEventApiIds.js';

const NO_BODY = new Uint8Array(0);
const bytesOf = (text: string) => new TextEncoder().encode(text);

/** A request body that arrives in pieces and declares no length, as a chunked upload does. */
const chunked = (...chunks: Uint8Array[]): ReadableStream<Uint8Array> => new ReadableStream({
    start(controller){
        for(const chunk of chunks) controller.enqueue(chunk);
        controller.close();
    },
});

describe('The event a Worker handler builds', () => {
    it('is a payload format 2.0 event carrying the request as the visitor sent it', () => {
        const request = new Request('https://shop.example.com:8443/orders/caf%C3%A9%2Fbar?page=2&tag=a&tag=b', {
            method: 'DELETE',
            headers: { 'User-Agent': 'a-browser', 'X-Custom': 'kept', 'CF-Connecting-IP': '203.0.113.9' },
        });
        const event = workerEventOf(request, NO_BODY, 'ray-1');

        expect(isV2HttpEvent(event)).toBe(true);
        expect(event.requestContext.apiId).toBe(LAMBDER_WORKER_API_ID);
        expect(event.requestContext.http.method).toBe('DELETE');
        // Still percent-encoded: the server decodes a path once, itself.
        expect(event.rawPath).toBe('/orders/caf%C3%A9%2Fbar');
        expect(event.requestContext.http.path).toBe('/orders/caf%C3%A9%2Fbar');
        expect(event.rawQueryString).toBe('page=2&tag=a&tag=b');
        expect(event.headers).toMatchObject({ 'user-agent': 'a-browser', 'x-custom': 'kept', 'cf-connecting-ip': '203.0.113.9' });
        expect(event.headers.host).toBe('shop.example.com:8443');
        expect(event.requestContext.domainName).toBe('shop.example.com');
        expect(event.requestContext.http.sourceIp).toBe('203.0.113.9');
        expect(event.requestContext.http.userAgent).toBe('a-browser');
        expect(event.requestContext.requestId).toBe('ray-1');
        expect(event.body).toBeUndefined();
        expect(event.isBase64Encoded).toBe(false);
        expect(event.cookies).toBeUndefined();
    });

    it('hands the Cookie header over split into its pairs, and keeps the header', () => {
        const request = new Request('https://shop.example.com/', { headers: { cookie: 'session=abc; theme=dark ;  ; flag' } });
        const event = workerEventOf(request, NO_BODY, 'r');
        expect(event.cookies).toEqual(['session=abc', 'theme=dark', 'flag']);
        expect(event.headers.cookie).toBe('session=abc; theme=dark ;  ; flag');
    });

    it('names no visitor address when the request carries none', () => {
        const event = workerEventOf(new Request('https://shop.example.com/'), NO_BODY, 'r');
        expect(event.requestContext.http.sourceIp).toBe('');
    });

    it('hands a text body over as text, and its byte order mark with it', () => {
        const json = workerEventOf(
            new Request('https://shop.example.com/api', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' } }),
            bytesOf('{"name":"Zoë 山田"}'), 'r',
        );
        expect(json.body).toBe('{"name":"Zoë 山田"}');
        expect(json.isBase64Encoded).toBe(false);

        const marked = workerEventOf(
            new Request('https://shop.example.com/api', { method: 'POST', headers: { 'content-type': 'text/plain' } }),
            new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69]), 'r',
        );
        expect(marked.body).toBe('\uFEFFhi');

        for(const type of ['application/problem+json', 'image/svg+xml', 'application/xml', 'application/javascript', 'TEXT/HTML']){
            const event = workerEventOf(new Request('https://shop.example.com/', { method: 'POST', headers: { 'content-type': type } }), bytesOf('x'), 'r');
            expect(event.isBase64Encoded, type).toBe(false);
        }
    });

    it('hands every other body over as base64, a form and bytes that are not UTF-8 included', () => {
        const form = workerEventOf(
            new Request('https://shop.example.com/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' } }),
            bytesOf('name=Ada&city=New+York'), 'r',
        );
        expect(form.isBase64Encoded).toBe(true);
        expect(Buffer.from(form.body!, 'base64').toString('utf8')).toBe('name=Ada&city=New+York');

        const untyped = workerEventOf(new Request('https://shop.example.com/', { method: 'POST' }), bytesOf('plain'), 'r');
        expect(untyped.isBase64Encoded).toBe(true);

        // A body that says it is text and is not: handed over whole, never with a byte replaced.
        const bytes = new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]);
        const broken = workerEventOf(
            new Request('https://shop.example.com/', { method: 'POST', headers: { 'content-type': 'application/json' } }),
            bytes, 'r',
        );
        expect(broken.isBase64Encoded).toBe(true);
        expect(new Uint8Array(Buffer.from(broken.body!, 'base64'))).toEqual(bytes);
    });

    it('reads back as the request it was built from', () => {
        const request = new Request('https://shop.example.com/search/caf%C3%A9?q=tea+cup', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: 'session=abc', 'cf-connecting-ip': '2001:db8::7' },
        });
        const ctx = createContext(workerEventOf(request, bytesOf('size=large'), 'r'), workerLambdaContextOf('r'));
        expect(ctx.method).toBe('POST');
        expect(ctx.path).toBe('/search/café');
        expect(ctx.get.q).toBe('tea cup');
        expect(ctx.post.size).toBe('large');
        expect(ctx.cookie.session).toBe('abc');
        expect(ctx.host).toBe('shop.example.com');
        expect(ctx.ip).toBe('2001:db8::7');
        expect(ctx.eventFormat).toBe('v2');
    });

    it('carries the visitor\'s own Accept-Encoding where the runtime kept it', () => {
        const request = new Request('https://shop.example.com/', { headers: { 'accept-encoding': 'gzip, br' } });
        expect(workerEventOf(request, NO_BODY, 'r').headers['accept-encoding']).toBe('gzip, br');

        // Cloudflare rewrites the header and keeps what the visitor sent on request.cf.
        Object.defineProperty(request, 'cf', { value: { clientAcceptEncoding: 'gzip' } });
        expect(workerEventOf(request, NO_BODY, 'r').headers['accept-encoding']).toBe('gzip');

        const none = new Request('https://shop.example.com/', { headers: { 'accept-encoding': 'gzip, br' } });
        Object.defineProperty(none, 'cf', { value: { clientAcceptEncoding: '' } });
        expect(workerEventOf(none, NO_BODY, 'r').headers['accept-encoding']).toBe('');

        const odd = new Request('https://shop.example.com/', { headers: { 'accept-encoding': 'br' } });
        Object.defineProperty(odd, 'cf', { value: { clientAcceptEncoding: 7 } });
        expect(workerEventOf(odd, NO_BODY, 'r').headers['accept-encoding']).toBe('br');
    });
});

describe('A Worker request\'s id', () => {
    it('is its Ray ID', () => {
        const request = new Request('https://shop.example.com/', { headers: { 'cf-ray': '230b030023ae2822-SJC' } });
        expect(workerRequestIdOf(request)).toBe('230b030023ae2822-SJC');
    });

    it('is a random one where the request carries none, or one no log should carry', () => {
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
        expect(workerRequestIdOf(new Request('https://shop.example.com/'))).toMatch(uuid);
        for(const value of ['two words', 'a"quote', 'x'.repeat(129)]){
            expect(workerRequestIdOf(new Request('https://shop.example.com/', { headers: { 'cf-ray': value } })), value).toMatch(uuid);
        }
    });

    it('is the invocation\'s request id', () => {
        const context = workerLambdaContextOf('230b030023ae2822-SJC');
        expect(context.awsRequestId).toBe('230b030023ae2822-SJC');
        expect(context.getRemainingTimeInMillis()).toBeGreaterThan(0);
    });
});

describe('Reading a Worker request\'s body', () => {
    const post = (body: BodyInit, headers: Record<string, string> = {}) =>
        new Request('https://shop.example.com/upload', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);

    it('reads a request with no body as no bytes', async () => {
        expect(await readWorkerRequestBody(new Request('https://shop.example.com/'), 10)).toEqual(NO_BODY);
    });

    it('reads a body whole, up to the limit exactly', async () => {
        const body = await readWorkerRequestBody(post(chunked(bytesOf('hello '), bytesOf('world'))), 11);
        expect(new TextDecoder().decode(body!)).toBe('hello world');
    });

    it('refuses a body that declares more than the limit without reading it', async () => {
        const request = post('x'.repeat(50), { 'content-length': '50' });
        expect(await readWorkerRequestBody(request, 49)).toBeNull();
        expect(request.bodyUsed).toBe(false);
    });

    it('stops reading a body that declares no length once it passes the limit', async () => {
        let pulled = 0;
        const endless = new ReadableStream<Uint8Array>({
            pull(controller){
                pulled += 1;
                controller.enqueue(new Uint8Array(1024));
            },
        });
        expect(await readWorkerRequestBody(post(endless), 4096)).toBeNull();
        // The limit's worth and the chunk that crossed it, with whatever the stream had queued ahead.
        expect(pulled).toBeLessThan(16);
    });

    it('does not take a declared length under the limit as the truth', async () => {
        const request = post(chunked(new Uint8Array(8), new Uint8Array(8)), { 'content-length': '4' });
        expect(await readWorkerRequestBody(request, 10)).toBeNull();
    });

    it('defaults to what a Lambda invocation takes', () => {
        expect(DEFAULT_WORKER_MAX_REQUEST_BYTES).toBe(6 * 1024 * 1024);
    });
});
