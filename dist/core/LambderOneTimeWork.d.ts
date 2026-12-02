/**
 * Work an instance does once, at the first invocation that needs it: the
 * `created` hooks, a lazy group's load. Once it has finished it never runs
 * again. Until then:
 *
 * - Invocations that need it at the same time share one run.
 * - A failed run is forgotten. The work usually reaches something that can be
 *   briefly unavailable (a first DynamoDB read, a secret fetch), and a kept
 *   rejection would answer every later invocation with that first failure. So
 *   the next invocation runs it again, and whoever is waiting for the failed
 *   run still gets its error.
 *
 * On a Worker no run is shared. The runtime answers many requests at once and
 * ends a request's work with the request, so a run whose request ended early
 * never settles, and whoever waits for it waits for good. There each request
 * waits for its own run only, until one has finished, so the work has to bear
 * running twice at once. A run that fails after another finished fails
 * nothing, since the work it was for is done.
 */
export declare class LambderOneTimeWork {
    #private;
    constructor(work: () => Promise<void>);
    /** Resolves once the work has finished, running it when it has not. */
    finish(): Promise<void>;
}
