/**
 * The package's Worker types, held to Cloudflare's.
 *
 * Lambder declares the few types getWorkerHandler needs itself, so that an
 * app on Lambda needs no types package. This compiles a Worker
 * (tests/fixtures/worker-types-app) against the built package in a project
 * whose runtime types are `@cloudflare/workers-types`, so a type Cloudflare
 * changes, or Lambder writes wrongly, fails here.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { COMPILER_TIMEOUT_MS, diagnosticsOf, installedProjectOf, PACKAGE_ROOT } from './installedPackage.js';

let project: string;

beforeAll(() => { project = installedProjectOf('worker-types-app'); });

afterAll(() => {
    if(project) rmSync(project, { recursive: true, force: true });
});

describe('the Worker types', () => {
    it('are the ones Cloudflare\'s runtime has, with Node\'s types beside them and without', () => {
        for(const types of [['@cloudflare/workers-types'], ['@cloudflare/workers-types', 'node']]){
            expect(diagnosticsOf(project, { noEmit: true, lib: ['lib.esnext.d.ts'], types }), types.join()).toEqual([]);
        }
    }, COMPILER_TIMEOUT_MS);

    // A development dependency: in an app without it, a published type that
    // named one of its types would read as `any`, with no error to say so.
    it('name nothing of Cloudflare\'s package in what is published', () => {
        const dist = join(PACKAGE_ROOT, 'dist');
        const naming = readdirSync(dist, { recursive: true, encoding: 'utf8' })
            .filter((name) => name.endsWith('.d.ts') || name.endsWith('.js'))
            .filter((name) => /(from|import\()\s*["']@cloudflare\//.test(readFileSync(join(dist, name), 'utf8')));
        expect(naming).toEqual([]);
    });
});
