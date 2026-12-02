/**
 * The optional peer packages an app may not have installed.
 *
 * A bundler resolves every import it reads, in code the app never reaches as
 * well. esbuild, and wrangler with it, lets an import it cannot resolve
 * through to the runtime when the failure is handled in the same expression
 * (`import("x").catch(...)`), and refuses the whole build otherwise. So that
 * is how the built package loads each of them, and an app without the AWS SDK
 * can be bundled. It reads `dist`, so `npm run build` has to have run.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ROOT } from './installedPackage.js';

describe('a package an app may not have installed', () => {
    it('is loaded by an import that handles its own failure', () => {
        const dist = join(PACKAGE_ROOT, 'dist');
        const loads = readdirSync(dist, { recursive: true, encoding: 'utf8' })
            .filter((name) => name.endsWith('.js'))
            .flatMap((name) => [...readFileSync(join(dist, name), 'utf8').matchAll(/(?<!\/\/.*|\* .*)import\("(@aws-sdk\/[^"]+)"\)(\.catch\()?/g)]
                .map((load) => ({ name, package: load[1]!, handled: load[2] !== undefined })));
        expect(new Set(loads.map((load) => load.package))).toEqual(new Set([
            '@aws-sdk/client-dynamodb', '@aws-sdk/client-lambda', '@aws-sdk/client-s3',
            '@aws-sdk/s3-presigned-post', '@aws-sdk/s3-request-presigner',
        ]));
        expect(loads.filter((load) => !load.handled)).toEqual([]);
    });
});
