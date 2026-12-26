// only the scatter trace is used: the core build includes it
import Plotly from "plotly.js/lib/core";

import { downloadData } from "@/shared/lib/download.js";
import "./logPlot.css";
import { flightMarks } from "./flightMarks";
import { Overview } from "./overview";
import { plotCsv } from "./plotCsv";
import { dataEnd, relayoutRange, sameRange, timeAxis } from "./plotTimeAxis";
import { fullName, nameWithStats, withoutStats } from "./traceNames";
import { AxisRooms } from "./yAxes";

const SVG = "http://www.w3.org/2000/svg";
// a zoom of the timeline or of another plot changes many times in a row
const ZOOM_DELAY_MS = 500;
const REFRESH_DELAY_MS = 200;

const CONFIG = {
    scrollZoom: true,
    editable: true,
    // titles and legend are editable; the marks of the flight are not, the plot places them
    edits: {
        shapePosition: false,
        annotationPosition: false,
        annotationTail: false,
        annotationText: false,
    },
    responsive: true,
    // Plotly 4 shows an "upload to cloud" button by default
    showSendToCloud: false,
};

// A plot over the log's time, in the main window or in one of its own: draws it, and keeps its zoom,
// its time cursor, the marks of the flight and the statistics in its legend. Times are the log's (ms).
export class LogPlot {
    // overview: the element for the whole log, below the plot
    // onZoom(range): a new range, chosen in this plot; onHover(time)
    constructor(element, { overview, onZoom, onHover }) {
        this.element = element;
        this.onZoom = onZoom;
        this.onHover = onHover;
        this.axis = timeAxis();
        this.drawn = false;
        this.knownRange = null; // the last one given to this plot or told by it
        this.cursor = null;
        this.cursorTime = null;
        // modes, their colors, events and params (see eventMarks and paramMarks)
        this.flight = { modes: [], colors: [], events: [], params: [] };
        this.shownMarks = []; // of these: "events", "params"
        element.addEventListener("click", () => this.editName());
        this.overview = new Overview(overview, (range) =>
            Plotly.relayout(element, { "xaxis.range": range }),
        );
        this.view = null; // the one the marks were placed for
        this.rooms = new AxisRooms();
    }

    // in pixels, of the data and the y axes
    get width() {
        const { xaxis } = this.element._fullLayout ?? {};
        return xaxis?._length
            ? xaxis._length / (xaxis.domain[1] - xaxis.domain[0])
            : this.element.clientWidth;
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
        const range = layout.xaxis.range?.map(this.axis.fromAxis);
        this.showStats(traces, range);
        this.setPlaces(layout);
        Object.assign(
            layout,
            this.marks(this.viewOf(traces, range, layout.xaxis.domain)),
        );
        Plotly.newPlot(this.element, traces, layout, {
            ...CONFIG,
            modeBarButtonsToAdd: [this.csvButton(), ...buttons],
            toImageButtonOptions: {
                scale: 2,
                // of the log
                filename: layout.title?.text.replace(/\.\w+$/, ""),
            },
        });
        this.drawn = true;
        this.newLines = true;
        this.overview.draw(traces);
        // newPlot forgets the previous listeners
        this.element.on("plotly_relayout", (event) => this.onRelayout(event));
        // a new name in the legend
        this.element.on("plotly_restyle", ([change]) => {
            if (change.name !== undefined) {
                this.refresh();
            }
            // or a line shown or hidden there
            this.overview.draw(this.element.data);
        });
        this.element.on("plotly_afterplot", () => this.onDrawn());
        this.element.on("plotly_hover", ({ points }) =>
            this.onHover(this.axis.fromAxis(points[0].x)),
        );
        this.onDrawn();
    }

    // The times on screen and their width in pixels, about which before the first drawing.
    // range: null or undefined for the whole log
    viewOf(traces, range, domain = this.element.layout.xaxis.domain) {
        const { axis } = this;
        const end = axis.fromAxis(dataEnd(traces));
        const starts = traces
            .filter(({ x }) => x.length > 0)
            .map(({ x }) => x[0]);
        const [from, to] = range ?? [axis.fromAxis(Math.min(...starts)), end];
        const width = this.width * (domain[1] - domain[0]);
        return { from, to, width, end };
    }

    marks(view = this.viewOf(this.element.data, this.range)) {
        this.view = view;
        const { modes, colors } = this.flight;
        const marks = this.shownMarks.flatMap((kind) => this.flight[kind]);
        return flightMarks({ modes, colors, marks }, this.axis, view);
    }

    // flight and shown: as this.flight and this.shownMarks
    showMarks(flight, shown) {
        this.flight = flight;
        this.shownMarks = shown;
        if (this.drawn) {
            Plotly.relayout(this.element, this.marks());
        }
    }

    onDrawn() {
        this.placeCursor();
        this.nameWhole();
        this.overview.show(this.range.map(this.axis.toAxis));
        // before the browser shows it, but not inside Plotly's own drawing
        cancelAnimationFrame(this.axesFrame);
        this.axesFrame = requestAnimationFrame(() => this.placeAxes());
        // another size, or a range that Plotly chose: the marks have other places
        const { from, to, width } = this.viewOf(this.element.data, this.range);
        const slack = (to - from) * 0.02;
        if (
            Math.abs(from - this.view.from) > slack ||
            Math.abs(to - this.view.to) > slack ||
            Math.abs(width - this.view.width) > width * 0.02
        ) {
            this.refreshSoon();
        }
    }

    setPlaces(layout) {
        const { domain, positions } = this.rooms.places(layout, this.width);
        layout.xaxis.domain = domain;
        for (const [name, position] of positions) {
            layout[name].position = position;
        }
    }

    // When their numbers need more room, or the plot has another width. After a zoom, the room left over
    // waits for refresh().
    placeAxes() {
        const { layout } = this.element;
        this.rooms.measure(this.element, this.newLines);
        this.newLines = false;
        const { width } = this;
        const { domain, positions } = this.rooms.places(layout, width);
        const moved = (from, to) => Math.abs(from - to) * width > 1;
        if (
            domain.some((share, i) => moved(layout.xaxis.domain[i], share)) ||
            positions.some(([name, to]) => moved(layout[name].position, to))
        ) {
            Plotly.relayout(this.element, {
                "xaxis.domain": domain,
                ...Object.fromEntries(
                    positions.map(([name, to]) => [`${name}.position`, to]),
                ),
            });
        }
    }

    // the whole expressions under the mouse, on the legend, which cuts them
    nameWhole() {
        const items = this.element.querySelectorAll(".legend .traces");
        for (const [i, item] of items.entries()) {
            let title = item.querySelector(":scope > title");
            if (!title) {
                title = document.createElementNS(SVG, "title");
                item.append(title);
            }
            title.textContent = fullName(this.element.data[i]);
        }
    }

    zoomTo(range) {
        clearTimeout(this.zoomTimer);
        this.zoomTimer = setTimeout(() => {
            if (this.drawn && !sameRange(range, this.range)) {
                this.knownRange = range;
                Plotly.relayout(this.element, {
                    "xaxis.range": range.map(this.axis.toAxis),
                });
            }
        }, ZOOM_DELAY_MS);
    }

    onRelayout(event) {
        const range = relayoutRange(event, this.element, this.axis);
        if (!range) {
            return;
        }
        this.refreshSoon();
        if (!sameRange(range, this.knownRange)) {
            this.knownRange = range;
            this.onZoom(range);
        }
    }

    // once a zoom stops: with many points it takes as long as the zoom itself
    refreshSoon() {
        clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(() => this.refresh(), REFRESH_DELAY_MS);
    }

    // the statistics and the marks of the times on screen
    refresh() {
        const { data, layout } = this.element;
        this.showStats(data, this.range);
        this.rooms.measure(this.element, true);
        this.setPlaces(layout);
        // With the same data, react() only draws what is new. An axis over another one has a copy of
        // its domainpad, which react() would take for a change.
        const fullLayout = this.element._fullLayout ?? {};
        for (const [name, full] of Object.entries(fullLayout)) {
            if (name.startsWith("yaxis") && full.overlaying) {
                delete full.domainpad;
            }
        }
        Object.assign(layout, this.marks(this.viewOf(data, this.range)));
        Plotly.react(this.element, data, layout);
    }

    // Plotly lets the user write over a name of the legend, statistics and tags included: only the name
    editName() {
        const editor = this.element.querySelector(".plugin-editable");
        const name = withoutStats(editor?.textContent ?? "");
        if (editor && name !== editor.textContent) {
            editor.textContent = name;
            getSelection().selectAllChildren(editor);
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
        this.overview.destroy();
        clearTimeout(this.zoomTimer);
        clearTimeout(this.refreshTimer);
        cancelAnimationFrame(this.axesFrame);
        if (this.drawn) {
            Plotly.purge(this.element);
        }
    }
}
