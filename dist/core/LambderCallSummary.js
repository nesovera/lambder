import { isWorkersRuntime } from "./LambderWorkersRuntime.js";
/**
 * One JSON line where the runtime's logs keep it as the line it is. On Lambda
 * that is stdout, written directly rather than through console.log, which
 * there prefixes a timestamp and a level that would stop the line reading as
 * JSON. On a Worker it is the other way round: the runtime has a
 * process.stdout and prefixes what is written to it (`stdout: `), and hands
 * on a console.log line untouched, which its logs then read the fields of.
 */
export const writeCallSummaryLine = (summary) => {
    const line = `${JSON.stringify(summary)}\n`;
    if (!isWorkersRuntime() && typeof process !== "undefined" && typeof process.stdout?.write === "function")
        process.stdout.write(line);
    else
        console.log(line.trimEnd());
};
/** Milliseconds as the line records them: to a tenth, which is finer than a call can be told apart by and keeps the line short. */
export const roundedMilliseconds = (milliseconds) => Math.round(milliseconds * 10) / 10;
