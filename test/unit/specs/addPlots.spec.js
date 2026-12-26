import Plot from "@/features/plot/components/Plotly.vue";

vi.mock("plotly.js/lib/core", () => ({ default: {} }));

// the plot component with a log that has two GPS instances, one of them loaded
const component = (waitForMessages) => ({
    ...Plot.methods,
    messagesInLog: ["ATT", "GPS[0]", "GPS[1]"],
    state: {
        messages: { ATT: {}, "GPS[0]": {} },
        expressions: [],
        allColors: ["red", "blue"],
        allAxis: [0, 1],
        plotLoading: false,
    },
    waitForMessages: vi.fn(waitForMessages),
});
const names = ({ state }) => state.expressions.map(({ name }) => name);

test("a plot of an instance the log lacks is added at once, with the others", () => {
    const plot = component();
    plot.addPlots([["GPS[7].Spd"], ["ATT.Roll"]]);
    expect(names(plot)).toEqual(["GPS[7].Spd", "ATT.Roll"]);
    expect(plot.waitForMessages).not.toHaveBeenCalled();
    expect(plot.expressionCanBePlotted(plot.state.expressions[0])).toEqual([
        false,
        "GPS[7] is not in this log",
    ]);
});

test("a message that does not arrive does not drop its plots", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const plot = component(() => Promise.reject(new Error("no answer")));
    plot.addPlots([["GPS[1].Spd"], ["ATT.Roll"]]);
    expect(plot.waitForMessages).toHaveBeenCalledWith(["GPS[1]"]);
    await vi.waitFor(() => expect(names(plot)).toHaveLength(2));
    expect(warn).toHaveBeenCalledWith("no answer");
    warn.mockRestore();
});

test("plots that are already there do not leave the page loading", () => {
    const plot = component();
    plot.addPlots([["ATT.Roll"]]);
    plot.addPlots([["ATT.Roll"]]);
    expect(names(plot)).toEqual(["ATT.Roll"]);
    expect(plot.state.plotLoading).toBe(false);
});

test("plots added together have different colors and axes", () => {
    const plot = component();
    plot.addPlots([["ATT.Roll"], ["ATT.Pitch"]]);
    expect(plot.state.expressions).toEqual([
        { name: "ATT.Roll", color: "red", axis: 0 },
        { name: "ATT.Pitch", color: "blue", axis: 1 },
    ]);
});

test("an expression without messages has the times of the attitude, whatever the log", () => {
    const times = [0, 100];
    for (const message of ["ATT", "ATTITUDE", "OSD"]) {
        const state = { messages: { [message]: { time_boot_ms: times } } };
        expect(Plot.methods.expressionTimes.call({ state }, [])).toBe(times);
    }
});
