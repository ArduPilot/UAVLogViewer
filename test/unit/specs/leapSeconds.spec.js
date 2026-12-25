import { initLeapSeconds } from "@/shared/lib/datetools.js";

const LIST = "#@ 9999999999\n3692217600 37 # 1 Jan 2017\n";
const base = document.createElement("base");

describe("initLeapSeconds", () => {
    beforeEach(() => {
        document.head.append(base);
        base.href = "https://example.org/tools/viewer/";
    });
    afterEach(() => {
        base.remove();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test("asks for the list next to the page, also in a subfolder", async () => {
        const fetch = vi.fn(async () => new Response(LIST));
        vi.stubGlobal("fetch", fetch);
        await initLeapSeconds();
        expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
            "https://example.org/tools/viewer/leap-seconds.list",
        ]);
    });

    test("gives up when no server answers in time", async () => {
        const timeout = new AbortController();
        vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        // like the real fetch: pending until its signal aborts
        const fetch = vi.fn(
            (_url, { signal }) =>
                new Promise((_resolve, reject) => {
                    const abort = () => reject(signal.reason);
                    if (signal.aborted) abort();
                    signal.addEventListener("abort", abort);
                }),
        );
        vi.stubGlobal("fetch", fetch);
        const done = initLeapSeconds();
        timeout.abort();
        await done;
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining("built-in table"),
        );
    });
});
