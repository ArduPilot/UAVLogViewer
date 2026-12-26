<template>
    <div class="log-plot">
        <PlotMarks
            v-if="flight"
            :flight="flight"
            :shown="shownMarks"
            @update:shown="showMarks"
        />
        <div ref="plot" class="log-plot__area"></div>
        <div ref="overview" class="overview"></div>
    </div>
</template>

<script>
import { markRaw } from "vue";

import { LogPlot } from "@/features/plot/lib/logPlot.js";
import { timeAxis } from "@/features/plot/lib/plotTimeAxis.js";
import PlotMarks from "./PlotMarks.vue";

// The window that a plot opens for itself. It shows a copy of the main window's plot, and shares its
// zoom and its time cursor through the main window's event bus.
export default {
    name: "PlotlyPopup",
    components: { PlotMarks },
    data() {
        return {
            flight: null, // see LogPlot
            shownMarks: [],
        };
    },
    created() {
        this.hub = null; // the main window's
    },
    mounted() {
        this.plot = markRaw(
            new LogPlot(this.$refs.plot, {
                overview: this.$refs.overview,
                onZoom: (range) => this.hub?.$emit("child-zoomed", range),
                onHover: (time) => this.hub?.$emit("hoveredTime", time),
            }),
        );
        // set by Plotly.vue
        globalThis.opener?.sendPlot?.(this.show);
        // beforeUnmount does not run when the window closes
        window.addEventListener("pagehide", this.stopListening);
    },
    beforeUnmount() {
        window.removeEventListener("pagehide", this.stopListening);
        this.stopListening();
        this.plot.destroy();
    },
    methods: {
        show({ traces, layout, timeOrigin, flight, shownMarks, eventHub }) {
            this.plot.axis = timeAxis(timeOrigin);
            this.flight = markRaw(flight);
            this.showMarks([...shownMarks]);
            // copies: Plotly changes the traces and the layout it draws, and these are the main plot's
            this.plot.draw(structuredClone(traces), structuredClone(layout));
            this.hub = eventHub;
            this.listen("$on");
        },
        showMarks(shown) {
            this.shownMarks = shown;
            this.plot.showMarks(this.flight, shown);
        },
        listen(method) {
            this.hub?.[method]("cesium-time-changed", this.moveCursor);
            this.hub?.[method]("hoveredTime", this.moveCursor);
            this.hub?.[method]("plotZoomed", this.zoomTo);
            this.hub?.[method]("force-resize-plotly", this.resize);
        },
        stopListening() {
            this.listen("$off");
        },
        moveCursor(time) {
            this.plot.moveCursor(time);
        },
        zoomTo(range) {
            this.plot.zoomTo(range);
        },
        resize() {
            this.plot.resize();
        },
    },
};
</script>
