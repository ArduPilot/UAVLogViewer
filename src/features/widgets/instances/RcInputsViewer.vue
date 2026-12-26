<template>
    <div
        :id="getDivName()"
        class="uav-widget uav-widget--instrument radio"
        :style="{
            width: width + 'px',
            height: height + 'px',
            top: top + 'px',
            left: left + 'px',
        }"
    >
        <!-- a gamepad with a transmitter's sticks, seen from above -->
        <svg viewBox="0 0 360 156" aria-hidden="true">
            <defs>
                <radialGradient id="rc-well">
                    <stop offset="0%" stop-color="#0c4a3f" />
                    <stop offset="100%" stop-color="#00241b" />
                </radialGradient>
            </defs>
            <path
                class="body"
                d="M117.7 12Q126 17 140 17H220Q234 17 242.3 12A77 77 0 1 1 227.1 132Q218 125 206 125H154Q142 125 132.9 132A77 77 0 1 1 117.7 12Z"
            />
            <g
                v-for="stick in sticks"
                :key="stick.side"
                :transform="`translate(${stick.centre} 78)`"
            >
                <circle class="well" r="58" />
                <rect
                    class="gate"
                    x="-44"
                    y="-44"
                    width="88"
                    height="88"
                    rx="14"
                />
                <path class="axes" d="M0 -44V44M-44 0H44" />
                <line class="stem" :x2="stick.x" :y2="stick.y" />
                <circle class="tip" :cx="stick.x" :cy="stick.y" r="6" />
                <!-- the names follow the edge: outer side and bottom -->
                <path
                    :id="`rc-${stick.side}-outer`"
                    class="guide"
                    :d="stick.outerEdge"
                />
                <path
                    :id="`rc-${stick.side}-bottom`"
                    class="guide"
                    d="M-71 0A71 71 0 0 0 71 0"
                />
                <text>
                    <textPath
                        :href="`#rc-${stick.side}-outer`"
                        startOffset="50%"
                    >
                        {{ stick.vertical }}
                    </textPath>
                </text>
                <text>
                    <textPath
                        :href="`#rc-${stick.side}-bottom`"
                        startOffset="50%"
                    >
                        {{ stick.horizontal }}
                    </textPath>
                </text>
            </g>
        </svg>
        <div class="title">RC inputs</div>
        <button
            type="button"
            class="mode"
            title="Click to change the radio mode"
            @click="state.radioMode = state.radioMode === '2' ? '1' : '2'"
        >
            Mode {{ state.radioMode }}
        </button>
        <span class="uav-widget__move"></span>
        <button
            type="button"
            class="uav-widget__close"
            aria-label="Close"
            @click="close()"
        ></button>
    </div>
</template>

<script>
import { store } from "@/shared/stores/index.js";
import { useWidget, widgetProps } from "@/features/widgets/core/useWidget.js";
import { Interpolator } from "@/shared/lib/interpolator.js";

// the message with the sticks, by type of log, and its fields for channels 1 to 4
const SOURCES = {
    RC_CHANNELS: ["chan1_raw", "chan2_raw", "chan3_raw", "chan4_raw"],
    RCIN: ["C1", "C2", "C3", "C4"],
};
const POLL_MS = 200;
const TIMEOUT_MS = 15000;

export default {
    name: "RcInputsViewer",
    props: { ...widgetProps, resizeable: { type: Boolean, default: false } },
    emits: ["close"],
    setup(props, { emit }) {
        return useWidget(props, emit, {
            name: "RcInputsViewer",
            width: 450,
            height: 195,
            left: 108,
            top: 48,
        });
    },
    data() {
        return {
            state: store,
            throttle: 50,
            yaw: 50,
            pitch: 50,
            roll: 50,
            rollMap: 0,
            pitchMap: 1,
            throttleMap: 2,
            yawMap: 3,
            channels: [50, 50, 50, 50],
        };
    },
    computed: {
        // mode 2 has the throttle on the left stick, mode 1 on the right one
        sticks() {
            const throttle = ["Throttle", this.throttleMap];
            const pitch = ["Pitch", this.pitchMap];
            const [left, right] =
                this.state.radioMode === "2"
                    ? [throttle, pitch]
                    : [pitch, throttle];
            const stick = (side, [vertical, up], horizontal, across) => ({
                side,
                vertical,
                horizontal,
                // half circles, clockwise, on the side away from the other stick
                outerEdge:
                    side === "left"
                        ? "M0 64A64 64 0 0 1 0 -64"
                        : "M0 -64A64 64 0 0 1 0 64",
                centre: side === "left" ? 78 : 282,
                x: this.travel(this.channels[across]),
                y: this.travel(100 - this.channels[up]),
            });
            return [
                stick("left", left, "Yaw", this.yawMap),
                stick("right", right, "Roll", this.rollMap),
            ];
        },
    },
    beforeUnmount() {
        this.closed = true;
        this.$eventHub.$off("cesium-time-changed", this.setTime);
        this.$eventHub.$off("hoveredTime", this.setTime);
    },
    mounted() {
        this.init();
    },
    methods: {
        // how far from the centre a channel (0 to 100) puts the stick; it stays inside the gate
        travel(percent) {
            return 0.7 * (Math.min(Math.max(percent, 0), 100) - 50);
        },
        // where a channel's stick is, from 0 to 100. The throttle goes from its minimum to its
        // maximum: it has no center, and its RCn_TRIM is usually the minimum
        position(value, channel) {
            const param = (name, fallback) =>
                Number(
                    this.state.params.get(`RC${channel + 1}_${name}`) ??
                        fallback,
                );
            const reverse = param("REV", 1);
            if (channel === this.throttleMap) {
                const min = param("MIN", 1000);
                const max = param("MAX", 2000);
                const percent = (100 * (value - min)) / (max - min);
                return reverse < 0 ? 100 - percent : percent;
            }
            return ((value - param("TRIM", 1500)) * reverse + 500) / 10;
        },
        // the message's data, decoded on demand
        load(type) {
            this.$eventHub.$emit("loadType", type);
            return new Promise((resolve, reject) => {
                const start = Date.now();
                const check = () => {
                    if (this.state.messages[type]) {
                        resolve(this.state.messages[type]);
                    } else if (this.closed || Date.now() - start > TIMEOUT_MS) {
                        reject(new Error(`could not load ${type}`));
                    } else {
                        setTimeout(check, POLL_MS);
                    }
                };
                check();
            });
        },
        async init() {
            const type = Object.keys(SOURCES).find(
                (name) => name in this.state.messageTypes,
            );
            if (!type) {
                // a log without the sticks
                return;
            }
            try {
                const message = await this.load(type);
                if (this.closed) {
                    return;
                }
                const channels = SOURCES[type].map((field) => message[field]);
                this.interpolated = new Interpolator(
                    message.time_boot_ms,
                    Array.from(message.time_boot_ms, (_, i) =>
                        channels.map((values) => values[i]),
                    ),
                );
                this.setTime(this.state.cursorTime ?? 0);
                this.$eventHub.$on("cesium-time-changed", this.setTime);
                this.$eventHub.$on("hoveredTime", this.setTime);
            } catch (e) {
                if (!this.closed) {
                    console.warn("RC inputs:", e.message);
                }
            }
        },
        setTime(time) {
            try {
                const sticks = this.interpolated.at(time);
                if (this.state.params.get("RCMAP_ROLL") !== undefined) {
                    // validate as some logs have weird values here...
                    if (
                        this.state.params.get("RCMAP_ROLL") > 0 &&
                        this.state.params.get("RCMAP_ROLL") < 4
                    ) {
                        this.rollMap =
                            Number.parseInt(
                                this.state.params.get("RCMAP_ROLL"),
                            ) - 1;
                        this.pitchMap =
                            Number.parseInt(
                                this.state.params.get("RCMAP_PITCH"),
                            ) - 1;
                        this.throttleMap =
                            Number.parseInt(
                                this.state.params.get("RCMAP_THROTTLE"),
                            ) - 1;
                        this.yawMap =
                            Number.parseInt(
                                this.state.params.get("RCMAP_YAW"),
                            ) - 1;
                    }
                }
                this.channels = sticks.map(this.position);
            } catch (e) {
                console.log(e);
            }
        },
    },
};
</script>

<style scoped>
/* the shape is the drawing: a click around it reaches what is behind */
.radio {
    background: none;
    border: 0;
    box-shadow: none;
    overflow: visible;
    font-size: 12px;
    pointer-events: none;
}

.radio svg {
    display: block;
    width: 100%;
    height: 100%;
    filter: drop-shadow(0 2px 5px rgb(0 0 0 / 45%));
}

.body {
    fill: #01a08b;
    stroke: #01856f;
    pointer-events: auto;
}

.radio .uav-widget__move,
.radio .uav-widget__close {
    top: 109px;
    background-color: #00241b;
    color: #d5dae3;
    pointer-events: auto;
}

.radio .uav-widget__move:hover,
.radio .uav-widget__close:hover {
    background-color: #00241b;
    color: #fff;
}

.radio .uav-widget__move {
    left: 195px;
}

.radio .uav-widget__close {
    right: 195px;
}

.title {
    position: absolute;
    top: 43px;
    left: 0;
    width: 100%;
    text-align: center;
    color: #00241b;
}

/* like the axis buttons of the plots */
.radio .mode {
    position: absolute;
    top: 69px;
    left: 50%;
    transform: translateX(-50%);
    height: 1.5rem;
    padding: 0 0.625rem;
    border: 0;
    background: #00241b;
    font-size: 0.6875rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    pointer-events: auto;
}

.radio .mode:hover:not(:disabled) {
    background: color-mix(in srgb, #00241b 88%, white);
}

.well {
    fill: url("#rc-well");
    stroke: #00241b;
}

.gate {
    fill: rgb(1 160 139 / 12%);
}

.guide {
    fill: none;
}

.axes {
    fill: none;
    stroke: rgb(1 160 139 / 65%);
}

.stem {
    stroke: #d5dae3;
    stroke-width: 4.5;
    stroke-linecap: round;
}

.tip {
    fill: #ff7f00;
    stroke: #1a1e24;
    stroke-width: 1.5;
}

.radio text {
    fill: #00241b;
    font-size: 9px;
    text-anchor: middle;
}
</style>
