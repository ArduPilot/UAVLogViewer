import { flightMarks, paramChanges } from "@/features/plot/lib/flightMarks.js";
import { timeAxis } from "@/features/plot/lib/plotTimeAxis.js";

const axis = timeAxis();
const FLIGHT = {
    modes: [
        [0, "STABILIZE"],
        [1000, "AUTO"],
        [5000, "STABILIZE"],
    ],
    colors: ["rgb(255, 0, 0)", "rgb(0, 255, 0)"],
    events: [[2000, "Armed"]],
    params: undefined,
};
const marks = (flight, end = 9000) =>
    flightMarks({ ...FLIGHT, ...flight }, axis, end);
const texts = (annotations) => annotations.map(({ text }) => text);

test("a band for each mode, up to the end of the data, with the mode's color", () => {
    const bands = marks().shapes.map(({ x0, x1, fillcolor }) => [
        axis.fromAxis(x0),
        axis.fromAxis(x1),
        fillcolor,
    ]);
    expect(bands).toEqual([
        [0, 1000, "rgb(255, 0, 0)"],
        [1000, 5000, "rgb(0, 255, 0)"],
        [5000, 9000, "rgb(255, 0, 0)"],
    ]);
});

test("no bands on a plot without data, nor marks without a flight", () => {
    expect(marks({}, -Infinity).shapes).toEqual([]);
    const none = marks({ modes: [], events: [] });
    expect([none.shapes, none.annotations]).toEqual([[], []]);
});

test("the buttons add the events, then the parameters", () => {
    const params = [
        [0, "A", 1],
        [0, "B", 2],
        [3000, "A", 5],
    ];
    const { annotations, updatemenus } = marks({ params });
    const modes = ["<b>STABILIZE</b>", "<b>AUTO</b>", "<b>STABILIZE</b>"];
    expect(texts(annotations)).toEqual(modes);
    const shown = updatemenus[0].buttons.map(({ args }) => texts(args[1]));
    expect(shown).toEqual([
        modes,
        ["armed", ...modes],
        ["armed", ...modes, "A->5.0000"],
    ]);
});

test("the labels close in time have arrows of different lengths", () => {
    const events = Array.from({ length: 15 }, (_, i) => [i, "e"]);
    const labels = marks({ modes: [], events }).updatemenus[0].buttons[1];
    const lengths = labels.args[1].map(({ ay }) => ay);
    expect(lengths[0]).toBe(-300);
    expect(new Set(lengths.slice(0, 14)).size).toBe(14);
    expect(Math.max(...lengths)).toBeLessThan(0);
    expect(lengths[14]).toBe(-300);
});

test("the parameter changes leave out the first values, repeats and noise", () => {
    const logged = [
        [0, "A", 1],
        [1, "B", 2],
        [10, "A", 3],
        [11, "A", 3],
        [12, "STAT_RUNTIME", 60],
        [13, "B", 4],
    ];
    expect(paramChanges(logged)).toEqual([
        [10, "A", 3],
        [13, "B", 4],
    ]);
    // all of them are first values
    expect(paramChanges(logged.slice(0, 2))).toEqual([]);
});
