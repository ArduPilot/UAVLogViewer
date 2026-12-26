import ColorCoderMode from "@/features/scene/lib/colorCoderMode.js";

test("the track has the colors of the legend, also after opening another log", () => {
    const state = {
        flightModeChanges: [
            [0, "Loiter"],
            [100, "Auto"],
        ],
        cssColors: ["rgba(255,0,0,1)", "rgba(0,255,0,1)"],
    };
    const coder = new ColorCoderMode(state);
    expect(coder.getColor(150).toCssHexString()).toBe("#00ff00");
    expect(coder.getColor(50).toCssHexString()).toBe("#ff0000");

    state.flightModeChanges = [[0, "Land"]];
    state.cssColors = ["rgba(0,0,255,1)"];
    expect(coder.getColor(50).toCssHexString()).toBe("#0000ff");
    expect(coder.getLegend()).toEqual([
        { name: "Land", color: "rgba(0,0,255,1)" },
    ]);
});
