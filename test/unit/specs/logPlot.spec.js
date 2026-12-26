import Plotly from "plotly.js/lib/core";
import { LogPlot } from "@/features/plot/lib/logPlot.js";

vi.mock("plotly.js/lib/core", () => ({
    default: {
        Icons: {},
        newPlot: vi.fn(),
        relayout: vi.fn(),
        react: vi.fn(),
        purge: vi.fn(),
    },
}));

// it has its own tests
vi.mock("@/features/plot/lib/overview.js", () => ({
    Overview: class {
        draw() {}
        show() {}
        destroy() {}
    },
}));

describe("the zoom", () => {
    // a drawn plot of 100 s, on an element that keeps Plotly's listeners
    function drawnPlot() {
        const heard = {};
        const element = document.createElement("div");
        element.on = (name, handler) => (heard[name] = handler);
        Plotly.newPlot.mockImplementation((_, data, layout) =>
            Object.assign(element, { data, layout }),
        );
        // as Plotly does: it changes the range and tells it
        Plotly.relayout.mockImplementation((_, change) => {
            element.layout.xaxis.range = change["xaxis.range"];
            heard.plotly_relayout(change);
        });
        Plotly.react.mockImplementation((_, data, layout) =>
            Object.assign(element, { data, layout }),
        );
        const onZoom = vi.fn();
        const plot = new LogPlot(element, { onZoom, onHover: vi.fn() });
        const range = [0, 100000].map(plot.axis.toAxis);
        const traces = [{ name: "A", x: [...range], y: [1, 3] }];
        plot.draw(traces, { xaxis: { range } });
        const zoomByHand = (zoomed) =>
            Plotly.relayout(element, {
                "xaxis.range": zoomed.map(plot.axis.toAxis),
            });
        return { plot, element, onZoom, zoomByHand };
    }

    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
    });
    afterEach(() => vi.useRealTimers());

    test("made in the plot is told once", () => {
        const { plot, element, onZoom, zoomByHand } = drawnPlot();
        zoomByHand([0, 50000]);
        expect(onZoom).toHaveBeenCalledExactlyOnceWith([0, 50000]);
        // the app gives it back to every plot
        plot.zoomTo([0, 50000]);
        vi.runAllTimers();
        expect(Plotly.relayout).toHaveBeenCalledTimes(1);
        expect(element.data[0].name).toMatch(/max:.* 1\.00/);
    });

    test("made elsewhere is drawn when it settles, and not told back", () => {
        const { plot, onZoom } = drawnPlot();
        plot.zoomTo([0, 20000]);
        plot.zoomTo([0, 30000]);
        vi.runAllTimers();
        expect(Plotly.relayout).toHaveBeenCalledTimes(1);
        expect(plot.range).toEqual([0, 30000]);
        expect(onZoom).not.toHaveBeenCalled();
    });

    test("does nothing after the plot is gone", () => {
        const { plot } = drawnPlot();
        plot.zoomTo([0, 20000]);
        plot.destroy();
        vi.runAllTimers();
        expect(Plotly.relayout).not.toHaveBeenCalled();
        expect(Plotly.purge).toHaveBeenCalled();
    });
});
