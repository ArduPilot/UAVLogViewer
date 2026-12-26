import { holdPlots } from "@/features/plot/lib/heldPlots.js";
import { createEventHub } from "@/shared/lib/eventHub.js";

// a plot that mounts now, as Plotly.vue does
function mountPlot(hub) {
    const asked = [];
    hub.$on("togglePlot", (...args) => asked.push(["togglePlot", ...args]));
    hub.$on("addPlots", (...args) => asked.push(["addPlots", ...args]));
    hub.$emit("plotReady");
    return asked;
}

test("the plots asked for while the plot downloads are drawn once, in order", () => {
    const hub = createEventHub();
    holdPlots(hub);
    hub.$emit("togglePlot", "ATT.Roll", 0);
    hub.$emit("addPlots", [["ATT.Pitch", 1, "red"]]);
    const asked = mountPlot(hub);
    expect(asked).toEqual([
        ["togglePlot", "ATT.Roll", 0],
        ["addPlots", [["ATT.Pitch", 1, "red"]]],
    ]);

    hub.$emit("togglePlot", "ATT.Yaw");
    hub.$emit("plotReady");
    expect(asked).toHaveLength(3);
});

test("another log forgets the plots asked for the previous one", () => {
    const hub = createEventHub();
    const held = holdPlots(hub);
    hub.$emit("togglePlot", "ATT.Roll");
    held.clear();
    hub.$emit("togglePlot", "GPS.Spd");
    expect(mountPlot(hub)).toEqual([["togglePlot", "GPS.Spd"]]);
});

test("stop leaves no listeners", () => {
    const hub = createEventHub();
    holdPlots(hub).stop();
    for (const event of ["togglePlot", "addPlots", "plotReady"]) {
        expect(hub.listenerCount(event)).toBe(0);
    }
});
