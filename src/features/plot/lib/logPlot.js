// only the scatter trace is used: the core build includes it
import Plotly from "plotly.js/lib/core";

import { downloadData } from "@/shared/lib/download.js";
import { plotCsv } from "./plotCsv";
import { relayoutRange, sameRange, timeAxis } from "./plotTimeAxis";

const SVG = "http://www.w3.org/2000/svg";
// a zoom of the timeline or of another plot changes many times in a row
const ZOOM_DELAY_MS = 500;

const CONFIG = {
    scrollZoom: true,
    editable: true,
    // the mode bands are background: titles and legend stay editable, the bands do not move
    edits: { shapePosition: false },
    responsive: true,
    // Plotly 4 shows an "upload to cloud" button by default
    showSendToCloud: false,
};

// The name of a trace with the statistics of its samples between two x values, as the legend shows it.
// Gaps (null samples) don't count.
export function nameWithStats({ name, x, y }, [from, to]) {
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    let count = 0;
    for (const [i, value] of y.entries()) {
        if (value !== null && x[i] >= from && x[i] <= to) {
            min = Math.min(min, value);
            max = Math.max(max, value);
            sum += value;
            count += 1;
        }
    }
    const [plain] = name.split(" | ");
    if (count === 0) {
        return plain;
    }
    const stats = [`Min: ${min.toFixed(2)}`, `Max: ${max.toFixed(2)}`];
    stats.push(`Mean: ${(sum / count).toFixed(2)}`);
    return `${plain} | ${stats.join("     ")}`;
}

// A plot over the log's time, in the main window or in one of its own: draws it, and keeps its zoom,
// its time cursor and the statistics in its legend. Times are the log's (ms).
export class LogPlot {
    // onZoom(range): a new range, chosen in this plot; onHover(time)
    constructor(element, { onZoom, onHover }) {
        this.element = element;
        this.onZoom = onZoom;
        this.onHover = onHover;
        this.axis = timeAxis();
        this.drawn = false;
        this.knownRange = null; // the last one given to this plot or told by it
        this.cursor = null;
        this.cursorTime = null;
    }

    // the times on screen
    get range() {
        return this.element.layout.xaxis.range.map(this.axis.fromAxis);
    }

    get hasData() {
        return this.drawn && this.element.data.some(({ x }) => x.length > 0);
    }

    // buttons: of this plot, after the common ones
    draw(traces, layout, buttons = []) {
        this.showStats(traces, layout.xaxis.range?.map(this.axis.fromAxis));
        Plotly.newPlot(this.element, traces, layout, {
            ...CONFIG,
            modeBarButtonsToAdd: [this.csvButton(), ...buttons],
        });
        this.drawn = true;
        // newPlot forgets the previous listeners
        this.element.on("plotly_relayout", (event) => this.onRelayout(event));
        this.element.on("plotly_afterplot", () => this.placeCursor());
        this.element.on("plotly_hover", ({ points }) =>
            this.onHover(this.axis.fromAxis(points[0].x)),
        );
        this.placeCursor();
    }

    // changes a part of the layout
    update(layout) {
        if (this.drawn) {
            Plotly.relayout(this.element, layout);
        }
    }

    zoomTo(range) {
        clearTimeout(this.zoomTimer);
        this.zoomTimer = setTimeout(() => {
            if (this.drawn && !sameRange(range, this.range)) {
                this.knownRange = range;
                this.update({ "xaxis.range": range.map(this.axis.toAxis) });
            }
        }, ZOOM_DELAY_MS);
    }

    onRelayout(event) {
        const range = relayoutRange(event, this.element, this.axis);
        if (!range) {
            return;
        }
        const shown = this.element.data.map(({ name }) => name);
        this.showStats(this.element.data, range);
        const names = this.element.data.map(({ name }) => name);
        if (names.some((name, i) => name !== shown[i])) {
            Plotly.restyle(this.element, { name: names });
        }
        if (!sameRange(range, this.knownRange)) {
            this.knownRange = range;
            this.onZoom(range);
        }
    }

    // range: null or undefined for the whole log
    showStats(traces, range) {
        const visible = range?.map(this.axis.toAxis) ?? [-Infinity, Infinity];
        for (const trace of traces) {
            trace.name = nameWithStats(trace, visible);
        }
    }

    // a vertical line on the background of the plot
    moveCursor(time) {
        this.cursorTime = time;
        this.placeCursor();
    }

    placeCursor() {
        const area = this.element.querySelector(".bglayer rect");
        if (!area || this.cursorTime === null) {
            return;
        }
        if (!this.cursor?.isConnected) {
            this.cursor = document.createElementNS(SVG, "line");
            this.cursor.setAttribute("stroke", "black");
            area.parentNode.append(this.cursor);
        }
        const [x, y, width, height] = ["x", "y", "width", "height"].map(
            (name) => Number(area.getAttribute(name)),
        );
        const [first, last] = this.range;
        const share = (this.cursorTime - first) / (last - first);
        this.cursor.setAttribute("x1", x + width * share);
        this.cursor.setAttribute("x2", x + width * share);
        this.cursor.setAttribute("y1", y);
        this.cursor.setAttribute("y2", y + height);
        this.cursor.style.display = share >= 0 && share <= 1 ? "" : "none";
    }

    csvButton() {
        return {
            name: "downloadCsv",
            title: "Download data as csv",
            icon: Plotly.Icons.disk,
            click: () =>
                downloadData(
                    plotCsv(this.element.data, this.axis, this.range),
                    "data.csv",
                    "text/csv;charset=utf-8;",
                ),
        };
    }

    resize() {
        if (this.drawn) {
            Plotly.Plots.resize(this.element);
        }
    }

    destroy() {
        clearTimeout(this.zoomTimer);
        if (this.drawn) {
            Plotly.purge(this.element);
        }
    }
}
