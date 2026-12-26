import { Overview } from "@/features/plot/lib/overview.js";

// jsdom has no layout nor canvas: an overview of 1000 pixels for 100 seconds
function overview() {
    const element = document.createElement("div");
    element.getBoundingClientRect = () => ({ left: 100, width: 1000 });
    element.setPointerCapture = vi.fn();
    const onRange = vi.fn();
    const shown = new Overview(element, onRange);
    shown.draw([
        { x: [0, 60000], y: [1, 2], line: { color: "red" } },
        { x: [20000, 100000], y: [1, null], line: { color: "blue" } },
        // hidden in the legend
        {
            x: [0, 900000],
            y: [1, 2],
            line: { color: "green" },
            visible: "legendonly",
        },
    ]);
    // from a pixel of the overview to others, on one of its parts
    const drag = (part, from, ...to) => {
        const target = part ? shown.parts[part] : shown.canvas;
        const at = (type, pixel) =>
            target.dispatchEvent(
                new MouseEvent(type, { clientX: 100 + pixel, bubbles: true }),
            );
        at("pointerdown", from);
        to.forEach((pixel) => at("pointermove", pixel));
        at("pointerup", to.at(-1));
        // released
        at("pointermove", 500);
        return onRange.mock.lastCall?.[0];
    };
    return { shown, drag, onRange };
}

beforeEach(() => {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        },
    );
    vi.stubGlobal("requestAnimationFrame", (callback) => callback());
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const context = { scale() {}, beginPath() {}, moveTo() {}, stroke() {} };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
        ...context,
        lineTo() {},
    });
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

test("shows the range on screen as a part of the visible lines' times", () => {
    const { shown } = overview();
    shown.show([25000, 75000]);
    const { before, after, window } = shown.parts;
    expect(before.style.width).toBe("25%");
    expect(after.style.width).toBe("25%");
    expect([window.style.left, window.style.width]).toEqual(["25%", "50%"]);
    // the plot can be zoomed out beyond its data
    shown.show([-50000, 150000]);
    expect(window.style.width).toBe("100%");
});

test("each handle moves one end, not past the other nor the edge", () => {
    const { shown, drag } = overview();
    shown.show([20000, 60000]);
    expect(drag("from", 200, 300)).toEqual([30000, 60000]);
    expect(drag("from", 300, 900)).toEqual([59200, 60000]);
    shown.show([20000, 60000]);
    expect(drag("to", 600, 990, 1500)).toEqual([20000, 100000]);
});

test("the part between the handles moves whole", () => {
    const { shown, drag } = overview();
    shown.show([20000, 60000]);
    expect(drag("window", 400, 450)).toEqual([25000, 65000]);
    expect(drag("window", 450, 1300)).toEqual([60000, 100000]);
});

test("the rest chooses a new range, in either direction; a click does not", () => {
    const { shown, drag, onRange } = overview();
    shown.show([0, 10000]);
    drag(null, 500, 502);
    expect(onRange).not.toHaveBeenCalled();
    expect(drag("after", 500, 300)).toEqual([30000, 50000]);
});
