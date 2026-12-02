/**
 * A project that has this package installed, and its sample sources compiled
 * as a consumer compiles them.
 *
 * The project is a temporary one whose node_modules holds a copy of the
 * package (its package.json and built dist), so the compiler meets it exactly
 * as an installed dependency: through the exports map, with the files inside
 * a node_modules folder. Every other dependency is linked to this
 * repository's own. It reads `dist`, so `npm run build` has to have run, as
 * for package-exports.test.ts.
 */

import { cpSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** A compile of a whole project takes seconds; this is for a slow machine. */
export const COMPILER_TIMEOUT_MS = 120_000;

/** Makes the project for the sample of this name under tests/fixtures and hands back its folder, which the caller removes. */
export const installedProjectOf = (fixture: string): string => {
    const project = mkdtempSync(join(tmpdir(), `lambder-${fixture}-`));
    const modules = join(project, 'node_modules');
    const installed = join(modules, 'lambder');
    mkdirSync(installed, { recursive: true });
    cpSync(join(PACKAGE_ROOT, 'package.json'), join(installed, 'package.json'));
    cpSync(join(PACKAGE_ROOT, 'dist'), join(installed, 'dist'), { recursive: true });
    for(const entry of readdirSync(join(PACKAGE_ROOT, 'node_modules'))){
        if(entry === '.bin' || entry === 'lambder') continue;
        symlinkSync(join(PACKAGE_ROOT, 'node_modules', entry), join(modules, entry));
    }
    writeFileSync(join(project, 'package.json'), JSON.stringify({ name: fixture, type: 'module', private: true }));
    cpSync(join(PACKAGE_ROOT, 'tests/fixtures', fixture), join(project, 'src'), { recursive: true });
    return project;
};

/** Every diagnostic of compiling the project's sources, declaration emit included when the options ask for it; what it emits is thrown away. */
export const diagnosticsOf = (project: string, compilerOptions: ts.CompilerOptions): string[] => {
    const sources = readdirSync(join(project, 'src')).filter((name) => name.endsWith('.ts')).map((name) => join(project, 'src', name));
    const options: ts.CompilerOptions = {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
        strict: true,
        outDir: join(project, 'out'),
        rootDir: join(project, 'src'),
        skipLibCheck: true,
        ...compilerOptions,
    };
    const host = ts.createCompilerHost(options);
    host.writeFile = () => {};
    host.getCurrentDirectory = () => project;
    const program = ts.createProgram(sources, options, host);
    // The declaration diagnostics are among the pre-emit ones and the emit's
    // alike, so each is listed once.
    const diagnostics = [...ts.getPreEmitDiagnostics(program), ...program.emit().diagnostics];
    return [...new Set(diagnostics.map((diagnostic) => {
        const where = diagnostic.file && diagnostic.start !== undefined
            ? `${diagnostic.file.fileName.slice(project.length + 1)}:${diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1} `
            : '';
        return `${where}TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`;
    }))];
};
