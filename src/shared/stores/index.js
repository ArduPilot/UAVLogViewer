import "@/shared/lib/mavextra/mavextra";
import "@/shared/lib/mavextra/mymavextra";
import { markRaw, nextTick, reactive, toRaw } from "vue";
import { eventHub } from "@/shared/lib/eventHub.js";

// Log data the app only replaces, never edits in place (messages, trajectories, attitudes,
// parameters, plot data, Cesium colors): Vue keeps it as it is instead of proxying every object
// and array in it. Assigning it to the store still updates whatever shows it.
export function keepRaw(value) {
    return value !== null && typeof value === "object" ? markRaw(value) : value;
}

// The app's shared state. Components use it as "state: store" in data() and change it directly.
export const store = reactive({
    // currentTrajectory: [],
    trajectorySource: "",
    trajectories: {},
    timeTrajectory: {},
    timeAttitude: {},
    timeAttitudeQ: {},
    logType: "",
    defaultParams: {},
    showParams: false,
    showRcInputs: false,
    showMessages: false,
    showDeviceIDs: false,
    showAttitude: false,
    showEkfHelper: false,
    flightModeChanges: [],
    file: null,
    events: [],
    cssColors: [],
    colors: [],
    mapAvailable: false,
    mission: [],
    fences: [],
    showFences: true,
    showMap: false,
    showMagfit: false,
    // where the flight is (3D view or plot cursor), in log ms; null until one of them says so
    cursorTime: null,
    processDone: false,
    plotOn: false,
    // what went wrong with the file, if anything
    processStatus: "",
    processPercentage: -1,
    mapLoading: false,
    mapError: null,
    plotLoading: false,
    timeRange: null,
    textMessages: [],
    namedFloats: [],
    metadata: null,
    // cesium menu:
    modelScale: 1.0,
    heightOffset: 0.0,
    showClickableTrajectory: false,
    showTrajectory: true,
    trajectorySources: [],
    // Extra trajectory sources overlaid for comparison with the primary one.
    comparisonTrajectories: [],
    // Solid colors used (by index) to draw the comparison trajectory overlays.
    comparisonTrajectoryColors: [
        "#00ffff",
        "#ff00ff",
        "#ffff00",
        "#ff8000",
        "#00ff80",
        "#8000ff",
    ],
    attitudeSources: {},
    attitudeSource: null,
    showWaypoints: true,
    cameraType: "follow",
    expressions: [], // holds message name
    expressionErrors: [],
    // what Undo brings back, see clearExpressions()
    replacedPlots: [],
    plotCache: {},
    allAxis: [0, 1, 2, 3, 4, 5],
    allColors: [
        "#1f77b4",
        "#ff7f0e",
        "#2ca02c",
        "#d62728",
        "#9467BD",
        "#8C564B",
        "#e377c2",
        "#7f7f7f",
        "#bcbd22",
        "#17becf",
    ],
    radioMode: "2",
    /* global _VERSION_ */
    version: _VERSION_,
    /* global _COMMIT_ */
    commit: _COMMIT_.slice(0, 6),
    /* global _BUILDDATE_ */
    buildDate: _BUILDDATE_,
    childPlots: [],
});

// First y axis / color that no plotted expression uses (the last one when all are taken)
export function firstFreeAxis(state) {
    return (
        state.allAxis.find(
            // saved presets may hold the axis as a string
            (axis) =>
                !state.expressions.some((field) => Number(field.axis) === axis),
        ) ?? state.allAxis.at(-1)
    );
}

export function firstFreeColor(state) {
    return (
        state.allColors.find(
            (color) =>
                !state.expressions.some((field) => field.color === color),
        ) ?? state.allColors.at(-1)
    );
}

// Remove every plotted expression and close the plot, as removing the last plot does. They are kept
// for undoPlots(); names are the expressions that take their place, if any.
export function clearExpressions(state, names = []) {
    if (state.expressions.length > 0) {
        state.replacedPlots.push({ plots: [...state.expressions], names });
    }
    state.expressions.splice(0);
    state.plotOn = false;
}

// The plots that Undo can bring back: only while nothing else changed since they were removed
export function undoablePlots(state) {
    const last = state.replacedPlots.at(-1);
    const { expressions } = state;
    const untouched =
        last &&
        (expressions.length === 0 ||
            (expressions.length === last.names.length &&
                expressions.every(({ name }) => last.names.includes(name))));
    return untouched ? last : null;
}

export function undoPlots(state) {
    const { plots } = state.replacedPlots.pop();
    state.expressions.splice(0);
    state.plotOn = true;
    // the plot needs to be there before they are, to draw them
    return nextTick(() => state.expressions.push(...plots));
}

// Everything derived from the loaded log. Cleared before a new log is parsed (Open, or a second
// log sent by an embedding page), so nothing carries over from the previous one: flight modes,
// parameters, trajectories, and plots whose cached data belongs to the old log. What the user
// chose for the app stays: the open tool windows, the radio mode, the model's scale.
export function resetLogState() {
    // the plots in their own windows are of the previous log too
    for (const child of toRaw(store.childPlots)) {
        child.close();
    }
    Object.assign(store, {
        processDone: false,
        plotOn: false,
        plotLoading: false,
        childPlots: [],
        messages: keepRaw({}),
        messageTypes: {},
        vehicle: undefined,
        comparisonTrajectories: [],
        heightOffset: 0,
        cameraType: "follow",
        mapAvailable: false,
        showMap: false,
        mapError: null,
        processStatus: "",
        files: undefined,
        flightModeChanges: [],
        events: [],
        mission: [],
        fences: [],
        textMessages: [],
        namedFloats: [],
        metadata: null,
        params: undefined,
        defaultParams: {},
        trajectorySource: "",
        trajectorySources: [],
        trajectories: {},
        currentTrajectory: [],
        timeTrajectory: {},
        timeAttitude: {},
        timeAttitudeQ: {},
        attitudeSources: {},
        attitudeSource: null,
        timeRange: null,
        cursorTime: null,
        expressions: [],
        expressionErrors: [],
        replacedPlots: [],
        plotCache: {},
        // the mode color palette is sized for the log's flight modes
        colors: [],
        cssColors: [],
    });
    // params is not reactive: widgets that list it recompute on this event, and would otherwise
    // keep rendering the previous log's parameters from a cache
    eventHub.$emit("paramsUpdated");
}
