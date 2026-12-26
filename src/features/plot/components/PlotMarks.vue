<template>
    <div class="plot-marks">
        <button
            v-for="{ kind, label, none } in KINDS"
            :key="kind"
            type="button"
            class="text-button"
            :aria-pressed="shown.includes(kind)"
            :disabled="flight[kind].length === 0"
            :title="flight[kind].length === 0 ? none : ''"
            @click="toggle(kind)"
        >
            {{ label }}
            <span class="count">{{ flight[kind].length }}</span>
        </button>
    </div>
</template>

<script>
const KINDS = [
    { kind: "events", label: "Events", none: "This log has no events" },
    {
        kind: "params",
        label: "Parameter changes",
        none: "No parameter was changed during this log",
    },
];

// What a plot shows of the flight, besides its modes. In the main window and in the plots' own ones
export default {
    name: "PlotMarks",
    props: {
        // see LogPlot
        flight: { type: Object, required: true },
        // the kinds that are turned on
        shown: { type: Array, required: true },
    },
    emits: ["update:shown"],
    created() {
        this.KINDS = KINDS;
    },
    methods: {
        toggle(kind) {
            this.$emit(
                "update:shown",
                this.shown.includes(kind)
                    ? this.shown.filter((other) => other !== kind)
                    : [...this.shown, kind],
            );
        },
    },
};
</script>

<style scoped>
/* in the row that the plot leaves free above its legend */
.plot-marks {
    position: absolute;
    z-index: 1;
    top: 0.375rem;
    left: 0.75rem;
    display: flex;
    gap: 0.5rem;
}

/* off, white as the plot; on, as every other button */
.text-button[aria-pressed="false"] {
    background: #fff;
    color: #141924;
}

.text-button[aria-pressed="false"]:hover:enabled {
    background: color-mix(in srgb, #fff 92%, black);
}

.count {
    color: #4b5563;
    font-size: 0.6875rem;
}

[aria-pressed="true"] .count {
    color: #a0a8b8;
}
</style>
