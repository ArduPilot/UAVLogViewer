import { darken } from "@/shared/lib/cssColor.js";

// What the plots show of the flight behind their lines: a band and a label for each flight mode, and
// labels for the events and the parameter changes, which the buttons above the plot turn on.
// Times are the log's; axis converts them (see plotTimeAxis.js).

// The arrows of the labels have different lengths (pixels), so that labels close in time don't
// cover each other
const ARROW_LENGTHS = 14;
const LONGEST_ARROW = 300;
const ARROW_STEP = 23;

// parameters that the autopilot changes by itself all the time
const NOISY_PARAMS = new Set(["STAT_FLTTIME", "STAT_RUNTIME"]);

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

function modeLabels(modes, colors, axis) {
    const colorOf = modeColors(modes, colors);
    return modes.map(([time, name]) => ({
        xref: "x",
        yref: "paper",
        x: axis.toAxis(time),
        xanchor: "left",
        y: 0,
        textangle: 90,
        text: `<b>${name}</b>`,
        showarrow: false,
        font: { color: darken(colorOf.get(name), 0.2) },
        opacity: 1,
    }));
}

function arrowLabels(labels, axis) {
    return labels.map(([time, text], i) => ({
        xref: "x",
        yref: "paper",
        x: axis.toAxis(time),
        y: 0,
        yanchor: "bottom",
        text,
        showarrow: true,
        arrowwidth: 1,
        arrowcolor: "#999999",
        ax: 0,
        ay: ARROW_STEP * (i % ARROW_LENGTHS) - LONGEST_ARROW,
    }));
}

// The changes made to the parameters ([time, name, value]) during the log. It starts with the value of
// each one: the changes begin at the first name that is repeated.
export function paramChanges(logged) {
    const seen = new Set();
    const first = logged.findIndex(([, name]) => {
        const repeated = seen.has(name);
        seen.add(name);
        return repeated;
    });
    if (first === -1) {
        return [];
    }
    const start = logged[first][0];
    let last = [];
    return logged.filter((change) => {
        const [time, name, value] = change;
        if (time < start || NOISY_PARAMS.has(name)) {
            return false;
        }
        // some logs have each change several times
        const again = name === last[1] && value === last[2];
        last = change;
        return !again;
    });
}

// The part of a Plotly layout with the marks. flight: modes and events ([time, name]), colors (of the
// modes) and params (as logged, or undefined)
export function flightMarks({ modes, colors, events, params }, axis, end) {
    const ofModes = modeLabels(modes, colors, axis);
    const ofEvents = arrowLabels(
        events.map(([time, name]) => [time, name.toLowerCase()]),
        axis,
    );
    const ofParams = arrowLabels(
        paramChanges(params ?? []).map(([time, name, value]) => [
            time,
            `${name}->${value.toFixed(4)}`,
        ]),
        axis,
    );
    const button = (label, annotations) => ({
        label,
        method: "relayout",
        args: ["annotations", annotations],
    });
    return {
        shapes: modeBands(modes, colors, axis, end),
        annotations: ofModes,
        updatemenus: [
            {
                type: "buttons",
                active: 0,
                showactive: true,
                direction: "left",
                pad: { r: 10, t: 10 },
                x: 0.1,
                xanchor: "left",
                y: 1.2,
                yanchor: "top",
                buttons: [
                    button("Nothing", ofModes),
                    button("Events", [...ofEvents, ...ofModes]),
                    button("Events + Params", [
                        ...ofEvents,
                        ...ofModes,
                        ...ofParams,
                    ]),
                ],
            },
        ],
    };
}
