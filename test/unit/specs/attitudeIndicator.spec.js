import AttitudeIndicator from "@/shared/ui/AttitudeIndicator.vue";

const { headingMarks, horizon, pitchSteps } = AttitudeIndicator.computed;

test("the horizon keeps moving past 30 degrees of pitch", () => {
    expect(horizon.call({ pitch: 30 })).toBe("translate(0 60)");
    expect(horizon.call({ pitch: 50 })).toBe("translate(0 100)");
    expect(horizon.call({ pitch: -10 })).toBe("translate(0 -20)");
});

test("the pitch scale shows the lines around the current pitch", () => {
    const labels = pitchSteps
        .call({ pitch: 50 })
        .map(({ label }) => label)
        .filter((label) => label !== null);
    expect(labels).toEqual([30, 40, 50, 60, 70]);
});

test("the heading goes across north the short way", () => {
    const names = (yaw) =>
        headingMarks
            .call({ yaw })
            .filter(({ label }) => label)
            .sort((a, b) => a.x - b.x)
            .map(({ label, x }) => [label, x]);
    const aroundNorth = [
        ["300", -55],
        ["330", -25],
        ["N", 5],
        ["30", 35],
    ];
    expect(names(355)).toEqual(aroundNorth);
    // tlogs go from -180 to 180
    expect(names(-5)).toEqual(aroundNorth);
});

test("the roll scale has the usual marks on both sides", () => {
    const { ROLL_MARKS } = AttitudeIndicator.data();
    const degrees = ROLL_MARKS.map((mark) => mark.degrees);
    expect(degrees.filter((d) => d > 0)).toEqual([10, 20, 30, 45, 60, 90]);
    expect(degrees.filter((d) => d < 0)).toEqual([
        -10, -20, -30, -45, -60, -90,
    ]);
});
