<template>
    <svg viewBox="-104 -104 208 208" aria-hidden="true">
        <defs>
            <clipPath id="ai-face"><circle r="93" /></clipPath>
        </defs>
        <g clip-path="url(#ai-face)">
            <!-- what moves: the horizon, and the roll scale with it -->
            <g :transform="`rotate(${roll})`">
                <g :transform="horizon">
                    <rect
                        class="sky"
                        x="-120"
                        y="-400"
                        width="240"
                        height="400"
                    />
                    <rect
                        class="ground"
                        x="-120"
                        y="0"
                        width="240"
                        height="400"
                    />
                    <path class="line" d="M-120 0H120" />
                    <g
                        v-for="step in pitchSteps"
                        :key="step.degrees"
                        :transform="`translate(0 ${step.y})`"
                    >
                        <path class="line" :d="step.path" />
                        <template v-if="step.label">
                            <text x="-26" y="3">{{ step.label }}</text>
                            <text x="26" y="3">{{ step.label }}</text>
                        </template>
                    </g>
                </g>
                <g
                    v-for="mark in ROLL_MARKS"
                    :key="mark.degrees"
                    :transform="`rotate(${mark.degrees})`"
                >
                    <path class="line mark" :d="mark.path" />
                    <text v-if="mark.label" y="-84">{{ mark.label }}</text>
                </g>
                <path class="zero" d="M0 -75L-7 -89H7Z" />
            </g>
            <!-- what stays: the roll pointer, the aircraft and the dark part with the heading and the buttons -->
            <path class="pointer" d="M0 -73L-7 -61H7Z" />
            <path class="aircraft outline" d="M-58 0H-37V7M58 0H37V7M0 0V0" />
            <path class="aircraft" d="M-58 0H-37V7M58 0H37V7M0 0V0" />
            <circle class="edge" r="93" />
        </g>
        <path class="base" d="M-82 46H82A94 94 0 0 1 -82 46Z" />
        <g
            v-for="mark in headingMarks"
            :key="mark.degrees"
            :transform="`translate(${mark.x} 0)`"
        >
            <path class="line" d="M0 47V51" />
            <text
                v-if="mark.label"
                :class="{ cardinal: mark.isCardinal }"
                y="62"
            >
                {{ mark.label }}
            </text>
        </g>
        <path class="pointer" d="M0 54L-5 46H5Z" />
    </svg>
</template>

<script>
// Attitude indicator: one horizon in the whole face. The roll scale turns with the horizon and the
// pointer at the top reads it.

const PIXELS_PER_DEGREE = 2;
// how much of the pitch scale fits under the roll scale, up and down
const VISIBLE_DEGREES = 20;

// a line every 5 degrees of pitch, longer and with its number every 10
const PITCH_STEPS = [];
for (let degrees = -90; degrees <= 90; degrees += 5) {
    const isLong = degrees % 10 === 0;
    if (degrees !== 0) {
        PITCH_STEPS.push({
            degrees,
            y: -degrees * PIXELS_PER_DEGREE,
            path: isLong ? "M-17 0H17" : "M-8 0H8",
            label: isLong ? Math.abs(degrees) : null,
        });
    }
}

const ROLL_MARKS = [10, 20, 30, 45, 60, 90].flatMap((angle) =>
    [-angle, angle].map((degrees) => {
        const hasLabel = angle === 30 || angle === 60;
        return {
            degrees,
            path: angle === 90 ? "M0 -75V-93" : "M0 -75V-81",
            label: hasLabel ? angle : null,
        };
    }),
);

// heading: a mark every 10 degrees, one pixel per degree, with a name every 30
const CARDINALS = { 0: "N", 90: "E", 180: "S", 270: "W" };
const HEADING_MARKS = Array.from({ length: 36 }, (_, i) => {
    const degrees = i * 10;
    return {
        degrees,
        label:
            degrees % 30 === 0 ? (CARDINALS[degrees] ?? String(degrees)) : null,
        isCardinal: degrees in CARDINALS,
    };
});
const HEADING_HALF_WIDTH = 66;
const HEADING_LABEL_HALF_WIDTH = 60;

export default {
    name: "AttitudeIndicator",
    props: {
        // degrees; roll is how much the horizon turns, clockwise
        roll: { type: Number, default: 0 },
        pitch: { type: Number, default: 0 },
        yaw: { type: Number, default: 0 },
    },
    data() {
        return { ROLL_MARKS };
    },
    computed: {
        // the marks around the current heading, the short way across north
        headingMarks() {
            return HEADING_MARKS.map((mark) => {
                const x = ((mark.degrees - this.yaw + 540) % 360) - 180;
                const fits = Math.abs(x) <= HEADING_LABEL_HALF_WIDTH;
                return { ...mark, x, label: fits ? mark.label : null };
            }).filter(({ x }) => Math.abs(x) <= HEADING_HALF_WIDTH);
        },
        pitchSteps() {
            return PITCH_STEPS.filter(
                ({ degrees }) =>
                    Math.abs(degrees - this.pitch) <= VISIBLE_DEGREES,
            );
        },
        horizon() {
            return `translate(0 ${this.pitch * PIXELS_PER_DEGREE})`;
        },
    },
};
</script>

<style scoped>
.sky {
    fill: #558ebb;
}

.ground {
    fill: #3a9a3a;
}

.line {
    fill: none;
    stroke: #fff;
    stroke-width: 1.5;
}

.mark {
    stroke-width: 2;
}

.zero {
    fill: #fff;
}

text {
    fill: #fff;
    font-size: 8px;
    font-weight: 700;
    text-anchor: middle;
}

.cardinal {
    font-size: 10px;
}

.pointer {
    fill: #ff7f00;
    stroke: #111;
}

.aircraft {
    fill: none;
    stroke: #ff7f00;
    stroke-width: 4;
    stroke-linecap: round;
    stroke-linejoin: round;
}

.outline {
    stroke: #111;
    stroke-width: 6;
}

.base {
    fill: #111;
}

.edge {
    fill: none;
    stroke: rgb(0 0 0 / 35%);
    stroke-width: 4;
}
</style>
