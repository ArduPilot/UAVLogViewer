import {
    clearExpressions,
    resetLogState,
    store,
    undoablePlots,
    undoPlots,
} from "@/shared/stores/index.js";

const plot = (name) => ({ name, axis: 0, color: "#1f77b4" });
const names = () => store.expressions.map(({ name }) => name);
// what opening a preset does
const open = (...preset) => {
    clearExpressions(store, preset);
    store.expressions.push(...preset.map(plot));
};

beforeEach(() => resetLogState());

test("the plots a preset replaced come back, one preset at a time", async () => {
    open("ATT.Roll");
    expect(undoablePlots(store)).toBeNull(); // there was nothing to lose
    open("ATT.Pitch", "ATT.Yaw");
    open("BARO[0].Alt");
    await undoPlots(store);
    expect(names()).toEqual(["ATT.Pitch", "ATT.Yaw"]);
    await undoPlots(store);
    expect(names()).toEqual(["ATT.Roll"]);
    expect(store.plotOn).toBe(true);
    expect(undoablePlots(store)).toBeNull();
});

test("Clear can be undone, with the colors and axes as they were", async () => {
    store.expressions.push({ name: "ATT.Roll", axis: 3, color: "#123456" });
    clearExpressions(store);
    expect(store.plotOn).toBe(false);
    await undoPlots(store);
    expect(store.expressions).toEqual([
        { name: "ATT.Roll", axis: 3, color: "#123456" },
    ]);
});

test("it is not offered once the new plots change, nor for another log", () => {
    open("ATT.Roll");
    open("ATT.Pitch", "ATT.Yaw");
    expect(undoablePlots(store)).not.toBeNull();
    store.expressions[0].color = "#123456"; // the same plots, in another color
    expect(undoablePlots(store)).not.toBeNull();
    store.expressions.push(plot("ATT.DesYaw"));
    expect(undoablePlots(store)).toBeNull();
    resetLogState();
    expect(undoablePlots(store)).toBeNull();
});
