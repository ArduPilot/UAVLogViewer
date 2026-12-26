<template>
    <div
        :id="getDivName()"
        class="uav-widget"
        :style="{
            width: width + 'px',
            height: height === null ? 'auto' : height + 'px',
            top: top + 'px',
            left: left + 'px',
        }"
    >
        <span class="uav-widget__move"></span>
        <span class="uav-widget__resize"></span>
        <button
            type="button"
            class="uav-widget__close"
            aria-label="Close"
            @click="close()"
        ></button>
        <div class="uav-widget__content">
            <div class="light summary" :class="summary.status">
                <i :class="icons[summary.status]" aria-hidden="true"></i>
                {{ summary.text }}
            </div>
            <section v-for="{ title, lights } in groups" :key="title">
                <h6>{{ title }}</h6>
                <div class="lights">
                    <span
                        v-for="{ name, label, status, value } in lights"
                        :key="name"
                        class="light"
                        :class="status"
                        :title="name + ': ' + value"
                    >
                        <i :class="icons[status]" aria-hidden="true"></i>
                        {{ label }}
                    </span>
                </div>
            </section>
            <template v-if="advancedGroups.length">
                <button
                    v-collapse-toggle="'ekfadvanced'"
                    type="button"
                    class="advanced"
                >
                    <i class="expand--closed fa-solid fa-caret-right"></i>
                    <i class="expand--open fa-solid fa-caret-down"></i>
                    Advanced
                    <span v-if="advancedProblems" class="count">{{
                        problems(advancedProblems)
                    }}</span>
                </button>
                <Collapse name="ekfadvanced">
                    <section
                        v-for="{ title, lights } in advancedGroups"
                        :key="title"
                    >
                        <h6>{{ title }}</h6>
                        <div class="lights">
                            <span
                                v-for="{ name, label, status, value } in lights"
                                :key="name"
                                class="light"
                                :class="status"
                                :title="name + ': ' + value"
                            >
                                <i
                                    :class="icons[status]"
                                    aria-hidden="true"
                                ></i>
                                {{ label }}
                            </span>
                        </div>
                    </section>
                </Collapse>
            </template>
        </div>
    </div>
</template>

<script>
import { store } from "@/shared/stores/index.js";
import { useWidget, widgetProps } from "@/features/widgets/core/useWidget.js";
import Collapse from "@/shared/ui/Collapse.vue";

// The EKF solution status bits, bit 0 first (nav_filter_status in ArduPilot): the name, the value it
// has when all is well (none if it only informs), and what the light says then and otherwise
const SOLUTION_FLAGS = [
    ["attitude", true, "Attitude"],
    ["horizVel", true, "Horizontal speed"],
    ["vertVel", true, "Vertical speed"],
    ["horizPosRel", true, "Relative position"],
    ["horizPosAbs", true, "Position"],
    ["vertPos", true, "Height"],
    ["terrainAlt", undefined, "Terrain height"],
    ["constPosMode", undefined, "Constant position"],
    ["predHorizPosRel", true, "Relative position, predicted"],
    ["predHorizPosAbs", true, "Position, predicted"],
    ["takeoffDetected", undefined, "Optical flow takeoff"],
    ["takeoff", undefined, "Takeoff"],
    ["touchdown", undefined, "Touchdown"],
    ["usingGps", true, "GPS in use", "GPS not in use"],
    ["gpsGlitching", false, "No GPS glitches", "GPS glitching"],
    ["gpsQualityGood", true, "GPS quality", "Poor GPS quality"],
    ["initialized", true, "Filter started", "Filter not started"],
    ["rejectingAirspeed", false, "No airspeed errors", "Airspeed rejected"],
    ["deadReckoning", false, "No dead reckoning", "Dead reckoning"],
];

// what most people look at first; the rest opens under "Advanced"
const MAIN_GROUPS = {
    Estimates: ["attitude", "horizVel", "vertVel", "vertPos", "horizPosAbs"],
    GPS: ["usingGps", "gpsQualityGood", "gpsGlitching"],
};
const ADVANCED_GROUPS = {
    Filter: [
        "initialized",
        "rejectingAirspeed",
        "deadReckoning",
        "horizPosRel",
        "predHorizPosRel",
        "predHorizPosAbs",
    ],
    "Flight state": [
        "takeoff",
        "touchdown",
        "takeoffDetected",
        "terrainAlt",
        "constPosMode",
    ],
};

const ICONS = {
    good: "fa-solid fa-circle-check",
    bad: "fa-solid fa-triangle-exclamation",
    on: "fa-solid fa-circle",
    off: "fa-regular fa-circle",
};

const problems = (count) => (count === 1 ? "1 problem" : `${count} problems`);

const withLights = (groups, flags) =>
    Object.entries(groups).map(([title, names]) => ({
        title,
        lights: names.map((name) => flags.find((flag) => flag.name === name)),
    }));

export default {
    name: "EkfHelperViewer",
    components: { Collapse },
    props: widgetProps,
    emits: ["close"],
    setup(props, { emit }) {
        return useWidget(props, emit, {
            name: "EkfHelperViewer",
            width: 440,
            height: null, // as tall as its content, until it is resized
            left: 12,
            top: 0,
        });
    },
    data() {
        return {
            filter: "",
            state: store,
            icons: ICONS,
            cursorTime: store.cursorTime ?? 0,
        };
    },
    computed: {
        // the solution status at the cursor: the last one before it, or the first of the log
        solution() {
            const messages = this.state.messages["XKF4[0]"];
            const index = messages?.time_boot_ms.findLastIndex(
                (time) => time <= this.cursorTime,
            );
            return messages?.SS[Math.max(index, 0)];
        },
        flags() {
            if (this.solution === undefined) {
                return [];
            }
            return SOLUTION_FLAGS.map(
                ([name, expected, label, problem], bit) => {
                    const value = Boolean(this.solution & (2 ** bit));
                    if (expected === undefined) {
                        return {
                            name,
                            value,
                            label,
                            status: value ? "on" : "off",
                        };
                    }
                    const good = value === expected;
                    return {
                        name,
                        value,
                        label: good ? label : (problem ?? label),
                        status: good ? "good" : "bad",
                    };
                },
            );
        },
        summary() {
            if (this.solution === undefined) {
                return { status: "off", text: "This log has no EKF status" };
            }
            const count = this.flags.filter((f) => f.status === "bad").length;
            if (count === 0) {
                return { status: "good", text: "The EKF works well" };
            }
            return { status: "bad", text: problems(count) };
        },
        groups() {
            return this.flags.length ? withLights(MAIN_GROUPS, this.flags) : [];
        },
        advancedGroups() {
            return this.flags.length
                ? withLights(ADVANCED_GROUPS, this.flags)
                : [];
        },
        advancedProblems() {
            return this.advancedGroups
                .flatMap(({ lights }) => lights)
                .filter(({ status }) => status === "bad").length;
        },
    },
    created() {
        this.$eventHub.$on("cesium-time-changed", this.setTime);
        this.$eventHub.$on("hoveredTime", this.setTime);
    },
    beforeUnmount() {
        this.$eventHub.$off("cesium-time-changed", this.setTime);
        this.$eventHub.$off("hoveredTime", this.setTime);
    },
    mounted() {
        this.init();
    },
    methods: {
        problems,
        setTime(time) {
            this.cursorTime = time;
        },
        waitForMessage(fieldname) {
            this.$eventHub.$emit("loadType", fieldname.split(".")[0]);
            let interval;
            // gives up after 7 tries (it counted only after success, so it polled forever)
            let counter = 0;
            return new Promise((resolve, reject) => {
                interval = setInterval(() => {
                    if (this.state.messages[fieldname.split(".")[0]]) {
                        clearInterval(interval);
                        resolve();
                    } else if (++counter > 6) {
                        console.log("not resolving");
                        clearInterval(interval);
                        reject(new Error("Could not load messageType"));
                    }
                }, 2000);
            });
        },
        init() {
            // a log without EKF status leaves the table empty
            this.waitForMessage("EKF4.SS").catch((e) =>
                console.warn("EKF helper:", e.message),
            );
        },
    },
};
</script>

<style scoped>
/* All shell rules, handles, close button, and content layout come
   from src/features/widgets/core/widget.css. */

/* the handles' height at the bottom too, for when the window is as tall as its content */
.uav-widget__content {
    margin-bottom: var(--uav-handle-size);
}

.advanced {
    margin-top: 0.625rem;
}

.count {
    padding: 0.125rem 0.375rem;
    border-radius: 2px;
    background: #a3120a;
}

.expand--open,
.is-open .expand--closed {
    display: none;
}

.is-open .expand--open {
    display: inline;
}

h6 {
    margin: 0.625rem 0 0.25rem;
    font-size: 0.6875rem;
    font-weight: 700;
    color: #4b5563;
}

.lights {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
    gap: 0.25rem;
}

.light {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 1.625rem;
    padding: 0 0.5rem;
    border: 1px solid transparent;
    border-radius: 4px;
    line-height: 1.1;
    text-transform: none;
}

.light i {
    margin: 0;
    font-size: 0.75rem;
}

.summary {
    min-height: 2rem;
    font-size: 0.8125rem;
}

/* a problem stands out; what works stays quiet */
.good {
    border-color: rgb(26 127 55 / 35%);
    background: rgb(26 127 55 / 12%);
}

.good i {
    color: #1a7f37;
}

.bad {
    background: #a3120a;
    color: #fff;
}

.on {
    background: #263547;
    color: #fff;
}

.off {
    border-color: #d2d6dc;
    color: #4b5563;
}
</style>
