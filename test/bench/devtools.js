import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const START_TIMEOUT_MS = 20000;

// the browser writes there the port it chose, and the path of its socket
async function browserAddress(profile) {
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
        const text = await readFile(
            join(profile, "DevToolsActivePort"),
            "utf8",
        ).catch(() => "");
        const [port, path] = text.trim().split("\n");
        if (path) {
            return `ws://127.0.0.1:${port}${path}`;
        }
        await sleep(100);
    }
    throw new Error("the browser did not start");
}

// Drives a page of the browser with that profile, through the Chrome DevTools Protocol
export async function connect(profile) {
    const socket = new WebSocket(await browserAddress(profile));
    await new Promise((resolve, reject) => {
        socket.addEventListener("open", resolve, { once: true });
        socket.addEventListener("error", reject, { once: true });
    });
    const waiting = new Map();
    let lastId = 0;
    const call = (method, params = {}, sessionId = undefined) =>
        new Promise((resolve, reject) => {
            lastId += 1;
            waiting.set(lastId, { resolve, reject });
            socket.send(
                JSON.stringify({ id: lastId, method, params, sessionId }),
            );
        });
    socket.addEventListener("message", ({ data }) => {
        const { id, result, error } = JSON.parse(data);
        const { resolve, reject } = waiting.get(id) ?? {};
        waiting.delete(id);
        if (error) {
            reject?.(new Error(error.message));
        } else {
            resolve?.(result);
        }
    });
    socket.addEventListener("close", () => {
        for (const { reject } of waiting.values()) {
            reject(new Error("the browser closed"));
        }
    });

    const { targetId } = await call("Target.createTarget", {
        url: "about:blank",
    });
    const { sessionId } = await call("Target.attachToTarget", {
        targetId,
        flatten: true,
    });
    const send = (method, params) => call(method, params, sessionId);
    await send("Performance.enable");
    return {
        send,
        // runs a function in the page, with these arguments, and gives its result
        async run(code, ...args) {
            const { result, exceptionDetails } = await send(
                "Runtime.evaluate",
                {
                    expression: `(${code})(...${JSON.stringify(args)})`,
                    awaitPromise: true,
                    returnByValue: true,
                },
            );
            if (exceptionDetails) {
                throw new Error(
                    exceptionDetails.exception?.description ??
                        exceptionDetails.text,
                );
            }
            return result.value;
        },
        async metric(name) {
            const { metrics } = await send("Performance.getMetrics");
            return metrics.find((metric) => metric.name === name).value;
        },
        closeBrowser: () => call("Browser.close").catch(() => {}),
    };
}
