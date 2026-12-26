import Plotly from "plotly.js/lib/core";
import { LogPlot, nameWithStats } from "@/features/plot/lib/logPlot.js";

vi.mock("plotly.js/lib/core", () => ({
    default: {
        Icons: {},
        newPlot: vi.fn(),
        relayout: vi.fn(),
        restyle: vi.fn(),
        purge: vi.fn(),
    },
}));

const INFINITE = [-Infinity, Infinity];

describe("the statistics in the legend", () => {
    const trace = { name: "ALT", x: [1, 2, 3, 4], y: [600, null, 620, 640] };

    test("leave out the gaps", () => {
        expect(nameWithStats(trace, INFINITE)).toBe(
            "ALT | Min: 600.00     Max: 640.00     Mean: 620.00",
        );
    });

    test("are those of the samples on screen, and replace the previous ones", () => {
        const name = nameWithStats(trace, INFINITE);
        expect(nameWithStats({ ...trace, name }, [3, 4])).toBe(
            "ALT | Min: 620.00     Max: 640.00     Mean: 630.00",
        );
        expect(nameWithStats({ ...trace, name }, [10, 20])).toBe("ALT");
    });

    test("work with more samples than a function takes arguments", () => {
        const y = new Array(300000).fill(1);
        const long = { name: "LONG", x: y.map((_, i) => i), y };
        expect(nameWithStats(long, INFINITE)).toContain("Max: 1.00");
    });
});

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
        expect(element.data[0].name).toContain("Max: 1.00");
        // the app gives it back to every plot
        plot.zoomTo([0, 50000]);
        vi.runAllTimers();
        expect(Plotly.relayout).toHaveBeenCalledTimes(1);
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
