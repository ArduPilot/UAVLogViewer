<template>
    <div id="vuewrapper" style="height: 100%">
        <!-- without a log there are no windows; with another one, they start again -->
        <RcInputsViewer
            v-if="state.processDone && state.showRcInputs"
            @close="state.showRcInputs = false"
        ></RcInputsViewer>
        <ParamViewer
            v-if="state.processDone && state.showParams"
            @close="state.showParams = false"
        ></ParamViewer>
        <MessageViewer
            v-if="state.processDone && state.showMessages"
            @close="state.showMessages = false"
        ></MessageViewer>
        <DeviceIDViewer
            v-if="state.processDone && state.showDeviceIDs"
            @close="state.showDeviceIDs = false"
        ></DeviceIDViewer>
        <AttitudeViewer
            v-if="state.processDone && state.showAttitude"
            @close="state.showAttitude = false"
        ></AttitudeViewer>
        <MagFitTool
            v-if="state.processDone && state.showMagfit"
            :resizeable="false"
            @close="state.showMagfit = false"
        ></MagFitTool>
        <EkfHelperTool
            v-if="state.processDone && state.showEkfHelper"
            @close="state.showEkfHelper = false"
        ></EkfHelperTool>
        <div class="container-fluid" style="height: 100%; overflow: hidden">
            <sidebar />

            <main
                class="col-md-9 ms-sm-auto col-lg-10 flex-column d-sm-flex"
                role="main"
            >
                <p v-if="nothingShown" class="nothing-shown">
                    {{
                        state.mapAvailable
                            ? "Pick a preset or a field in the sidebar to plot it, or show the 3D view."
                            : "Pick a preset or a field in the sidebar to plot it. This log has no positions for the 3D view."
                    }}
                </p>
                <!-- hidden, a view keeps what it has: the plots, their zoom, the camera -->
                <div
                    v-if="state.plotOn || state.expressions.length > 0"
                    v-show="state.plotOn"
                    class="row"
                    :class="[state.showMap ? 'h-50' : 'h-100']"
                >
                    <LoadingVeil
                        v-if="state.plotLoading"
                        label="Loading the plot"
                    />
                    <div class="col-12">
                        <Plotly />
                    </div>
                </div>
                <div
                    v-if="state.mapAvailable || state.showMap"
                    v-show="state.showMap"
                    class="row"
                    :class="[state.plotOn ? 'h-50' : 'h-100']"
                >
                    <LoadingVeil
                        v-if="state.mapLoading && !state.mapError"
                        label="Loading the 3D view"
                    />
                    <div class="col-12 noPadding">
                        <CesiumViewer
                            v-if="
                                state.mapAvailable && mapOk && !state.mapError
                            "
                        />
                        <div v-if="state.mapError" class="map-error-container">
                            <i class="fa-solid fa-triangle-exclamation"></i>
                            <h3>Map Initialization Failed</h3>
                            <p>{{ state.mapError }}</p>
                            <button @click="state.showMap = false">
                                Dismiss
                            </button>
                        </div>
                        <div
                            v-else-if="!(state.mapAvailable && mapOk)"
                            class="map-error-container"
                        >
                            <i class="fa-solid fa-map-location-dot"></i>
                            <h3>No Map Data</h3>
                            <p>
                                This log file does not contain enough GPS or
                                trajectory data to display on the map.
                            </p>
                            <button @click="state.showMap = false">
                                Close Map
                            </button>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    </div>
</template>

<script>
import { defineAsyncComponent, h } from "vue";
import isOnline from "is-online";
import { holdPlots } from "@/features/plot/lib/heldPlots.js";
import Sidebar from "@/features/sidebar/components/Sidebar.vue";
import RcInputsViewer from "@/features/widgets/instances/RcInputsViewer.vue";
import ParamViewer from "@/features/widgets/instances/ParamViewer.vue";
import MessageViewer from "@/features/widgets/instances/MessageViewer.vue";
import DeviceIDViewer from "@/features/widgets/instances/DeviceIDViewer.vue";
import AttitudeViewer from "@/features/widgets/instances/AttitudeWidget.vue";
import { keepRaw, store } from "@/shared/stores/index.js";
import LoadingVeil from "@/shared/ui/LoadingVeil.vue";
import colormap from "colormap";
import { DataflashDataExtractor } from "@/features/loader/extractors/dataflashDataExtractor";
import { MavlinkDataExtractor } from "@/features/loader/extractors/mavlinkDataExtractor";
import { DjiDataExtractor } from "@/features/loader/extractors/djiDataExtractor";
import { vehicleWithFrame } from "@/features/loader/lib/vehicleFrame.js";
import { zoneOfFlight } from "@/shared/lib/flightTime.js";
import MagFitTool from "@/features/widgets/instances/MagFitTool.vue";
import EkfHelperTool from "@/features/widgets/instances/EkfHelperTool.vue";

// any other log type is DataFlash
const EXTRACTORS = { tlog: MavlinkDataExtractor, dji: DjiDataExtractor };

// Plotly and Cesium are most of the app's code, so the first screen does not wait for them. Plotly
// downloads right after it: a log can then be plotted without a connection. Cesium, which needs one
// anyway (its workers, the models, the map), downloads when a log starts to load.
const importPlot = () => import("@/features/plot/components/Plotly.vue");
const importScene = () =>
    import("@/features/scene/components/CesiumViewer.vue");

const Plotly = defineAsyncComponent({
    loader: importPlot,
    delay: 0,
    loadingComponent: () => h(LoadingVeil, { label: "Loading the plot" }),
    errorComponent: () =>
        h(
            "p",
            { class: "nothing-shown", role: "alert" },
            "The plot could not be downloaded. Check the connection and show it again, or reload the page.",
        ),
});
const CesiumViewer = defineAsyncComponent({
    loader: () =>
        importScene().catch((error) => {
            store.mapError =
                "The 3D view could not be downloaded. Check the connection and show it again, or reload the page.";
            throw error;
        }),
    delay: 0,
    loadingComponent: () => h(LoadingVeil, { label: "Loading the 3D view" }),
});

export default {
    name: "Home",
    components: {
        Sidebar,
        Plotly,
        CesiumViewer,
        LoadingVeil,
        RcInputsViewer,
        ParamViewer,
        MessageViewer,
        DeviceIDViewer,
        AttitudeViewer,
        MagFitTool,
        EkfHelperTool,
    },
    data() {
        return {
            state: store,
            dataExtractor: null,
        };
    },
    computed: {
        mapOk() {
            return (
                this.state.flightModeChanges !== undefined &&
                this.state.currentTrajectory !== undefined &&
                this.state.currentTrajectory.length > 0 &&
                (Object.keys(this.state.timeAttitude).length > 0 ||
                    Object.keys(this.state.timeAttitudeQ).length > 0)
            );
        },
        // both views are hidden (and not about to open, see showMapIfAvailable)
        nothingShown() {
            const { processDone, plotOn, showMap, mapAvailable } = this.state;
            return (
                processDone &&
                !plotOn &&
                !showMap &&
                (mapAvailable || this.state.currentTrajectory.length === 0)
            );
        },
        setOfModes() {
            const set = [];
            if (!this.state.flightModeChanges) {
                return [];
            }
            for (const mode of this.state.flightModeChanges) {
                if (!set.includes(mode[1])) {
                    set.push(mode[1]);
                }
            }
            return set;
        },
    },
    watch: {
        // 0: a log starts to download or to be parsed
        "state.processPercentage"(percentage) {
            if (percentage === 0) {
                this.heldPlots.clear();
                this.download(importPlot);
                this.download(importScene);
            }
        },
        "state.showMap"(shown) {
            if (shown) {
                // after an error, showing it again tries again
                this.state.mapError = null;
            }
            this.$nextTick(() => this.$eventHub.$emit("force-resize-plotly"));
        },
    },
    created() {
        this.heldPlots = holdPlots(this.$eventHub);
        this.$eventHub.$on("messagesDoneLoading", this.extractFlightData);
        this.$eventHub.$on("cesium-time-changed", this.seekParams);
        this.$eventHub.$on("cesium-time-changed", this.rememberTime);
        this.$eventHub.$on("hoveredTime", this.rememberTime);
        window.addEventListener("beforeunload", this.warnOfPlots);
        this.state.messages = keepRaw({});
        this.state.timeAttitude = [];
        this.state.timeAttitudeQ = [];
        this.state.currentTrajectory = [];
        isOnline().then((a) => {
            this.state.isOnline = a;
        });
    },
    mounted() {
        // Safari has no requestIdleCallback
        const whenIdle = globalThis.requestIdleCallback ?? setTimeout;
        whenIdle(() => this.download(importPlot));
    },
    beforeUnmount() {
        this.heldPlots.stop();
        window.removeEventListener("beforeunload", this.warnOfPlots);
        this.$eventHub.$off("messagesDoneLoading", this.extractFlightData);
        this.$eventHub.$off("cesium-time-changed", this.seekParams);
        this.$eventHub.$off("cesium-time-changed", this.rememberTime);
        this.$eventHub.$off("hoveredTime", this.rememberTime);
    },
    methods: {
        // Ahead of the view that needs it. If it fails, the view tries again when it opens, and
        // says so.
        download(importView) {
            importView().catch((error) => console.warn(error));
        },
        // Closing or reloading the page loses the plots: the browser asks first. Inside another
        // page it is that page's business.
        warnOfPlots(event) {
            if (this.state.expressions.length > 0 && window === window.top) {
                event.preventDefault();
            }
        },
        extractFlightData() {
            // chosen per log: a page can load a tlog and later a DataFlash log
            this.dataExtractor =
                EXTRACTORS[this.state.logType] ?? DataflashDataExtractor;
            if (
                "FMTU" in this.state.messages &&
                this.state.messages.FMTU.length === 0
            ) {
                this.state.processStatus = "ERROR PARSING?";
            }
            // each step deletes the messages it no longer needs, so the order matters
            this.extractTimeline();
            this.extractVehicleAndParams();
            if (this.state.textMessages.length === 0) {
                this.state.textMessages =
                    this.dataExtractor.extractTextMessages(this.state.messages);
            }
            delete this.state.messages.MSG;

            if (this.state.cssColors.length === 0) {
                this.generateColorMMap();
            }
            this.extractAttitudeData();
            this.extractTrajectoryData();
            this.extractMetadata();
            delete this.state.messages.AHR2;
            delete this.state.messages.POS;
            delete this.state.messages.GPS;

            this.state.fences = this.dataExtractor.extractFences(
                this.state.messages,
            );

            this.state.processPercentage = 100;
            this.state.processDone = true;
            performance.mark("log-loaded"); // for test/bench

            // Starting Cesium blocks the page: let it paint the plot tab first
            setTimeout(this.showMapIfAvailable, 50);
        },

        // Only set showMap to true if it is available and was previously unavailable
        showMapIfAvailable() {
            if (!this.state.mapAvailable) {
                this.state.mapAvailable =
                    this.state.currentTrajectory.length > 0;
                if (this.state.mapAvailable) {
                    this.state.showMap = true;
                }
            }
        },

        extractTimeline() {
            if (this.state.flightModeChanges.length === 0) {
                this.state.flightModeChanges = keepRaw(
                    this.dataExtractor.extractFlightModes(this.state.messages),
                );
            }
            delete this.state.messages.MODE;

            if (this.state.events.length === 0) {
                this.state.events = this.dataExtractor.extractEvents(
                    this.state.messages,
                );
            }
            delete this.state.messages.STAT;
            delete this.state.messages.EV;

            if (this.state.mission.length === 0) {
                this.state.mission = this.dataExtractor.extractMission(
                    this.state.messages,
                );
            }
            delete this.state.messages.CMD;
        },

        // parameter values at the playback time
        // for the windows that open later: the events only tell the changes
        rememberTime(time) {
            this.state.cursorTime = time;
        },

        seekParams(time) {
            this.state.params?.seek(time);
        },

        extractVehicleAndParams() {
            const type = this.dataExtractor.extractVehicleType(
                this.state.messages,
            );
            if (this.state.params === undefined) {
                this.state.params = keepRaw(
                    this.dataExtractor.extractParams(this.state.messages),
                );
                if (this.state.params !== undefined) {
                    this.state.defaultParams =
                        this.dataExtractor.extractDefaultParams(
                            this.state.messages,
                        );
                }
            }
            this.state.vehicle = vehicleWithFrame(type, this.state.params);
        },

        extractAttitudeData() {
            this.state.attitudeSources =
                this.dataExtractor.extractAttitudeSources(this.state.messages);
            const { quaternions, eulers } = this.state.attitudeSources;
            if (quaternions.length > 0) {
                this.state.attitudeSource = quaternions[0];
                this.state.timeAttitudeQ = keepRaw(
                    this.dataExtractor.extractAttitudeQ(
                        this.state.messages,
                        quaternions[0],
                    ),
                );
            } else if (eulers.length > 0) {
                this.state.attitudeSource = eulers[0];
                this.state.timeAttitude = keepRaw(
                    this.dataExtractor.extractAttitude(
                        this.state.messages,
                        eulers[0],
                    ),
                );
            }
            const list = Object.keys(this.state.timeAttitude);
            this.state.lastTime = Number.parseInt(list[list.length - 1]);
        },

        extractTrajectoryData() {
            this.state.trajectorySources =
                this.dataExtractor.extractTrajectorySources(
                    this.state.messages,
                );
            if (this.state.trajectorySources.length === 0) {
                return;
            }
            const first = this.state.trajectorySources[0];
            this.state.trajectorySource = first;
            this.state.trajectories = keepRaw(
                this.dataExtractor.extractTrajectory(
                    this.state.messages,
                    first,
                ),
            );
            try {
                this.state.currentTrajectory = keepRaw(
                    this.state.trajectories[first].trajectory,
                );
                this.state.timeTrajectory = keepRaw(
                    this.state.trajectories[first].timeTrajectory,
                );
            } catch {
                console.log("unable to load trajectory");
            }
        },

        extractMetadata() {
            try {
                const gps = this.state.messages?.GPS?.time_boot_ms
                    ? this.state.messages.GPS
                    : this.state.messages["GPS[0]"];
                // tlog and DJI logs have no GPS time to extract here: their parser already
                // sent the start time with the metadata, so keep that one
                const startTime = this.dataExtractor.extractStartTime(gps);
                if (startTime !== undefined) {
                    this.state.metadata = { ...this.state.metadata, startTime };
                }
            } catch (error) {
                console.log("unable to load metadata");
                console.log(error);
            }
            // where the flight was (also without GPS messages): the plots show the local time there
            this.state.metadata = {
                ...this.state.metadata,
                timeZone: zoneOfFlight(this.state.currentTrajectory),
            };
            try {
                this.state.namedFloats =
                    this.dataExtractor.extractNamedValueFloatNames(
                        this.state.messages,
                    );
                console.log(this.state.namedFloats);
            } catch (error) {
                console.log("unable to load named floats");
                console.log(error);
            }
        },

        generateColorMMap() {
            // the 3D view and the plots color the flight modes with it
            this.state.cssColors = colormap({
                colormap: "hsv",
                nshades: Math.max(11, this.setOfModes.length),
                format: "rgbaString",
                alpha: 1,
            });
        },
    },
};
</script>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style scoped>
body {
    margin: 0;
    padding: 0;
}

.container-fluid {
    padding-left: 0;
    padding-right: 0;
}

/* <main> is a column outside a .row, which Bootstrap 5 does not pad; without the gutter the
   rows inside it would start 12px early, under the sidebar */
.row {
    --bs-gutter-x: 0;

    position: relative; /* for its loading veil */
}

div .col-12 {
    padding-left: 0;
    padding-right: 0;
}

i {
    margin: 10px;
}

i .dropdown {
    float: right;
}

/* beside the sidebar, whose width depends on the window too */
@media only screen and (max-width: 992px) {
    main {
        max-width: 100%;
        height: 93%;
        margin-top: 45px;
    }
}

@media only screen and (min-width: 991px) and (max-width: 1439px) {
    main {
        max-width: 73%;
        height: 100%;
    }
}

@media only screen and (min-width: 1440px) and (max-width: 2000px) {
    main {
        max-width: 80%;
        height: 100%;
    }
}

@media only screen and (min-width: 2000px) {
    main {
        max-width: 85%;
        height: 100%;
    }
}

.noPadding {
    padding-left: 4px;
    padding-right: 6px;
    max-height: 100%;
}

.nothing-shown {
    margin: auto;
    padding: 2rem;
    color: #a0a8b8;
    text-align: center;
}

.map-error-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: calc(100% - 20px); /* its margins */
    background-color: #1a1e24;
    color: #e0e6ed;
    text-align: center;
    padding: 2rem;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 5px;
    margin: 10px;
}

.map-error-container i {
    font-size: 3rem;
    color: #fc0;
    margin-bottom: 1rem;
}

.map-error-container h3 {
    margin-bottom: 0.5rem;
    color: #64e9ff;
}

.map-error-container p {
    max-width: 500px;
    margin-bottom: 1.5rem;
    color: #acb6c2;
}

.map-error-container button {
    height: 2rem;
    padding: 0 0.75rem;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 4px;
    background: #1a1e24;
    color: #fff;
    font-size: 0.8125rem;
    transition: background-color 0.15s ease;
}

.map-error-container button:hover {
    background: color-mix(in srgb, #1a1e24 92%, white);
}

.map-error-container button:active {
    background: #252b33;
}
</style>
<style>
/* links are white unless a rule says otherwise: Bootstrap reads its link colors from these */
#app {
    --bs-link-color-rgb: 255, 255, 255;
    --bs-link-hover-color-rgb: 255, 255, 255;
}

#app a {
    text-decoration: none;
}
</style>
