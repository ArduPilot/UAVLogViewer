<template>
    <div
        :id="getDivName()"
        class="uav-widget uav-widget--instrument attitude"
        :style="{
            width: width + 'px',
            height: height + 'px',
            top: top + 'px',
            left: left + 'px',
        }"
    >
        <span class="uav-widget__move"></span>
        <button
            type="button"
            class="uav-widget__close"
            aria-label="Close"
            @click="close()"
        ></button>
        <div class="face">
            <Attitude :roll="roll" :pitch="pitch" :yaw="yaw" />
        </div>
    </div>
</template>

<script>
import { store } from "@/shared/stores/index.js";
import { useWidget, widgetProps } from "@/features/widgets/core/useWidget.js";
import AttitudeIndicator from "@/shared/ui/AttitudeIndicator.vue";
import { Interpolator } from "@/shared/lib/interpolator.js";

export default {
    name: "AttitudeViewer",
    components: {
        Attitude: AttitudeIndicator,
    },
    // the indicator does not scale: the window moves but does not resize
    props: { ...widgetProps, resizeable: { type: Boolean, default: false } },
    emits: ["close"],
    setup(props, { emit }) {
        return useWidget(props, emit, {
            name: "AttitudeViewer",
            width: 260,
            height: 260,
            left: 570,
            top: 48,
        });
    },
    data() {
        return {
            state: store,
            roll: 0,
            pitch: 0,
            yaw: 0,
        };
    },
    computed: {
        filteredData() {
            this.dependOnParams();
            return Object.keys(this.state.params?.values ?? {}).filter((key) =>
                key.includes(this.filter.toUpperCase()),
            );
        },
    },

    mounted() {
        let x, y, msg;
        if ("ATTITUDE" in this.state.messages) {
            x = this.state.messages.ATTITUDE.time_boot_ms;
            y = [];
            msg = this.state.messages.ATTITUDE;
            for (const i in msg.time_boot_ms) {
                y.push([
                    (msg.roll[i] * -180) / Math.PI,
                    (msg.pitch[i] * 180) / Math.PI,
                    (msg.yaw[i] * 180) / Math.PI,
                ]);
            }
        } else if ("ATT" in this.state.messages) {
            x = this.state.messages.ATT.time_boot_ms;
            y = [];
            msg = this.state.messages.ATT;
            for (const i in msg.time_boot_ms) {
                y.push([-msg.Roll[i], msg.Pitch[i], msg.Yaw[i]]);
            }
        }
        if (!y?.length) {
            // a log without attitude
            return;
        }
        this.interpolated = new Interpolator(x, y);
        this.setTime(this.state.cursorTime ?? 0);
        this.$eventHub.$on("cesium-time-changed", this.setTime);
        this.$eventHub.$on("hoveredTime", this.setTime);
    },
    beforeUnmount() {
        this.$eventHub.$off("cesium-time-changed", this.setTime);
        this.$eventHub.$off("hoveredTime", this.setTime);
    },
    methods: {
        setTime(time) {
            [this.roll, this.pitch, this.yaw] = this.interpolated.at(time);
        },
    },
};
</script>

<style scoped>
/* Round, so a click in the corners of its box reaches what is behind */
.attitude {
    border-radius: 50%;
}

.face {
    position: absolute;
    inset: -1px; /* over the border */
}

/* in the dark part under the horizon */
.attitude .uav-widget__move,
.attitude .uav-widget__close {
    top: 222px;
}

.attitude .uav-widget__move {
    left: 99px;
}

.attitude .uav-widget__close {
    right: 99px;
}
</style>
