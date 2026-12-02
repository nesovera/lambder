/**
 * Whether the code runs in Cloudflare's Workers runtime, by the name the
 * runtime gives itself, for the few things the server does differently there
 * whoever called it (a Worker handler or an app's own code). Asked each time
 * rather than once at load, so nothing runs at import.
 */
export const isWorkersRuntime = (): boolean =>
    typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
