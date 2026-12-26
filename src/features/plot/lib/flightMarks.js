import { darken } from "@/shared/lib/cssColor.js";

// What the plots show of the flight behind their lines: a band with its name for each flight mode,
// and labels for the events and the parameter changes, which the buttons of the plot turn on.
// Times are the log's; axis converts them (see plotTimeAxis.js).

// Sizes in pixels. The labels go in rows from the top of the plot, each in a free place.
const ROWS = 5;
const ROW_HEIGHT = 19;
const LABEL_FONT = 11;
const CHARACTER = 6.6;
const MORE = "  +99 "; // the room for how many more a label has
const SAME_PLACE = 10;
const MODE_WIDTH = 16;
// Plotly draws a mark that changes by itself, but goes through all the points of the plot for one more,
// or for one with another reference: the lists grow by these, and those not in use can't be seen
const SPARE_MARKS = 16;
// the changes under the mouse
const MAX_LINES = 20;

const COLORS = { event: "#141924", param: "#0b5394" };

// Parameters that the autopilot or the ground station write by themselves in every flight
const AUTOMATIC_PARAMS = [
    /^STAT_/,
    /^(?:MIS|FENCE|RALLY)_TOTAL$/,
    // the pressure on the ground, over and over until it arms
    /GND_(?:ABS_)?PRESS$|GND_TEMP$/,
    // what the calibrations at boot measure, and the throttle that hovers
    /GYR\d?OFFS_[XYZ]$/,
    /^ARSPD\d?_OFFSET$/,
    /_THST_HOVER$/,
    // the telemetry rates that the ground station asks for: SR1_EXTRA1, and MAV1_EXTRA1 since 4.7
    /^(?:SR|MAV)\d_(?:RAW|EXT|EXTRA|RC|POSITION|PARAMS|ADSB)/,
];

// The color of each flight mode, by its name: colors has one for each different mode, in the order
// they appear
function modeColors(modes, colors) {
    const names = [...new Set(modes.map(([, name]) => name))];
    return new Map(names.map((name, i) => [name, colors[i]]));
}

// end: the last plotted time; no bands on a plot without data
function modeBands(modes, colors, axis, end) {
    if (!Number.isFinite(end)) {
        return [];
    }
    const colorOf = modeColors(modes, colors);
    return modes.map(([time, name], i) => ({
        type: "rect",
        // the times of the plot, by the whole height of it
        xref: "x",
        yref: "paper",
        x0: axis.toAxis(time),
        y0: 0,
        x1: axis.toAxis(modes[i + 1]?.[0] ?? end),
        y1: 1,
        fillcolor: colorOf.get(name),
        opacity: 0.15,
        line: { width: 0 },
    }));
}

// the left edge of the data
const EDGE = { xref: "x domain", x: 0 };

const hiddenLabel = (place) => ({
    ...place,
    yref: "paper",
    xanchor: "right",
    y: 0,
    text: " ",
    showarrow: false,
    opacity: 0,
});

// adds hidden marks up to the next multiple of SPARE_MARKS
function withSpares(list, hidden) {
    const count = Math.ceil(list.length / SPARE_MARKS) * SPARE_MARKS;
    return [...list, ...new Array(count - list.length).fill(hidden)];
}

// The names of the modes on screen, at the start of the visible part of their band. A band too narrow
// for its name shows it when it is zoomed.
function modeLabels(modes, colors, axis, { from, to, width }) {
    const colorOf = modeColors(modes, colors);
    const perPixel = (to - from) / width;
    let free = from;
    const labels = [];
    for (const [i, [start, name]] of modes.entries()) {
        const time = Math.max(start, free);
        const end = Math.min(modes[i + 1]?.[0] ?? to, to);
        if (end - time < MODE_WIDTH * perPixel) {
            continue;
        }
        free = time + MODE_WIDTH * perPixel;
        // at the edge it stays there while the zoom moves
        const place =
            time === from ? EDGE : { xref: "x", x: axis.toAxis(time) };
        labels.push({
            ...place,
            yref: "paper",
            xanchor: "left",
            y: 0,
            yanchor: "bottom",
            textangle: 90,
            text: `<b>${name}</b>`,
            showarrow: false,
            font: { color: darken(colorOf.get(name), 0.45), size: 12 },
        });
    }
    return labels;
}

// 1.0000 as 1, and 0.3499999940395355 (a 32-bit number) as 0.35
function shortNumber(value) {
    return String(Number(value.toPrecision(6)));
}

// The changes made to the parameters ([time, name, value]) during the log, as [time, name, value,
// previous value]. A log starts with the value of each one, which is not a change, and some have
// each change several times.
export function paramChanges(logged) {
    const known = new Map();
    const changes = [];
    for (const [time, name, value] of logged) {
        const previous = known.get(name);
        known.set(name, value);
        if (
            previous !== undefined &&
            previous !== value &&
            !AUTOMATIC_PARAMS.some((pattern) => pattern.test(name))
        ) {
            changes.push([time, name, value, previous]);
        }
    }
    return changes;
}

// What there is to show, in the order of time. text: on the label; detail: under the mouse
export function eventMarks(events) {
    return events.map(([time, name]) => {
        const text = name.toLowerCase().replaceAll("_", " ");
        return { kind: "event", time, text, detail: text };
    });
}

export function paramMarks(logged) {
    return paramChanges(logged).map(([time, name, value, previous]) => ({
        kind: "param",
        time,
        text: `${name} → ${shortNumber(value)}`,
        detail: `${name}: ${shortNumber(previous)} → ${shortNumber(value)}`,
    }));
}

// The names of the first ones may repeat: a parameter changed twice counts once
function labelText({ marks }) {
    const more = new Set(marks.map(({ text }) => text)).size - 1;
    return more > 0 ? `${marks[0].text}  +${more}` : marks[0].text;
}

// Gives each mark on screen a place where it covers no other: {marks, row, left, flipped}, with left in
// pixels. A mark without room joins the previous label of its kind; zooming in separates them.
export function placeLabels(marks, { from, to, width }) {
    const rowEnds = new Array(ROWS).fill(-Infinity);
    const last = {};
    const labels = [];
    const visible = marks
        .filter(({ time }) => time >= from && time <= to)
        .toSorted((a, b) => a.time - b.time);
    for (const mark of visible) {
        const left = ((mark.time - from) / (to - from)) * width;
        const length = (mark.text.length + MORE.length) * CHARACTER;
        // at the end of the plot the label goes to the left of its time
        const flipped = left + length > width && left > length;
        const start = flipped ? left - length : left;
        const row = rowEnds.findIndex((end) => end <= start);
        const previous = last[mark.kind];
        if (previous && (row === -1 || left - previous.left < SAME_PLACE)) {
            previous.marks.push(mark);
            continue;
        }
        const label = { marks: [mark], row, left, flipped };
        if (row === -1) {
            // the first of its kind: a row of its own
            label.row = ROWS;
        } else {
            rowEnds[row] = start + length;
        }
        labels.push(label);
        last[mark.kind] = label;
    }
    return labels;
}

function hoverText(marks, axis) {
    const clock = (time) =>
        (axis.clockTime(time) ?? new Date(time).toISOString()).slice(11, 19);
    const lines = marks
        .slice(0, MAX_LINES)
        .map(({ time, detail }) => `${clock(time)}  ${detail}`);
    if (marks.length > MAX_LINES) {
        lines.push(`and ${marks.length - MAX_LINES} more`);
    }
    return lines.join("<br>");
}

function labelAnnotation(label, axis) {
    const { marks, row, flipped } = label;
    const color = COLORS[marks[0].kind];
    return {
        xref: "x",
        yref: "paper",
        x: axis.toAxis(marks[0].time),
        xanchor: flipped ? "right" : "left",
        y: 1,
        yanchor: "top",
        yshift: -row * ROW_HEIGHT - 2,
        text: labelText(label),
        font: { color, size: LABEL_FONT },
        bgcolor: "rgba(255, 255, 255, 0.85)",
        borderpad: 2,
        showarrow: false,
        hovertext: hoverText(marks, axis),
        hoverlabel: { bgcolor: "#ffffff", bordercolor: color },
        captureevents: true,
    };
}

function labelLine({ marks }, axis) {
    const x = axis.toAxis(marks[0].time);
    return {
        type: "line",
        xref: "x",
        yref: "paper",
        x0: x,
        x1: x,
        y0: 0,
        y1: 1,
        opacity: 0.45,
        line: { width: 1, dash: "dot", color: COLORS[marks[0].kind] },
    };
}

// The part of a Plotly layout with the marks.
// flight: modes ([time, name]) with their colors, and marks, those that are turned on.
// view: the times on screen (from, to), its width in pixels, and the last plotted time (end)
export function flightMarks({ modes, colors, marks }, axis, view) {
    const bands = modeBands(modes, colors, axis, view.end);
    if (!(view.to > view.from && view.width > 0)) {
        return { shapes: bands, annotations: [] };
    }
    const labels = placeLabels(marks, view);
    const names = modeLabels(modes, colors, axis, view);
    // the first one is always for the edge
    if (names[0]?.xref !== EDGE.xref) {
        names.unshift(hiddenLabel(EDGE));
    }
    const x = axis.toAxis(view.end);
    return {
        shapes: withSpares(
            [...bands, ...labels.map((label) => labelLine(label, axis))],
            {
                type: "line",
                xref: "x",
                yref: "paper",
                x0: x,
                x1: x,
                opacity: 0,
            },
        ),
        annotations: withSpares(
            [...names, ...labels.map((label) => labelAnnotation(label, axis))],
            hiddenLabel({ xref: "x", x }),
        ),
    };
}
