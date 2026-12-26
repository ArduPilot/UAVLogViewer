<template>
    <div class="log-plot">
        <PlotMarks v-model:shown="shownMarks" :flight="flight" />
        <div ref="plot" class="log-plot__area"></div>
        <div ref="overview" class="overview"></div>
    </div>
</template>

<script>
import {
    store,
    firstFreeAxis,
    firstFreeColor,
    keepRaw,
} from "@/shared/stores/index.js";
import { faWindowRestore } from "@fortawesome/free-solid-svg-icons";
import { markRaw, toRaw } from "vue";

import { muted } from "@/shared/lib/cssColor.js";
import { logStartTime } from "@/shared/lib/flightTime.js";
import {
    compileExpression,
    findMessages,
    hasField,
} from "@/features/plot/lib/expressionEvaluator.js";
import { eventMarks, paramMarks } from "@/features/plot/lib/flightMarks.js";
import { LogPlot } from "@/features/plot/lib/logPlot.js";
import { shortName } from "@/features/plot/lib/traceNames.js";
import PlotMarks from "./PlotMarks.vue";
import {
    dataEnd,
    sameRange,
    timeAxis,
} from "@/features/plot/lib/plotTimeAxis.js";

// The y axes, five at each side; the first six keep the one that saved plots know. LogPlot moves them
// apart by the width of their numbers. The first one in use has the grid (see fitAxes()).
const yAxis = (side) => ({
    side,
    anchor: "free",
    overlaying: "y",
    // Plotly 4 would sync the ticks of an overlaying axis to the first one's
    tickmode: "auto",
    showtickprefix: "last",
    showline: true,
    ticklen: 3,
});

const plotOptions = {
    // above the data, under a row for the title and the buttons (PlotMarks): its own empty title keeps
    // that room free, whatever number of lines the legend has
    legend: {
        orientation: "h",
        // from edge to edge: with both references Plotly makes room for it only at the top
        xref: "container",
        x: 0.01,
        yref: "container",
        y: 1,
        yanchor: "top",
        traceorder: "normal",
        font: { size: 12 },
        title: { text: "&nbsp;", side: "top", font: { size: 24 } },
    },
    showlegend: true,
    plot_bgcolor: "#f8f8f8",
    paper_bgcolor: "white",
    margin: { t: 8, l: 12, b: 8, r: 12 },
    yaxis: { ...yAxis("left"), anchor: "x", overlaying: undefined },
    yaxis2: yAxis("left"),
    yaxis3: yAxis("left"),
    yaxis4: yAxis("right"),
    yaxis5: yAxis("right"),
    yaxis6: yAxis("right"),
    yaxis7: yAxis("left"),
    yaxis8: yAxis("left"),
    yaxis9: yAxis("right"),
    yaxis10: yAxis("right"),
};
// An axis needs no title: its numbers have the color of its line, which the legend names. When several
// lines share it they are gray, and the top one has a dot of each line's color.
function axisColors(lines) {
    if (lines.length === 1) {
        return {
            tickfont: { size: 12, color: muted(lines[0].color) },
            tickprefix: "",
        };
    }
    const dots = lines.map(
        ({ color }) => `<span style="color:${color}">●</span>`,
    );
    return {
        tickfont: { size: 12, color: "#444444" },
        tickprefix: `${dots.join("")} `,
    };
}

const Y_AXES = Object.keys(plotOptions).filter((name) => name.startsWith("y"));

// Plotly's name of a y axis: yaxis, yaxis2, yaxis3...
function axisName(index) {
    return index > 0 ? `yaxis${Number(index) + 1}` : "yaxis";
}

// ?ranges=x0,x1,y0,y1,... sets the x axis range (log times, see draw()), then each y axis's
const RANGE_AXES = ["yaxis", "yaxis2", "yaxis3", "yaxis4"];
let urlTimeRange = null;
function applyUrlRanges(param) {
    const ranges = param.split(",").map((value) => Number.parseFloat(value));
    urlTimeRange = ranges.length >= 2 ? ranges.slice(0, 2) : null;
    // each axis when both of its values are there
    RANGE_AXES.forEach((axis, k) => {
        if (ranges.length >= 2 * k + 4) {
            plotOptions[axis].range = [ranges[2 * k + 2], ranges[2 * k + 3]];
        }
    });
}

// instanced messages (TYPE[n]) in an expression; these are loaded on demand
const INSTANCE_RE = /(?<!\.)\b[A-Z][A-Z0-9_]+\[\d+\]/g;

export default {
    components: { PlotMarks },
    data() {
        return {
            state: store,
            shownMarks: [],
        };
    },
    computed: {
        expressions() {
            return this.state.expressions;
        },
        messagesInLog() {
            return Object.keys(this.state.messageTypes);
        },
        // what the plot shows of the flight, see LogPlot
        flight() {
            return {
                modes: this.state.flightModeChanges,
                colors: this.state.cssColors,
                events: eventMarks(this.state.events),
                params: paramMarks(this.state.params?.changeArray ?? []),
            };
        },
        // where the time axis starts, see timeAxis()
        timeOrigin() {
            return {
                start: logStartTime(this.state.metadata),
                timeZone: this.state.metadata?.timeZone ?? null,
                label:
                    this.state.logType === "bin"
                        ? "Time since boot"
                        : "Time since log start",
            };
        },
    },
    watch: {
        // what was drawn while hidden has no measures: draw it again
        "state.plotOn"(shown) {
            if (shown && this.drawnHidden) {
                this.$nextTick(this.draw);
            } else if (shown) {
                this.$nextTick(this.resize);
            }
        },
        // they can arrive (or change) after the plot was drawn
        flight() {
            this.plot.showMarks(this.flight, this.shownMarks);
        },
        shownMarks(shown) {
            this.plot.showMarks(this.flight, shown);
        },
        // the log's start time and place come with its metadata, possibly after the plot was drawn
        timeOrigin(origin) {
            if (timeAxis(origin).key !== this.plot.axis.key) {
                this.draw();
            }
        },
        // zoomed here, in a window of its own or on the 3D view's timeline
        "state.timeRange"(range) {
            if (range) {
                this.plot.zoomTo(range);
                this.$eventHub.$emit("plotZoomed", range);
            }
        },
        expressions: {
            deep: true,
            handler() {
                // Typing in an expression changes it on every key: redraw once typing pauses.
                // Adding or removing a plot redraws at once.
                clearTimeout(this.plotTimer);
                const count = this.state.expressions.length;
                if (count !== this.plottedCount) {
                    this.plottedCount = count;
                    this.draw();
                    return;
                }
                this.plotTimer = setTimeout(() => this.draw(), 500);
            },
        },
    },
    created() {
        this.$eventHub.$on("cesium-time-changed", this.moveCursor);
        this.$eventHub.$on("hoveredTime", this.moveCursor);
        this.$eventHub.$on("force-resize-plotly", this.resize);
        this.$eventHub.$on("child-zoomed", this.setTimeRange);
        this.drawnHidden = false;
        this.keptRange = null; // log times, see draw()
    },
    mounted() {
        this.plot = markRaw(
            new LogPlot(this.$refs.plot, {
                overview: this.$refs.overview,
                onZoom: this.setTimeRange,
                onHover: (time) => this.$eventHub.$emit("hoveredTime", time),
            }),
        );
        // the windows opened by openWindow() ask for the plot
        globalThis.sendPlot = (show) =>
            show({
                traces: this.plot.element.data,
                layout: this.plot.element.layout,
                timeOrigin: this.timeOrigin,
                flight: this.flight,
                shownMarks: toRaw(this.shownMarks),
                eventHub: this.$eventHub,
            });
        // the layout outlives this component: forget the zoom of the plots it had
        for (const name of Y_AXES) {
            delete plotOptions[name].range;
            delete plotOptions[name].autorange;
        }
        this.$nextTick(() => {
            if (this.$route.query.ranges) {
                applyUrlRanges(this.$route.query.ranges);
            }
            if (this.$route.query.plots) {
                for (const field of this.$route.query.plots.split(",")) {
                    this.addPlots([[field]]);
                }
            }
        });
        this.$eventHub.$on("togglePlot", this.togglePlot);
        this.$eventHub.$on("addPlots", this.addPlots);
        this.$eventHub.$emit("plotReady");
    },
    beforeUnmount() {
        this.$eventHub.$off("cesium-time-changed", this.moveCursor);
        this.$eventHub.$off("hoveredTime", this.moveCursor);
        this.$eventHub.$off("force-resize-plotly", this.resize);
        this.$eventHub.$off("child-zoomed", this.setTimeRange);
        this.$eventHub.$off("togglePlot", this.togglePlot);
        this.$eventHub.$off("addPlots", this.addPlots);
        clearTimeout(this.plotTimer);
        delete globalThis.sendPlot;
        this.plot.destroy();
    },
    methods: {
        windowButton() {
            return {
                name: "Open in new window",
                icon: {
                    name: "iconFS",
                    // the icon's own box, so Plotly scales it to the button
                    width: faWindowRestore.icon[0],
                    height: faWindowRestore.icon[1],
                    path: faWindowRestore.icon[4],
                },
                click: this.openWindow,
            };
        },
        // the plot in a window of its own (PlotlyPopup.vue)
        openWindow() {
            const opened = window.open(
                `${location.pathname}#/plot`,
                "_blank",
                "toolbar=no,scrollbars=yes,resizable=yes,top=200,left=300,width=1000,height=560",
            );
            // null when the browser blocks it
            if (opened) {
                this.state.childPlots.push(opened);
            }
        },
        resize() {
            // Plotly can't measure a hidden plot
            if (this.state.plotOn) {
                this.plot.resize();
            }
        },
        waitForMessages(messages) {
            for (const message of messages) {
                this.$eventHub.$emit("loadType", message);
            }
            let interval;
            let counter = 0;
            return new Promise((resolve, reject) => {
                interval = setInterval(() => {
                    for (const message of messages) {
                        if (!this.loadedMessages().includes(message)) {
                            counter += 1;
                            if (counter > 30) {
                                // 30 * 300ms = 9 s timeout
                                console.log("not resolving");
                                clearInterval(interval);
                                reject(
                                    new Error(
                                        `Could not load messageType ${message}`,
                                    ),
                                );
                            }
                            return;
                        }
                    }
                    clearInterval(interval);
                    resolve();
                }, 300);
            });
        },
        setTimeRange(range) {
            if (!sameRange(range, this.state.timeRange)) {
                this.state.timeRange = range;
            }
        },
        isPlotted(fieldname) {
            for (const field of this.state.expressions) {
                if (field.name === fieldname) {
                    return true;
                }
            }
            return false;
        },
        createNewField(fieldname, axis, color) {
            if (color === undefined) {
                color = firstFreeColor(this.state);
            } else if (!Number.isNaN(Number(color))) {
                color = this.state.allColors[color];
            }
            if (axis === undefined) {
                axis = firstFreeAxis(this.state);
            }
            return {
                name: fieldname,
                color,
                axis,
            };
        },

        // instanced messages the plots need that the log has and are not loaded yet (ATT, GPS...
        // come with it)
        missingInstances(plots) {
            const requested = new Set();
            for (const plot of plots) {
                for (const message of plot[0].match(INSTANCE_RE) ?? []) {
                    if (
                        !(message in this.state.messages) &&
                        this.messagesInLog.includes(message)
                    ) {
                        requested.add(message);
                    }
                }
            }
            return [...requested];
        },

        addPlots(plots) {
            this.state.plotLoading = true;
            const requested = this.missingInstances(plots);
            if (requested.length === 0) {
                this.createPlots(plots);
                return;
            }
            // a plot whose message does not arrive is added too, and shows its error
            this.waitForMessages(requested)
                .catch((e) => console.warn(e.message))
                .then(() => this.createPlots(plots));
        },
        createPlots(plots) {
            const before = this.state.expressions.length;
            for (const [expression, axis, color] of plots) {
                if (!this.isPlotted(expression)) {
                    // one by one: each takes the next free color and axis
                    this.state.expressions.push(
                        this.createNewField(expression, axis, color),
                    );
                }
            }
            if (this.state.expressions.length === before) {
                // all of them were plotted already: nothing will be redrawn
                this.state.plotLoading = false;
            }
        },
        // the y axis fits its next plots
        resetAxis(index) {
            plotOptions[axisName(index)].autorange = true;
        },
        togglePlot(fieldname, axis, color) {
            if (this.isPlotted(fieldname)) {
                let index;
                for (const i in this.state.expressions) {
                    if (this.state.expressions[i].name === fieldname) {
                        index = i;
                    }
                }
                this.resetAxis(this.state.expressions[index].axis);
                this.state.expressions.splice(index, 1);
                if (this.state.expressions.length === 0) {
                    this.state.plotOn = false;
                }
            } else {
                this.addPlots([[fieldname, axis, color]]);
            }
            console.log(this.state.expressions);
        },
        // only the axes in use, and one grid for all
        fitAxes() {
            let first = true;
            for (const [index, name] of Y_AXES.entries()) {
                // saved presets may hold the axis as a string
                const fields = this.state.expressions.filter(
                    (field) => Number(field.axis) === index,
                );
                const axis = plotOptions[name];
                axis.visible = fields.length > 0;
                axis.showgrid = axis.visible && first;
                axis.zeroline = axis.showgrid;
                if (axis.visible) {
                    first = false;
                    Object.assign(axis, axisColors(fields));
                }
            }
        },
        expressionCanBePlotted(expression, reask = false) {
            const messages = findMessages(expression.name);

            for (const [message, field] of messages) {
                if (!this.messagesInLog.includes(message)) {
                    console.log(
                        "ERROR: attempted to plot unavailable message: " +
                            message,
                    );
                    this.state.plotLoading = false;
                    if (reask) {
                        this.$eventHub.$emit("loadType", message);
                    }
                    return [false, `${message} is not in this log`];
                }
                if (field !== undefined) {
                    if (!hasField(this.state.messageTypes[message], field)) {
                        console.log(
                            "ERROR: attempted to plot unavailable field: " +
                                field,
                        );
                        return [false, `${message} has no field ${field}`];
                    }
                }
                console.log(message + " is plottable");
            }
            return [true, ""];
        },
        messagesAreAvailable(messages) {
            return messages.every((message) => message in this.state.messages);
        },
        // time axis of an expression: its first message's, or the attitude's when it has none
        expressionTimes(messages) {
            if (messages.length > 0) {
                return this.state.messages[messages[0]].time_boot_ms;
            }
            try {
                return this.state.messages.ATT.time_boot_ms;
            } catch {
                try {
                    return this.state.messages.ATTITUDE.time_boot_ms;
                } catch {
                    return this.state.messages.osd.time_boot_ms;
                }
            }
        },
        // each message's sample at (or just after) the time; timeIndexes move forward in place
        rowsAt(messages, timeIndexes, time) {
            const vals = [];
            for (const fieldIndex in timeIndexes) {
                const data = this.state.messages[messages[fieldIndex]];
                while (data.time_boot_ms[timeIndexes[fieldIndex]] < time) {
                    timeIndexes[fieldIndex] += 1;
                }
                const newobj = {};
                for (const key of Object.keys(data)) {
                    newobj[key] = data[key][timeIndexes[fieldIndex]];
                }
                // the DataFlash parser replaces it with time_boot_ms
                newobj.TimeUS ??= newobj.time_boot_ms * 1000;
                vals.push(newobj);
            }
            return vals;
        },
        // the points of a compiled expression, or the error
        evaluateSamples(f, messages, times) {
            // used to find the corresponding time indexes between messages
            const timeIndexes = new Array(messages.length).fill(0);
            const x = [];
            const y = [];
            for (const time of times) {
                const vals = this.rowsAt(messages, timeIndexes, time);
                let val;
                try {
                    val = f(vals);
                } catch (e) {
                    return { error: e };
                }
                // the expression's {condition} leaves this sample out
                if (val === null) {
                    continue;
                }
                // a list on its own is its first value, as in the plots saved before
                if (Array.isArray(val)) {
                    val = val[0];
                }
                if (typeof val !== "number") {
                    return {
                        error: new Error(
                            "Expression does not result in a number",
                        ),
                    };
                }
                // NaN/Infinity → gap in the series.
                // Handles: sqrt(negative) → NaN, 1/0 → Infinity, log(-1) → NaN, 0/0 → NaN.
                x.push(time);
                y.push(Number.isFinite(val) ? val : null);
            }
            return { x, y };
        },
        evaluateExpression(expression1) {
            const start = new Date();
            if (expression1 in this.state.plotCache) {
                console.log("HIT: " + expression1);
                return this.state.plotCache[expression1];
            }
            console.log("MISS! evaluating : " + expression1);
            const messages = findMessages(expression1).map((field) => field[0]);
            console.log(messages);
            const missing = messages.find(
                (message) => this.state.messages[message] === undefined,
            );
            if (missing !== undefined) {
                console.log("ERROR: message " + missing + " not found");
                return { error: missing + " is not loaded" };
            }
            // e.g. FILE
            const timeless = messages.find(
                (message) => !this.state.messages[message].time_boot_ms,
            );
            if (timeless !== undefined) {
                return { error: `${timeless} has no time to plot it` };
            }
            let f;
            try {
                f = compileExpression(expression1, messages);
            } catch (e) {
                return { error: e };
            }
            // lowpass()/delta() keep state between samples: start from a clean state
            globalThis.resetFilterState();
            const samples = this.evaluateSamples(
                f,
                messages,
                this.expressionTimes(messages),
            );
            if ("error" in samples) {
                return samples;
            }
            console.log(
                "evaluated " +
                    expression1 +
                    " in " +
                    (Date.now() - start) +
                    "ms",
            );
            const data = this.addGaps(samples);
            this.state.plotCache[expression1] = keepRaw(data);
            console.log("Evaluation took " + (Date.now() - start) + "ms");
            this.cleanupCache();
            return data;
        },
        cleanupCache() {
            const keys = Object.keys(this.state.plotCache);
            for (const key of keys) {
                if (!this.state.expressions.map((e) => e.name).includes(key)) {
                    delete this.state.plotCache[key];
                }
            }
        },
        addGaps(data) {
            // Creates artifical gaps in order to break lines in plot when messages are not being received
            const newData = { x: [], y: [], isSwissCheese: false };
            let lastx = data.x[0];
            const totalPoints = data.x.length;
            let totalGaps = 0;
            for (let i = 0; i < data.x.length; i++) {
                if (data.x[i] - lastx > 3000) {
                    newData.x.push(data.x[i] - 1);
                    newData.y.push(null);
                    totalGaps += 1;
                }
                newData.x.push(data.x[i]);
                newData.y.push(data.y[i]);
                lastx = data.x[i];
            }
            if (totalGaps > totalPoints / 2 || totalPoints < 100) {
                newData.isSwissCheese = true;
            }
            return newData;
        },
        // Plotly trace of an expression; also records its error
        traceFor(expression) {
            const [canPlot, error] = this.expressionCanBePlotted(expression);
            let data = canPlot
                ? this.evaluateExpression(expression.name)
                : { error };
            if ("error" in data) {
                this.state.expressionErrors.push(data.error);
                data = { x: [], y: [] };
            } else {
                this.state.expressionErrors.push(null);
            }
            console.log(data);
            const marker = data.isSwissCheese
                ? {
                      size: 5,
                      symbol: "cross-thin",
                      color: expression.color,
                      line: {
                          color: expression.color,
                          width: 1,
                      },
                  }
                : { size: 4, color: expression.color };
            return {
                name: shortName(expression.name),
                meta: expression.name, // see traceNames.js
                // without the statistics
                hovertemplate: `(%{x}, %{y})<extra>${shortName(expression.name)}</extra>`,
                // type: 'scattergl',
                mode: data.isSwissCheese ? "lines+markers" : "lines",
                x: this.plot.axis.toAxisArray(data.x),
                y: data.y,
                yaxis: "y" + (expression.axis + 1),
                line: {
                    color: expression.color,
                    width: 1.5,
                },
                marker,
            };
        },
        draw() {
            console.log("draw()");
            if (this.state.expressions.length === 0) {
                console.log("no expressions to plot");
                // e.g. the only requested plot's message could not be loaded
                this.state.plotLoading = false;
                return;
            }
            this.drawnHidden = !this.state.plotOn;
            // in the row of the buttons
            plotOptions.title = {
                text: this.state.file,
                font: { size: 14 },
                y: 1,
                yanchor: "top",
                pad: { t: 12 },
            };
            this.state.expressionErrors = [];

            // an expression that can't be plotted shows its error, see traceFor()
            const messages = this.state.expressions
                .filter(
                    (expression) => this.expressionCanBePlotted(expression)[0],
                )
                .flatMap((expression) =>
                    findMessages(expression.name).map((message) => message[0]),
                );
            if (!this.messagesAreAvailable(messages)) {
                // meanwhile, or if they do not arrive, their plots show it
                this.waitForMessages(messages).then(this.draw, (e) =>
                    console.warn(e.message),
                );
            }

            // the same times on screen, also when the axis changes (the log's start time arrived).
            // A plot without data has no range worth keeping.
            if (this.plot.hasData) {
                this.keptRange = this.plot.range;
            } else if (urlTimeRange) {
                this.keptRange = urlTimeRange;
                this.setTimeRange(urlTimeRange); // for the 3D view, too
                urlTimeRange = null;
            }
            const axis = timeAxis(this.timeOrigin);
            this.plot.axis = axis;
            const traces = this.state.expressions.map((expression) =>
                this.traceFor(expression),
            );
            const start = Date.now();
            plotOptions.xaxis = {
                ...axis.layout(axis.fromAxis(dataEnd(traces))),
                // at the sides Plotly would draw it all again, for a label that ends after the plot
                automargin: "height",
                // Plotly turns the times when the date under the first one is wide
                tickangle: 0,
            };
            if (this.keptRange) {
                plotOptions.xaxis.range = this.keptRange.map(axis.toAxis);
            }
            this.fitAxes();
            this.plot.flight = this.flight;
            this.plot.draw(traces, plotOptions, [this.windowButton()]);
            this.state.plotLoading = false;
            console.log("plotting done in " + (Date.now() - start) + "ms");
        },
        moveCursor(time) {
            this.plot.moveCursor(time);
        },
        loadedMessages() {
            return Object.keys(this.state.messages);
        },
    },
};
</script>
