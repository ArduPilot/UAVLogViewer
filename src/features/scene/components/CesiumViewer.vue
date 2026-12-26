<template>
    <div id="wrapper">
        <div id="toolbar">
            <div class="infoPanel">
                <label
                    class="color-by"
                    title="Color the track by flight mode, by the rangefinder, or by any expression in the plot"
                >
                    Color by
                    <select v-model="selectedColorCoder" @change="updateColor">
                        <option
                            v-for="key in Object.keys(useableColorCoders)"
                            :key="key"
                            :value="key"
                        >
                            {{ colorCoderLabels[key] ?? key }}
                        </option>
                    </select>
                </label>
                <table>
                    <thead class="visually-hidden">
                        <tr>
                            <th scope="col">Legend</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="mode in colorCodeLegend" :key="mode.name">
                            <td class="mode" :style="{ color: mode.color }">
                                {{ mode.name }}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
        <!-- opened by the gear on Cesium's toolbar; under the toolbar, on the right -->
        <CesiumSettingsPanel
            class="settings-panel"
            :class="{ 'is-open': settingsOpen }"
        />
        <div id="cesiumContainer"></div>
        <div v-show="scaleBarLabel" id="distanceLegend">
            <div class="distanceLegendLabel">{{ scaleBarLabel }}</div>
            <div
                class="distanceLegendBar"
                :style="{ width: scaleBarWidth + 'px' }"
            ></div>
        </div>
    </div>
</template>

<script>
import {
    Color,
    Viewer,
    ImageryLayer,
    TileMapServiceImageryProvider,
    buildModuleUrl,
    PointPrimitiveCollection,
    Entity,
    ScreenSpaceEventHandler,
    ScreenSpaceEventType,
    Cartographic,
    sampleTerrainMostDetailed,
    HeadingPitchRange,
    Cartesian3,
    Cartesian2,
    BoundingSphere,
    TimeInterval,
    TimeIntervalCollection,
    EllipsoidGeodesic,
    defined,
    ColorBlendMode,
    NearFarScalar,
    ShaderSource,
    CallbackProperty,
} from "cesium";

import { keepRaw, store } from "@/shared/stores/index.js";
import { DataflashDataExtractor } from "@/features/loader/extractors/dataflashDataExtractor";
import { MavlinkDataExtractor } from "@/features/loader/extractors/mavlinkDataExtractor";
import { DjiDataExtractor } from "@/features/loader/extractors/djiDataExtractor";
import "cesium/Build/Cesium/Widgets/widgets.css";
import "@/features/scene/lib/sceneControls.css";
import CesiumSettingsPanel from "./CesiumSettingsPanel.vue";
import submarineModel from "@/assets/models/sub-bluerov.glb";
import quadPlusModel from "@/assets/models/quad-plus.glb";
import quadXModel from "@/assets/models/quad-x-iris.glb";
import hexacopterModel from "@/assets/models/hexa-x-pollux.glb";
import helicopterModel from "@/assets/models/heli-trex700.glb";
import copterModel from "@/assets/models/copter.glb";
import roverModel from "@/assets/models/rover-r1.glb";
import boatModel from "@/assets/models/boat-blueboat.glb";
import planeModel from "@/assets/models/plane.glb";
import quadPlaneModel from "@/assets/models/qplane-quad-x-doosan.glb";
import ColorCoderMode from "@/features/scene/lib/colorCoderMode.js";
import ColorCoderRange from "@/features/scene/lib/colorCoderRange.js";
import ColorCoderPlot from "@/features/scene/lib/colorCoderPlot.js";
import {
    sampledOrientation,
    sampledPosition,
} from "@/features/scene/lib/vehicleMotion.js";
import {
    NO_SKY_MAP,
    VehicleVisibility,
} from "@/features/scene/lib/vehicleVisibility.js";
import { bathymetryEntity } from "@/features/scene/lib/bathymetry.js";
import { fenceCeiling, fenceEntities } from "@/features/scene/lib/fences.js";
import { FlightClock } from "@/features/scene/lib/flightClock.js";
import { createImageryProviders } from "@/features/scene/lib/imageryProviders.js";
import {
    addMission,
    placedWaypoints,
    waypointPositions,
} from "@/features/scene/lib/mission.js";
import { modeGradient, zoomTimeline } from "@/features/scene/lib/timeline.js";
import { addToolbar, showFollowing } from "@/features/scene/lib/toolbar.js";
import {
    groupPointsByColor,
    linesPrimitive,
} from "@/features/scene/lib/trackLines.js";
import { loadTerrainProvider } from "@/features/scene/lib/terrainProvider.js";

// Quantized-mesh terrain (terrainProvider.js) + non-ion imagery: no Cesium ion token required.
// Terrain detail level that counts as real terrain data at a location (level 10 tiles are
// ~20 km wide). Regional tilesets only have coarse levels outside their area.
const MIN_TERRAIN_LEVEL = 10;
const colorCoderMode = new ColorCoderMode(store);

// the rest are drawn as a plane
const VEHICLE_MODELS = new Map([
    ["submarine", submarineModel],
    ["quadcopter+", quadPlusModel],
    ["quadcopterx", quadXModel],
    ["hexacopter", hexacopterModel],
    ["helicopter", helicopterModel],
    ["copter", copterModel],
    ["quadplane", quadPlaneModel],
    ["rover", roverModel],
    ["boat", boatModel],
]);

export default {
    name: "CesiumViewer",
    components: {
        CesiumSettingsPanel,
    },

    data() {
        return {
            state: store,
            lastEmitted: 0,
            colorCoder: null,
            selectedColorCoder: "Mode",
            scaleBarLabel: "",
            scaleBarWidth: 0,
            settingsOpen: false,
        };
    },
    computed: {
        // the log's rangefinder messages: RFND, or one RFND[n] for each rangefinder
        rangefinders() {
            const names = Object.keys(this.state.messageTypes);
            const instances = names.filter((name) =>
                /^RFND\[\d+\]$/.test(name),
            );
            return instances.length > 0
                ? instances
                : names.filter((name) => name === "RFND");
        },
        // the expressions have none: they show as they are
        colorCoderLabels() {
            const labels = { Mode: "Flight mode" };
            for (const message of this.rangefinders) {
                labels[message] =
                    this.rangefinders.length > 1
                        ? `Rangefinder ${message.slice(4)}`
                        : "Rangefinder";
            }
            return labels;
        },
        availableColorCoders() {
            const coders = { Mode: colorCoderMode };
            for (const message of this.rangefinders) {
                coders[message] = new ColorCoderRange(store, message);
            }
            for (const key in this.state.plotCache) {
                coders[key] = new ColorCoderPlot(store, key);
            }
            return coders;
        },
        useableColorCoders() {
            // check if requiredMessages for each color coder are present
            // iterates on key:value pais of this.availableColorCoders and filters them
            // based on the requiredMessages property
            const colorCoders = {};
            for (const [key, value] of Object.entries(
                this.availableColorCoders,
            )) {
                if (
                    value.requiredMessages.every((m) =>
                        Object.keys(this.state.messageTypes).includes(m),
                    )
                ) {
                    colorCoders[key] = value;
                }
            }
            return colorCoders;
        },

        colorCodeLegend() {
            return this.colorCoder?.getLegend() ?? [];
        },
        timeRange() {
            if (this.state.timeRange !== null) {
                return this.state.timeRange;
            }
            return undefined;
        },
        modelScale() {
            // The settings field is free text: ignore values that are not positive numbers
            const value = Number.parseFloat(this.state.modelScale);
            return Number.isNaN(value) || value <= 0 ? 1 : value;
        },
        heightOffset() {
            return Number.parseFloat(this.state.heightOffset);
        },
        cameraType() {
            return this.state.cameraType;
        },
        showTrajectory() {
            return this.state.showTrajectory;
        },
        showClickableTrajectory() {
            return this.state.showClickableTrajectory;
        },
        showWaypoints() {
            return this.state.showWaypoints;
        },
        showFences() {
            return this.state.showFences;
        },
        trajectorySource() {
            return this.state.trajectorySource;
        },
        comparisonTrajectories() {
            return this.state.comparisonTrajectories;
        },
        attitudeSource() {
            return this.state.attitudeSource;
        },
    },
    watch: {
        // hidden, it neither draws nor plays; shown, it goes on from the same moment
        "state.showMap"(shown) {
            if (!this.viewer) {
                return;
            }
            const { clock } = this.viewer;
            if (shown) {
                // the clock measures the time since its last tick: leave out the time hidden
                clock.tick();
                clock.shouldAnimate = this.playing;
            } else {
                this.playing = clock.shouldAnimate;
                clock.shouldAnimate = false;
            }
            this.viewer.useDefaultRenderLoop = shown;
            if (shown && this.trajectoryStale) {
                this.updateAndPlotTrajectory();
            }
            this.viewer.scene.requestRender();
        },
        // The model scale is read through CallbackProperty; just redraw (requestRenderMode)
        modelScale() {
            this.viewer.scene.requestRender();
        },
        heightOffset(offset) {
            const value = Number.parseFloat(offset);
            if (!Number.isNaN(value)) {
                this.updateAndPlotTrajectory();
                this.processTrajectory();
                this.addModel();
                this.plotComparisonTrajectories();
                this.viewer.scene.requestRender();
            }
        },
        // the expression that colors the track is no longer in the plot
        useableColorCoders(coders) {
            if (!(this.selectedColorCoder in coders)) {
                this.selectedColorCoder = "Mode";
                this.updateColor();
            }
        },
        colorCoder() {
            this.updateAndPlotTrajectory();
            this.processTrajectory();
            this.viewer.scene.requestRender();
        },
        timeRange(range) {
            // none with another log; and the plots can zoom before this view has its flight
            const [start, end] = range ?? [];
            if (end > start && this.flightClock.start !== undefined) {
                zoomTimeline(
                    this.viewer.timeline,
                    this.flightClock.toTime(start),
                    this.flightClock.toTime(end),
                );
            }
        },
        cameraType() {
            this.changeCamera();
            showFollowing(this.cameraType === "follow");
        },
        showTrajectory() {
            this.updateAndPlotTrajectory();
            this.plotComparisonTrajectories();
        },
        showClickableTrajectory() {
            this.updateVisibility();
        },
        showWaypoints() {
            this.updateVisibility();
        },
        "state.fences"() {
            // Fences are extracted asynchronously and may be populated after this
            // component has already run its initial setup (timing differs per browser),
            // so re-plot whenever the fence list changes.
            if (this.viewer != null) {
                this.plotFences(this.state.fences);
            }
        },
        trajectorySource() {
            this.loadTrajectory(this.state.trajectorySource);
        },
        comparisonTrajectories: {
            handler() {
                this.plotComparisonTrajectories();
            },
            deep: true,
        },
        attitudeSource() {
            this.loadAttitude(this.state.attitudeSource);
        },
    },
    created() {
        this.updateShader();
        // The objects declared here are not watched by Vue
        this.viewer = null; // Cesium viewer instance
        this.model = null; // Vehicle model
        this.vehicleVisibility = null; // lighting and outline of the vehicle
        this.flightClock = new FlightClock();
        this.playing = false; // whether the clock ran when the view was hidden
        this.waypoints = null; // Autopilot Waypoints
        this.trajectory = null; // GPS trajectory (in degrees)
        this.fences = []; // Geo-fence entities
        this.correctedTrajectory = []; // GPS trajectory (Cartographic array)
        this.globeOpacityInterval = null;
        this.tornDown = false; // set when the component is destroyed (async setup checks it)

        // Link time with plot updates
        this.$eventHub.$on("hoveredTime", this.showAttitude);
        // This fires up the loading spinner
        this.state.mapLoading = true;
        this.state.mapError = null;
    },
    beforeUnmount() {
        // asyncSetup/setup2 may still be waiting for terrain or tiles: let them stop
        this.tornDown = true;
        // they return early without clearing the loading spinner
        this.state.mapLoading = false;
        // remove only this component's listeners (plots and widgets listen to hoveredTime too)
        this.$eventHub.$off("hoveredTime", this.showAttitude);
        document.removeEventListener("setzoom", this.onTimelineZoom);
        clearInterval(this.globeOpacityInterval);
        // free the WebGL context (browsers only allow a few at a time)
        if (this.viewer && !this.viewer.isDestroyed()) {
            this.vehicleVisibility?.destroy();
            this.viewer.destroy();
        }
        this.viewer = null;
    },
    mounted() {
        this.asyncSetup();
    },
    methods: {
        async asyncSetup() {
            try {
                if (this.viewer == null) {
                    this.viewer = this.createViewer(this.state.isOnline);
                    if (this.state.vehicle !== "boat") {
                        const terrainProvider = await loadTerrainProvider(
                            this.state.isOnline,
                        );
                        if (this.tornDown) {
                            return;
                        }
                        this.viewer.terrainProvider = terrainProvider;
                    }
                    // Cesium's frame time counter: for working on the 3D view, not for users
                    this.viewer.scene.debugShowFramesPerSecond =
                        import.meta.env.DEV;

                    this.viewer.scene.postProcessStages.ambientOcclusion.enabled = false;
                    this.viewer.scene.postProcessStages.bloom.enabled = false;
                    this.clickableTrajectory = this.viewer.scene.primitives.add(
                        new PointPrimitiveCollection(),
                    );
                    this.trajectory = this.viewer.entities.add(new Entity());
                    this.trajectoryUpdateTimeout = null;
                    this.viewer.scene.globe.enableLighting = true;
                    this.vehicleVisibility = new VehicleVisibility(
                        this.viewer,
                        () => this.model,
                    );
                    this.viewer.scene.postRender.addEventListener(
                        this.onFrameUpdate,
                    );
                    this.viewer.camera.moveEnd.addEventListener(
                        this.updateScaleBar,
                    );
                    this.viewer.scene.morphComplete.addEventListener(() => {
                        this.viewer.zoomTo(this.viewer.entities);
                    });
                    this.viewer.animation.viewModel.setShuttleRingTicks([
                        0.1, 0.25, 0.5, 0.75, 1, 2, 5, 10, 15,
                    ]);
                    this.viewer.scene.globe.depthTestAgainstTerrain = true;
                    this.viewer.shadowMap.maximumDistance = 10000;
                    this.viewer.shadowMap.softShadows = true;
                    this.viewer.shadowMap.size = 4096;
                    this.viewer.animation.viewModel.dateFormatter = (time) =>
                        this.flightClock.dateLabel(time);
                    this.viewer.animation.viewModel.timeFormatter = (time) =>
                        this.flightClock.timeLabel(time);
                    this.viewer.timeline.makeLabel = (time) =>
                        this.flightClock.dateTimeLabel(time);
                    // Attach hover handler
                    const handler = new ScreenSpaceEventHandler(
                        this.viewer.scene.canvas,
                    );
                    handler.setInputAction(
                        this.onMove,
                        ScreenSpaceEventType.MOUSE_MOVE,
                    );
                    handler.setInputAction(
                        this.onLeftDown,
                        ScreenSpaceEventType.LEFT_DOWN,
                    );
                    handler.setInputAction(
                        this.onClick,
                        ScreenSpaceEventType.LEFT_CLICK,
                    );
                    handler.setInputAction(
                        this.onLeftUp,
                        ScreenSpaceEventType.LEFT_UP,
                    );
                    // Saving the camera in the URL is off until it can be restored (https://github.com/igoutta/UAVLogViewer/issues/2)
                    // this.viewer.camera.moveEnd.addEventListener(this.onCameraUpdate)

                    this.viewer.scene.globe.translucency.frontFaceAlphaByDistance =
                        new NearFarScalar(50, 0.4, 150, 1);
                    this.viewer.scene.globe.translucency.enabled = true;
                    this.viewer.scene.screenSpaceCameraController.enableCollisionDetection = false;
                    this.viewer.scene.globe.undergroundColor =
                        Color.MIDNIGHTBLUE;
                    this.viewer.scene.globe.undergroundColorAlphaByDistance.near = 2;
                    this.viewer.scene.globe.undergroundColorAlphaByDistance.far = 10;
                    this.viewer.scene.globe.undergroundColorAlphaByDistance.nearValue = 0.2;
                    this.viewer.scene.globe.undergroundColorAlphaByDistance.farValue = 1;
                }
                this.addToolbarButtons();

                for (const pos of this.state.currentTrajectory) {
                    this.correctedTrajectory.push(
                        Cartographic.fromDegrees(pos[0], pos[1], pos[2]),
                    );
                }

                this.terrainSampled = false;
                if (
                    this.state.vehicle !== "boat" &&
                    this.viewer.terrainProvider.availability &&
                    this.correctedTrajectory.length > 0
                ) {
                    const promise = sampleTerrainMostDetailed(
                        this.viewer.terrainProvider,
                        this.correctedTrajectory,
                    );
                    promise
                        .then(async (result) => {
                            this.terrainSampled = true;
                            await this.setup2(result);
                        })
                        .catch(() => this.setup2(this.correctedTrajectory));
                } else {
                    this.setup2(this.correctedTrajectory);
                }
            } catch (e) {
                console.error("Error in Cesium asyncSetup:", e);
                this.state.mapLoading = false;
                this.state.mapError =
                    "Failed to initialize 3D map: " +
                    (e.message || "Unknown error");
            }
        },
        updateShader() {
            ShaderSource._czmBuiltinsAndUniforms.czm_translateRelativeToEye =
                ShaderSource._czmBuiltinsAndUniforms.czm_translateRelativeToEye.replace(
                    "low - czm_encodedCameraPositionMCLow;",
                    "(low - czm_encodedCameraPositionMCLow) * (1.0 + czm_epsilon7);",
                );
        },
        async updateColor() {
            const newCoder = this.availableColorCoders[this.selectedColorCoder];
            await this.waitForMessages(newCoder.requiredMessages);
            this.colorCoder = keepRaw(newCoder);
        },
        createViewer(online) {
            if (online) {
                console.log("creating online viewer");
                const imageryProviders = createImageryProviders();
                return new Viewer("cesiumContainer", {
                    homeButton: false,
                    geocoder: false,
                    timeline: true,
                    animation: true,
                    requestRenderMode: true,
                    shouldAnimate: false,
                    scene3DOnly: false,
                    selectionIndicator: false,
                    shadows: true,
                    // No ion: custom keyless imagery list, and an empty terrain list so
                    // the base layer picker can't fall back to ion's Cesium World Terrain.
                    imageryProviderViewModels: imageryProviders,
                    selectedImageryProviderViewModel: imageryProviders[0],
                    terrainProviderViewModels: [],
                    orderIndependentTranslucency: false,
                    useBrowserRecommendedResolution: false,
                });
            }
            console.log("creating offline viewer");
            return new Viewer("cesiumContainer", {
                homeButton: false,
                timeline: true,
                animation: true,
                requestRenderMode: true,
                shouldAnimate: false,
                scene3DOnly: false,
                selectionIndicator: false,
                shadows: true,
                orderIndependentTranslucency: false,
                baseLayerPicker: false,
                // low-resolution world imagery bundled with Cesium (dist/Assets), no network
                baseLayer: ImageryLayer.fromProviderAsync(
                    TileMapServiceImageryProvider.fromUrl(
                        buildModuleUrl("Assets/Textures/NaturalEarthII"),
                    ),
                ),
                geocoder: false,
                useBrowserRecommendedResolution: false,
            });
        },

        // Resolve once the globe has no tiles left to load (or after timeoutMs, so a slow
        // or failing tile server never blocks the UI). Never rejects.
        waitForCesiumReady(timeoutMs = 10000) {
            const scene = this.viewer.scene;
            const globe = scene.globe;
            return new Promise((resolve) => {
                if (globe.tilesLoaded) {
                    resolve();
                    return;
                }
                let removeListener = null;
                const timer = setTimeout(() => {
                    console.warn(
                        "Cesium tiles still loading after timeout, continuing",
                    );
                    removeListener?.();
                    resolve();
                }, timeoutMs);
                // tileLoadProgressEvent reports the tile load queue length; 0 means done
                removeListener = globe.tileLoadProgressEvent.addEventListener(
                    (queued) => {
                        if (queued === 0 && globe.tilesLoaded) {
                            clearTimeout(timer);
                            removeListener();
                            resolve();
                        }
                    },
                );
                scene.requestRender();
            });
        },
        // Most detailed terrain level available at a position, -1 when there is no terrain tile
        terrainLevelAt(cartographic) {
            const availability = this.viewer.terrainProvider.availability;
            return availability === undefined
                ? -1
                : availability.computeMaximumLevelAtPosition(cartographic);
        },
        async setup2(updatedPositions) {
            if (this.tornDown) {
                return;
            }
            try {
                /*
                 * Second step of setup, happens after the height of the starting point has been returned by Cesium
                 * */
                if (!updatedPositions || updatedPositions.length === 0) {
                    throw new Error(
                        "No GPS trajectory available in this log file.",
                    );
                }
                // Terrain height sampled per trajectory point (same order as the points);
                // processTrajectory uses it to clamp the rendered track to the ground.
                this.terrainHeights = updatedPositions.map((p) => p.height);
                this.state.trajectorySource = this.state.trajectorySources[0];
                this.loadTrajectory(this.state.trajectorySource);
                // Trajectory altitude is absolute AMSL (orthometric); our self-hosted terrain is
                // raw SRTM (also orthometric), so Cesium renders both with the same geoid offset
                // and the vehicle sits at the right height above the visible ground. No terrain
                // offset is added. (This would be wrong against ellipsoidal terrain, e.g. ion.)
                this.state.heightOffset = 0;
                const takeoffLevel = this.terrainLevelAt(
                    this.correctedTrajectory[0],
                );
                if (takeoffLevel < MIN_TERRAIN_LEVEL) {
                    // No terrain data here (offline without a tileset, or outside its area): the
                    // ground is the flat globe or a coarse level, so absolute heights would float.
                    // Put the takeoff on the visible ground instead (adjustable in the settings).
                    // Without any terrain tile the sampler leaves the height unchanged, so the
                    // visible ground is the ellipsoid (0).
                    const ground =
                        this.terrainSampled && takeoffLevel >= 0
                            ? updatedPositions[0].height
                            : 0;
                    // to the centimetre: the settings field shows it
                    this.state.heightOffset =
                        Math.round(
                            (ground - this.state.currentTrajectory[0][2]) * 100,
                        ) / 100;
                    this.terrainHeights = null;
                }
                this.processTrajectory(this.state.currentTrajectory);
                this.addModel();
                this.updateAndPlotTrajectory();
                this.plotComparisonTrajectories();
                this.plotMission(this.state.mission);
                if (this.tornDown) {
                    return;
                }
                this.plotFences(this.state.fences);
                document.addEventListener("setzoom", this.onTimelineZoom);

                try {
                    await this.waitForCesiumReady();
                } catch (e) {
                    console.warn(
                        "Cesium loading timeout, continuing anyway",
                        e,
                    );
                } finally {
                    this.state.mapLoading = false;
                }
                if (this.tornDown) {
                    return;
                }
                // Default to a framed top-down view of the flight (not vehicle-follow, which
                // frames a point and ends up too wide to find the flight). Follow is available
                // via the centre-vehicle button.
                this.state.cameraType = "free";
                this.changeCamera();
                setTimeout(this.updateTimelineColors, 500);
                this.globeOpacityInterval = setInterval(
                    this.updateGlobeOpacity,
                    1000,
                );
                setTimeout(() => {
                    this.fitTrajectoryBounds();
                }, 1000);
            } catch (e) {
                console.error("Error in Cesium setup2:", e);
                this.state.mapLoading = false;
                this.state.mapError =
                    e.message || "Unknown error during map processing";
            }
        },
        async waitForMessages(messages) {
            for (const message of messages) {
                this.$eventHub.$emit("loadType", message);
            }
            let interval;
            let counter = 0;
            return new Promise((resolve, reject) => {
                interval = setInterval(() => {
                    for (const message of messages) {
                        if (!this.state.messages[message]) {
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
                    console.log("resolved for " + messages);
                    resolve();
                }, 300);
            });
        },
        updateGlobeOpacity() {
            if (!this.viewer) {
                return;
            }
            /*
            Makes the Globe transparent when the vehicle is underground/underwater. Called every 1 second
            */
            if (!this.viewer.clock.currentTime) {
                console.log("no time");
                return;
            }
            const cartesian = this.model.position.getValue(
                this.viewer.clock.currentTime,
            );
            if (!cartesian) {
                return;
            }
            const position = Cartographic.fromCartesian(cartesian);
            const height = position.height;

            const update = function (updatedPositions) {
                const altitude = height - updatedPositions[0].height;
                const globe = this.viewer.scene.globe;
                if (altitude < 0) {
                    globe.showGroundAtmosphere = true;
                    globe.translucency.enabled = true;
                } else {
                    globe.translucency.enabled = false;
                }
            }.bind(this);

            if (this.state.vehicle === "boat") {
                update([position]);
                console.log("skipping sample");
            } else {
                const promise = sampleTerrainMostDetailed(
                    this.viewer.terrainProvider,
                    [position],
                );
                promise.then(update).catch(() => {});
            }
        },
        addToolbarButtons() {
            addToolbar(this.viewer, {
                drawBathymetry: () => {
                    this.plotBathymetry()
                        .catch((e) =>
                            console.warn(
                                "Could not plot bathymetry:",
                                e.message,
                            ),
                        )
                        .finally(() => this.viewer.scene.requestRender());
                },
                toggleFollow: () => {
                    this.state.cameraType =
                        this.cameraType === "follow" ? "free" : "follow";
                },
                fitFlight: () => {
                    this.state.cameraType = "free";
                    this.changeCamera();
                    this.fitTrajectoryBounds();
                },
                toggleSettings: () => {
                    this.settingsOpen = !this.settingsOpen;
                },
                closeSettings: () => {
                    this.settingsOpen = false;
                },
                close: () => {
                    this.state.showMap = false;
                },
            });
            showFollowing(this.cameraType === "follow");
        },
        onCameraUpdate() {
            const query = { ...this.$route.query };
            const cam = this.viewer.camera;
            query.cam = [
                cam.position.x.toFixed(2),
                cam.position.y.toFixed(2),
                cam.position.z.toFixed(2),
                cam.direction.x.toFixed(2),
                cam.direction.y.toFixed(2),
                cam.direction.z.toFixed(2),
                cam.up.x.toFixed(2),
                cam.up.y.toFixed(2),
                cam.up.z.toFixed(2),
                this.cameraType,
            ].join(",");
            this.$router.push({ query });
        },

        // the real sun needs the log's absolute time and the flight's position
        applyLighting() {
            this.vehicleVisibility?.setRealLighting(
                this.flightClock.hasLogTime && this.flightClock.zone !== null,
            );
        },

        mouseIsOnPoint(point) {
            // Checks if there is a trajectory point under the coordinate "point"
            const pickedObjects = this.viewer.scene.drillPick(point);
            if (!defined(pickedObjects)) return false;

            for (const entity of pickedObjects) {
                const time = entity.id?.time;
                if (time !== undefined && time !== null) {
                    this.lastHoveredTime = time;
                    return true;
                }
            }
            return false;
        },
        changeCamera() {
            this.viewer.trackedEntity =
                this.cameraType === "follow" ? this.model : undefined;
        },
        fitTrajectoryBounds() {
            if (!this.viewer) {
                return;
            }
            // Frame the flight so it fills ~2/3 of the view, never zooming tighter than a ~100 m
            // view (so a hover/stationary flight stays visible). Use a 3D bounding sphere of the
            // actual track positions so the view accounts for terrain elevation (framing a 2D
            // rectangle puts the camera at ellipsoid height 0 and ends up below high terrain).
            if (!this.points || this.points.length === 0) {
                this.viewer.flyTo(this.viewer.entities);
                return;
            }
            const cartesians = [];
            for (const p of this.points) {
                if (
                    Number.isFinite(p[0]) &&
                    Number.isFinite(p[1]) &&
                    Number.isFinite(p[2])
                ) {
                    // where it is drawn, altitude offset included
                    cartesians.push(this.pointToCartesian(p));
                }
            }
            if (cartesians.length === 0) {
                return;
            }
            const sphere = BoundingSphere.fromPoints(cartesians);
            // x1.5 -> flight fills ~2/3 of the view; floor radius 50 m -> view never under ~100 m
            sphere.radius = Math.max(sphere.radius * 1.5, 50);
            this.viewer.camera.flyToBoundingSphere(sphere, { duration: 1.5 });
        },
        updateScaleBar() {
            // Traditional map scale bar (bottom-right): measure the ground distance spanned by
            // one pixel at the bottom-centre of the view and pick a round value for the bar.
            if (!this.viewer) {
                return;
            }
            const scene = this.viewer.scene;
            const width = scene.canvas.clientWidth;
            const height = scene.canvas.clientHeight;
            const globe = scene.globe;
            const left = scene.camera.getPickRay(
                new Cartesian2(Math.trunc(width / 2), height - 1),
            );
            const right = scene.camera.getPickRay(
                new Cartesian2(1 + Math.trunc(width / 2), height - 1),
            );
            const leftPos = left && globe.pick(left, scene);
            const rightPos = right && globe.pick(right, scene);
            if (!defined(leftPos) || !defined(rightPos)) {
                this.scaleBarLabel = "";
                return;
            }
            const lc = globe.ellipsoid.cartesianToCartographic(leftPos);
            const rc = globe.ellipsoid.cartesianToCartographic(rightPos);
            this._geodesic = this._geodesic || new EllipsoidGeodesic();
            this._geodesic.setEndPoints(lc, rc);
            const pixelDistance = this._geodesic.surfaceDistance;
            if (!Number.isFinite(pixelDistance) || pixelDistance <= 0) {
                this.scaleBarLabel = "";
                return;
            }
            const steps = [
                1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 300, 500, 1000, 2000,
                3000, 5000, 10000, 20000, 30000, 50000, 100000, 200000, 300000,
                500000, 1000000, 2000000, 5000000,
            ];
            const maxBarPx = 120;
            let distance;
            for (let i = steps.length - 1; i >= 0; i--) {
                if (steps[i] / pixelDistance < maxBarPx) {
                    distance = steps[i];
                    break;
                }
            }
            if (distance === undefined) {
                this.scaleBarLabel = "";
                return;
            }
            this.scaleBarWidth = Math.round(distance / pixelDistance);
            this.scaleBarLabel =
                distance >= 1000 ? distance / 1000 + " km" : distance + " m";
        },
        updateTimelineColors() {
            if (!this.viewer) {
                return;
            }
            const gradient = modeGradient(
                this.state.flightModeChanges,
                this.getModeColor,
                ...this.shownRange(),
            );
            if (gradient !== null) {
                this.viewer.container.querySelector(
                    ".cesium-timeline-bar",
                ).style.background = gradient;
            }
        },
        // the log times at the ends of the timeline
        shownRange() {
            const { shownStart, shownStop } = this.flightClock;
            return [
                this.flightClock.toMs(shownStart),
                this.flightClock.toMs(shownStop),
            ];
        },
        onTimelineZoom(event) {
            this.flightClock.show(event.startJulian, event.endJulian);
            // Cesium also tells this when the timeline gets its flight: that is no zoom
            if (this.state.timeRange || !this.flightClock.showsAll) {
                this.state.timeRange = this.shownRange();
            }
            this.updateTimelineColors();

            // the track once, when the zoom stops
            clearTimeout(this.trajectoryUpdateTimeout);
            this.trajectoryUpdateTimeout = setTimeout(
                this.updateAndPlotTrajectory,
                500,
            );
        },

        onLeftDown(movement) {
            if (this.mouseIsOnPoint(movement.position)) {
                this.isDragging = true;
                this.viewer.scene.screenSpaceCameraController.enableInputs = false;
            }
        },

        onLeftUp() {
            this.isDragging = false;
            this.viewer.container.style.cursor = "default";
            this.viewer.scene.screenSpaceCameraController.enableInputs = true;
        },

        goToHoveredPoint() {
            this.$eventHub.$emit("cesium-time-changed", this.lastHoveredTime);
            this.viewer.clock.currentTime = this.flightClock.toTime(
                this.lastHoveredTime,
            );
        },

        onClick(movement) {
            if (this.mouseIsOnPoint(movement.position)) {
                this.goToHoveredPoint();
            }
            this.onLeftUp();
        },

        onMove(movement) {
            if (this.showClickableTrajectory) {
                if (this.isDragging) {
                    if (this.mouseIsOnPoint(movement.endPosition)) {
                        this.goToHoveredPoint();
                    }
                } else if (this.mouseIsOnPoint(movement.endPosition)) {
                    this.viewer.container.style.cursor = "pointer";
                } else {
                    this.viewer.container.style.cursor = "default";
                }
            }
        },

        // plots and windows follow the time of the 3D view, in log ms
        onFrameUpdate() {
            const { clock } = this.viewer;
            if (this.flightClock.start === undefined) {
                return;
            }
            const time = this.flightClock.toMs(clock.currentTime);
            if (time === this.lastEmitted) {
                return;
            }
            this.lastEmitted = time;
            this.$eventHub.$emit("cesium-time-changed", time);
            this.flightClock.keepInView(clock);
        },

        showAttitude(time) {
            this.viewer.scene.requestRender();
            this.viewer.clock.currentTime = this.flightClock.toTime(time);
        },

        processTrajectory() {
            this.correctedTrajectory = [];
            this.points =
                this.state.trajectories[this.state.trajectorySource].trajectory;
            // Clamp the rendered track to the terrain surface so it never disappears below the
            // opaque ground (pre-GPS-lock samples whose AMSL is under the local terrain). Terrain
            // heights were sampled per point in setup2; points above terrain keep their true AMSL.
            // Done here (not just setup2) because loadTrajectory re-extracts points asynchronously.
            // Submarines operate below the surface, so their true track is legitimately under the
            // terrain/water datum; clamping would flatten the whole dive onto the ground.
            if (
                this.state.vehicle !== "submarine" &&
                this.terrainHeights &&
                this.terrainHeights.length === this.points.length
            ) {
                for (let i = 0; i < this.points.length; i++) {
                    if (this.terrainHeights[i] > this.points[i][2]) {
                        this.points[i][2] = this.terrainHeights[i];
                    }
                }
            }
            for (const pos of this.points) {
                this.correctedTrajectory.push(
                    Cartographic.fromDegrees(pos[0], pos[1], pos[2]),
                );
            }
            // A zoom made before (in the plots, for example) stays. Without one the plots are left with
            // all their data: the flight here only begins with the first position.
            const zoomed = this.flightClock.showsAll
                ? null
                : this.state.timeRange;
            this.flightClock.setFlight(this.points, this.state.metadata);
            if (zoomed) {
                this.flightClock.show(...zoomed.map(this.flightClock.toTime));
            }
            this.applyLighting();
            this.flightClock.play(this.viewer.clock);
            this.viewer.timeline.zoomTo(
                this.flightClock.shownStart,
                this.flightClock.shownStop,
            );
            // clean entities
            if (this.clickableTrajectory !== null) {
                this.clickableTrajectory.removeAll();
            }
            this.sampledPos = this.vehiclePosition();
            if (this.model !== null) {
                this.model.position = this.sampledPos;
            }
        },
        waitForBathymetryMessages(timeoutMs = 9000) {
            for (const message of ["RFND", "POS"]) {
                this.$eventHub.$emit("loadType", message);
            }
            const ready = () =>
                (this.state.messages.RFND || this.state.messages["RFND[0]"]) &&
                this.state.messages.POS;
            const deadline = Date.now() + timeoutMs;
            return new Promise((resolve, reject) => {
                const check = () => {
                    if (ready()) {
                        resolve();
                    } else if (Date.now() > deadline) {
                        reject(
                            new Error("Bathymetry needs RFND and POS messages"),
                        );
                    } else {
                        setTimeout(check, 100);
                    }
                };
                check();
            });
        },
        async plotBathymetry() {
            await this.waitForBathymetryMessages();
            const entity = bathymetryEntity(
                this.state.messages.RFND || this.state.messages["RFND[0]"],
                this.state.messages.POS,
            );
            if (entity === null) {
                return;
            }
            this.viewer.entities.add(entity);
            this.viewer.scene.requestRender();
        },
        pointToCartesian(point) {
            return Cartesian3.fromDegrees(
                point[0],
                point[1],
                this.state.vehicle === "boat"
                    ? 0
                    : point[2] + this.heightOffset,
            );
        },
        // the same for the drawn track: a boat's is a little above the sea, to be seen
        trackPointToCartesian(point) {
            return this.state.vehicle === "boat"
                ? Cartesian3.fromDegrees(point[0], point[1], 0.1)
                : this.pointToCartesian(point);
        },
        vehiclePosition() {
            return sampledPosition(
                this.points,
                this.pointToCartesian,
                this.flightClock.toTime,
            );
        },
        createModelEntity(positionProp, orientationProp, outline = {}) {
            return this.viewer.entities.add({
                availability: new TimeIntervalCollection([
                    new TimeInterval({
                        start: this.flightClock.start,
                        stop: this.flightClock.stop,
                    }),
                ]),
                position: positionProp,
                orientation: orientationProp,
                model: {
                    uri: this.getVehicleModel(),
                    minimumPixelSize: 15,
                    scale: new CallbackProperty(() => this.modelScale, false),
                    environmentMapOptions: NO_SKY_MAP,
                    ...outline,
                },
                viewFrom: new Cartesian3(5, 0, 3),
            });
        },
        async addModel() {
            if (this.model) {
                this.viewer.entities.remove(this.model);
            }
            this.sampledPos = this.vehiclePosition();
            // Reused by the comparison-trajectory vehicles (position differs, orientation shared).
            this.sampledOrientation = sampledOrientation({
                quaternions: this.state.timeAttitudeQ,
                eulers: this.state.timeAttitude,
                points: this.points,
                position: this.sampledPos,
                toPosition: this.pointToCartesian,
                toTime: this.flightClock.toTime,
            });
            this.model = this.createModelEntity(
                this.sampledPos,
                this.sampledOrientation,
                this.vehicleVisibility.outline,
            );
            this.changeCamera();

            if (this.state.vehicle === "boat") {
                setTimeout(() => {
                    this.viewer
                        .flyTo(this.model, {
                            offset: new HeadingPitchRange(0, -0.5, 100),
                        })
                        .then(() => this.changeCamera());
                }, 3000);
            }
        },
        getPointsInTimeRange(startTimeMs, endTimeMs) {
            const pointsInRange = [];
            for (const pos of this.points) {
                if (pos[3] >= startTimeMs && pos[3] <= endTimeMs) {
                    pointsInRange.push({
                        position: this.trackPointToCartesian(pos),
                        time: pos[3],
                        color: this.getModeColor(pos[3]),
                    });
                }
            }
            return pointsInRange;
        },

        // null: nothing to draw
        updateTrajectoryPrimitive(primitive) {
            // Remove the previous primitive, if any
            if (this.trajectoryPrimitive) {
                this.viewer.scene.primitives.remove(this.trajectoryPrimitive);
            }
            if (this.showTrajectory && primitive) {
                this.trajectoryPrimitive = primitive;
                this.viewer.scene.primitives.add(primitive);
                this.viewer.scene.primitives.raiseToTop(primitive);
            }
            this.viewer.scene.requestRender();
        },
        async updateAndPlotTrajectory() {
            if (!this.viewer) {
                return;
            }
            // Make sure there is a color coder
            if (!this.colorCoder) {
                this.colorCoder =
                    this.availableColorCoders[this.selectedColorCoder];
            }
            // hidden, the zooms of the plots do not wait for it: once it is shown
            this.trajectoryStale = !this.state.showMap;
            if (this.trajectoryStale) {
                return;
            }
            // Time range visible on the timeline
            const points = this.getPointsInTimeRange(...this.shownRange());
            this.updateTrajectoryPrimitive(
                linesPrimitive(groupPointsByColor(points)),
            );
        },

        plotMission(mission) {
            const waypoints = placedWaypoints(mission);
            // not awaited: the 3D view does not wait for the terrain under the mission
            this.groundPoints(waypointPositions(waypoints)).then((ground) => {
                if (this.tornDown) {
                    return;
                }
                this.waypoints = addMission(
                    this.viewer.entities,
                    waypoints,
                    ground,
                    this.heightOffset,
                );
            });
        },
        // The points with their terrain height (boats stay at sea level)
        async groundPoints(points) {
            if (this.state.vehicle === "boat") {
                return points;
            }
            try {
                return await sampleTerrainMostDetailed(
                    this.viewer.terrainProvider,
                    points,
                    true,
                );
            } catch {
                return points;
            }
        },
        async plotFences(fencesList) {
            // Remove any previously plotted fences so re-plotting (e.g. when state.fences
            // is populated after this component has already run setup) doesn't leave
            // orphaned entities behind.
            for (const f of this.fences ?? []) {
                this.viewer.entities.remove(f);
            }
            this.fences = [];

            const entities = await fenceEntities(
                fencesList,
                fenceCeiling(this.state.params),
                this.groundPoints,
            );
            if (this.tornDown || entities.length === 0) {
                return;
            }
            // added to the list: another call may have filled it meanwhile
            for (const entity of entities) {
                this.fences.push(this.viewer.entities.add(entity));
            }
            this.viewer.scene.requestRender();
        },

        getModeColor(time) {
            if (this.colorCoder === undefined) {
                return new Color(1, 1, 1, 1);
            }
            return this.colorCoder.getColor(time);
        },
        updateVisibility() {
            this.waypoints.show = this.showWaypoints;
            this.trajectory.show = this.showTrajectory;
            this.fences.show = this.showFences;

            const len = this.clickableTrajectory.length;
            for (let i = 0; i < len; ++i) {
                this.clickableTrajectory.get(i).show =
                    this.showClickableTrajectory;
            }
            this.viewer.scene.requestRender();
        },
        getVehicleModel() {
            return VEHICLE_MODELS.get(this.state.vehicle) ?? planeModel;
        },
        getDataExtractor() {
            if (this.state.logType === "tlog") {
                return MavlinkDataExtractor;
            } else if (this.state.logType === "dji") {
                return DjiDataExtractor;
            }
            return DataflashDataExtractor;
        },
        loadTrajectory(source) {
            this.waitForMessages([source]).then(() => {
                // the 3D view may have been closed while the messages loaded
                if (this.tornDown) {
                    return;
                }
                const dataExtractor = this.getDataExtractor();
                this.state.trajectories = keepRaw(
                    dataExtractor.extractTrajectory(
                        this.state.messages,
                        source,
                    ),
                );
                this.processTrajectory();
            });
        },
        removeComparisonTrajectories() {
            for (const primitive of this.comparisonPrimitives ?? []) {
                this.viewer.scene.primitives.remove(primitive);
            }
            this.comparisonPrimitives = [];
            for (const model of this.comparisonModels ?? []) {
                this.viewer.entities.remove(model);
            }
            this.comparisonModels = [];
        },
        // the points of a source to compare with, or null without a track to draw
        async comparisonPoints(source) {
            try {
                await this.waitForMessages([source]);
            } catch (e) {
                console.warn(
                    "comparison trajectory source unavailable:",
                    source,
                    e,
                );
                return null;
            }
            const points = this.getDataExtractor().extractTrajectory(
                this.state.messages,
                source,
            )[source]?.trajectory;
            return points?.length > 1 ? points : null;
        },
        addComparisonTrajectory(points, color) {
            const positions = points.map((point) =>
                this.trackPointToCartesian(point),
            );
            const primitive = linesPrimitive([{ positions, color }]);
            this.viewer.scene.primitives.add(primitive);
            this.comparisonPrimitives.push(primitive);

            // Vehicle that flies the comparison track on the shared clock, tinted with the
            // source's color so it can be told apart from the primary vehicle. Lets you read
            // each source's position at the same instant in time.
            if (this.flightClock.start !== undefined) {
                const comparisonModel = this.viewer.entities.add({
                    availability: new TimeIntervalCollection([
                        new TimeInterval({
                            start: this.flightClock.start,
                            stop: this.flightClock.stop,
                        }),
                    ]),
                    position: sampledPosition(
                        points,
                        this.trackPointToCartesian,
                        this.flightClock.toTime,
                    ),
                    orientation: this.sampledOrientation,
                    model: {
                        uri: this.getVehicleModel(),
                        minimumPixelSize: 15,
                        scale: new CallbackProperty(
                            () => this.modelScale,
                            false,
                        ),
                        environmentMapOptions: NO_SKY_MAP,
                        color,
                        colorBlendMode: ColorBlendMode.MIX,
                        colorBlendAmount: 0.7,
                    },
                });
                this.comparisonModels.push(comparisonModel);
            }
        },
        async plotComparisonTrajectories() {
            if (!this.viewer) {
                return;
            }
            const drawing = Symbol("the last redraw asked for");
            this.comparisonDrawing = drawing;
            // Remove the previously drawn comparison overlays and their vehicles.
            this.removeComparisonTrajectories();
            const sources = this.state.comparisonTrajectories || [];
            if (sources.length === 0 || !this.showTrajectory) {
                this.viewer.scene.requestRender();
                return;
            }
            const colors = this.state.comparisonTrajectoryColors;
            // each one when it loads: one that does not come does not hold the others
            const draw = async (source, i) => {
                const points = source && (await this.comparisonPoints(source));
                // closed, or asked for again, while it loaded
                if (this.tornDown || this.comparisonDrawing !== drawing) {
                    return;
                }
                if (points) {
                    this.addComparisonTrajectory(
                        points,
                        Color.fromCssColorString(colors[i % colors.length]),
                    );
                    this.viewer.scene.requestRender();
                }
            };
            await Promise.all(sources.map(draw));
        },
        loadAttitude(source) {
            this.waitForMessages([source]).then(() => {
                if (this.tornDown) {
                    return;
                }
                const dataExtractor = this.getDataExtractor();
                try {
                    this.state.timeAttitudeQ = [];
                    this.state.timeAttitude = keepRaw(
                        dataExtractor.extractAttitude(
                            this.state.messages,
                            source,
                        ),
                    );
                } catch {
                    this.state.timeAttitude = [];
                    this.state.timeAttitudeQ = keepRaw(
                        dataExtractor.extractAttitudeQ(
                            this.state.messages,
                            source,
                        ),
                    );
                }
                this.addModel();
            });
        },
    },
};
</script>

<style scoped>
#cesiumContainer {
    display: flex;
    height: 100%;
}

#distanceLegend {
    position: absolute;
    bottom: 34px;
    right: 10px;
    z-index: 5;
    color: #fff;
    font-size: 11px;
    text-align: center;
    text-shadow:
        0 0 3px #000,
        0 0 3px #000;
    pointer-events: none;
    user-select: none;
}

#distanceLegend .distanceLegendLabel {
    margin-bottom: 1px;
}

#distanceLegend .distanceLegendBar {
    height: 5px;
    min-width: 2px;
    margin: 0 auto;
    background: rgb(255 255 255 / 55%);
    border: 1px solid #fff;
    border-top: none;
    box-sizing: border-box;
}

#toolbar {
    margin: 5px;
    padding: 5px;
    position: absolute;
    top: 0;
    color: #eee;
    font-size: 0.75rem;
    z-index: 1;
    height: fit-content;
    display: flex;
}

/* INFO PANEL */

.infoPanel {
    top: 10px;
    background-color: rgb(26 30 36 / 80%);
    padding: 10px 12px;
    border-radius: 5px;
    border: 1px solid rgb(91 100 117 / 76%);
    font-weight: 600;
}

#wrapper {
    width: 100%;
    height: 100%;
    position: relative;
}

.color-by {
    margin: 0;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 8px;
}

.color-by select {
    max-width: 180px;
}

.infoPanel table {
    margin-top: 6px;
}

.mode {
    padding: 0;
}

/* in the same place as Cesium's own panels, which are inside its toolbar */
#wrapper .settings-panel {
    top: 42px;
    right: 5px;
    z-index: 2;
}
</style>
