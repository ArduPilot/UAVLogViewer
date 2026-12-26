import {
    eventMarks,
    flightMarks,
    paramChanges,
    paramMarks,
    placeLabels,
} from "@/features/plot/lib/flightMarks.js";
import { timeAxis } from "@/features/plot/lib/plotTimeAxis.js";

const axis = timeAxis();
const FLIGHT = {
    modes: [
        [0, "STABILIZE"],
        [1000, "AUTO"],
        [5000, "STABILIZE"],
    ],
    colors: ["rgb(255, 0, 0)", "rgb(0, 255, 0)"],
    marks: [],
};
const VIEW = { from: 0, to: 9000, width: 900, end: 9000 };
const all = (flight, view) =>
    flightMarks({ ...FLIGHT, ...flight }, axis, { ...VIEW, ...view });
// without the hidden ones
const drawn = (flight, view) => {
    const { shapes, annotations } = all(flight, view);
    const seen = ({ opacity }) => opacity !== 0;
    return {
        shapes: shapes.filter(seen),
        annotations: annotations.filter(seen),
    };
};
const texts = (annotations) => annotations.map(({ text }) => text);

test("a band for each mode, up to the end of the data, with the mode's color", () => {
    const bands = drawn().shapes.map(({ x0, x1, fillcolor }) => [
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

test("nothing on a plot without data, nor marks without a flight", () => {
    const empty = drawn({}, { from: Infinity, to: -Infinity, end: -Infinity });
    expect(empty).toEqual({ shapes: [], annotations: [] });
    expect(drawn({ modes: [] })).toEqual({ shapes: [], annotations: [] });
});

test("the name of a mode is on the visible part of its band, if it fits", () => {
    const names = (view) =>
        drawn({}, view).annotations.map(({ text, xref, x }) => [
            text,
            xref === "x domain" ? "edge" : axis.fromAxis(x),
        ]);
    expect(names({ from: 2000 })).toEqual([
        ["<b>AUTO</b>", "edge"],
        ["<b>STABILIZE</b>", 5000],
    ]);
    // the first mode has 9 pixels here
    expect(names({ width: 81 })[0]).toEqual(["<b>AUTO</b>", 1000]);
});

test("a mark has a line at its time and its label; the end of the plot is not covered", () => {
    const marks = eventMarks([
        [2000, "Armed"],
        [8900, "LAND_COMPLETE"],
    ]);
    const { shapes, annotations } = drawn({ modes: [], marks });
    expect(shapes.map(({ x0 }) => axis.fromAxis(x0))).toEqual([2000, 8900]);
    expect(texts(annotations)).toEqual(["armed", "land complete"]);
    expect(annotations.map(({ xanchor }) => xanchor)).toEqual([
        "left",
        "right",
    ]);
    expect(annotations[0].hovertext).toBe("00:00:02  armed");
});

test("a zoom changes neither the number of marks nor their references", () => {
    const marks = eventMarks([
        [2000, "Armed"],
        [2001, "LAND_COMPLETE"],
    ]);
    const references = ({ shapes, annotations }) =>
        [...shapes, ...annotations].map(({ type, xref, yref }) => [
            type,
            xref,
            yref,
        ]);
    const whole = references(all({ marks }));
    expect(whole).toHaveLength(32);
    expect(references(all({ marks }, { from: 1500, to: 2500 }))).toEqual(whole);
    expect(references(all({ marks }, { from: 6000 }))).toEqual(whole);
});

describe("the places of the labels", () => {
    const events = (times) => eventMarks(times.map((time) => [time, "event"]));

    test("those close in time go in other rows, without covering each other", () => {
        const labels = placeLabels(events([0, 300, 600, 5000]), VIEW);
        expect(labels.map(({ row }) => row)).toEqual([0, 1, 2, 0]);
    });

    test("those without room join another, and a zoom separates them", () => {
        const marks = events(Array.from({ length: 200 }, (_, i) => i * 40));
        const labels = placeLabels(marks, VIEW);
        expect(labels.length).toBeLessThan(60);
        expect(labels.flatMap((label) => label.marks)).toHaveLength(200);
        const zoomed = placeLabels(marks, { ...VIEW, to: 200 });
        expect(zoomed.map((label) => label.marks.length)).toEqual(
            new Array(5).fill(1).concat(1).slice(0, zoomed.length),
        );
    });

    test("events and parameters do not mix", () => {
        const params = paramMarks([
            [0, "A", 1],
            [1000, "A", 0.3499999940395355],
        ]);
        const labels = placeLabels([...events([1000, 1001]), ...params], VIEW);
        expect(
            labels.map((label) => label.marks.map(({ text }) => text)),
        ).toEqual([["event", "event"], ["A → 0.35"]]);
    });
});

test("the parameter changes leave out the first values, repeats and automatic ones", () => {
    const logged = [
        [0, "A", 1],
        [1, "B", 2],
        [1, "STAT_RUNTIME", 30],
        [1, "SR1_EXTRA1", 4],
        [1, "BARO1_GND_PRESS", 101325],
        [1, "MAV1_EXTRA1", 4],
        [1, "MAV1_OPTIONS", 0],
        [10, "A", 3],
        [11, "B", 2],
        [11, "A", 3],
        [12, "STAT_RUNTIME", 60],
        [12, "SR1_EXTRA1", 10],
        [12, "BARO1_GND_PRESS", 101320],
        [12, "MAV1_EXTRA1", 10],
        [13, "MAV1_OPTIONS", 1],
        [14, "C", 5],
    ];
    expect(paramChanges(logged)).toEqual([
        [10, "A", 3, 1],
        [13, "MAV1_OPTIONS", 1, 0],
    ]);
});
