import { createEventHub } from "@/shared/lib/eventHub.js";

test("listeners run at once, in order, with all the arguments", () => {
    const hub = createEventHub();
    const calls = [];
    hub.$on("a", (...args) => calls.push(["first", ...args]));
    hub.$on("a", (...args) => calls.push(["second", ...args]));
    hub.$emit("a", 1, 2).$emit("nobody listens");
    expect(calls).toEqual([
        ["first", 1, 2],
        ["second", 1, 2],
    ]);
});

test("a listener that throws or rejects is logged, and the others run", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const hub = createEventHub();
    const last = vi.fn();
    hub.$on("a", () => {
        throw new Error("thrown");
    });
    hub.$on("a", () => Promise.reject(new Error("rejected")));
    hub.$on("a", last);
    hub.$emit("a");
    expect(last).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(2));
    expect(log.mock.calls.map(([, error]) => error.message)).toEqual([
        "thrown",
        "rejected",
    ]);
    log.mockRestore();
});

test("$off removes only that handler, also during an event, and needs it", () => {
    const hub = createEventHub();
    const once = vi.fn(() => hub.$off("a", once));
    const other = vi.fn();
    hub.$on("a", once).$on("a", other);
    hub.$emit("a").$emit("a");
    expect(once).toHaveBeenCalledOnce();
    expect(other).toHaveBeenCalledTimes(2);
    expect(hub.listenerCount("a")).toBe(1);
    expect(() => hub.$off("a")).toThrow(TypeError);
});
