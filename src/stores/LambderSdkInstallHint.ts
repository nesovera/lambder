/**
 * An optional peer package loaded on first use, failing with the install hint.
 *
 * The AWS SDK packages a store or bucket talks through are optional peer
 * dependencies, so an app that never uses one neither installs it nor pays
 * for loading it. A package that fails to load fails that first call with a
 * message naming the class that needed it and the command that installs it.
 * The failure is not remembered: the package may be installed later in the
 * same process (tests do), and the next caller names itself.
 *
 * What it returns is written as the import's own `.catch`, in the same
 * expression: `import("x").catch(installHint("x", ...))`. That is how esbuild,
 * and wrangler with it, tells a package that may be missing from one that has
 * to be there. Written any other way, an app without the package could not be
 * bundled at all, whether or not it uses the class that loads it.
 */
export const installHint = (packageName: string, user: string, reset: () => void) =>
    (cause: unknown): never => {
        reset();
        throw new Error(`${user} requires ${packageName}: npm install ${packageName}`, { cause });
    };
