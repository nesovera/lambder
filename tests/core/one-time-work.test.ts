/**
 * Work an instance does once (LambderOneTimeWork): shared by the invocations
 * that need it at the same time, forgotten when it fails, and on a Worker,
 * where a request's work ends with the request, run by each request for
 * itself until one run has finished.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { LambderOneTimeWork } from '../../src/core/LambderOneTimeWork.js';

/** Work that counts its runs and is settled by hand. */
const heldWork = () => {
    const runs: { resolve: () => void; reject: (error: Error) => void }[] = [];
    const work = new LambderOneTimeWork(() => new Promise((resolve, reject) => { runs.push({ resolve, reject }); }));
    return { runs, work };
};

const onWorker = (): void => { vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' }); };

afterEach(() => { vi.unstubAllGlobals(); });

describe('Work run once', () => {
    it('is one run for everyone who needs it, and never runs again', async () => {
        const { runs, work } = heldWork();
        const both = Promise.all([work.finish(), work.finish()]);
        expect(runs.length).toBe(1);
        runs[0]!.resolve();
        await both;
        await work.finish();
        expect(runs.length).toBe(1);
    });

    it('forgets a failed run: whoever waited gets the error, and the next runs it again', async () => {
        const { runs, work } = heldWork();
        const both = Promise.allSettled([work.finish(), work.finish()]);
        runs[0]!.reject(new Error('not there yet'));
        expect((await both).map((each) => each.status)).toEqual(['rejected', 'rejected']);

        const next = work.finish();
        expect(runs.length).toBe(2);
        runs[1]!.resolve();
        await next;
    });
});

describe('Work run once, on a Worker', () => {
    it('is each request\'s own run until one finishes, so a run that never settles holds nobody else', async () => {
        onWorker();
        const { runs, work } = heldWork();
        void work.finish();
        const second = work.finish();
        expect(runs.length).toBe(2);
        runs[1]!.resolve();
        await second;
        await work.finish();
        expect(runs.length).toBe(2);
    });

    it('fails nothing with a run that fails after another finished, and fails the request whose run fails before', async () => {
        onWorker();
        const { runs, work } = heldWork();
        const late = work.finish();
        const early = work.finish();
        const finished = work.finish();
        runs[1]!.reject(new Error('not there yet'));
        await expect(early).rejects.toThrow('not there yet');
        runs[2]!.resolve();
        await finished;
        runs[0]!.reject(new Error('already registered'));
        await expect(late).resolves.toBeUndefined();
    });
});
