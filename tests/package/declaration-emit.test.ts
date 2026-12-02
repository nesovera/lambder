/**
 * Declaration files of an app built on the package, as a consumer emits them.
 *
 * An app that emits declarations (`declaration: true`, or `composite` for a
 * build split into project references) has to name, in each of its own .d.ts
 * files, every type its exports were inferred as. A type the package's entry
 * does not export can be named only through a path the exports map refuses,
 * and the compiler stops with TS2883 ("cannot be named without a reference
 * to ... from lambder"). So every type a builder's signature names has to be
 * reachable from an entry, and this holds that, by compiling the sample app
 * (tests/fixtures/declaration-app) in a project that has the package
 * installed (see installedPackage).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { rmSync } from 'node:fs';
import { COMPILER_TIMEOUT_MS, diagnosticsOf, installedProjectOf } from './installedPackage.js';

let project: string;

beforeAll(() => { project = installedProjectOf('declaration-app'); });

afterAll(() => {
    if(project) rmSync(project, { recursive: true, force: true });
});

describe('declaration files of an app on lambder', () => {
    it('emit without an error: every type the builders name is exported by an entry', () => {
        expect(diagnosticsOf(project, {
            declaration: true,
            emitDeclarationOnly: true,
            lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
            types: ['node'],
        })).toEqual([]);
    }, COMPILER_TIMEOUT_MS);
});
