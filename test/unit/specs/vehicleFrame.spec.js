import { vehicleWithFrame } from "@/features/loader/lib/vehicleFrame.js";

const params = (values) => ({ get: (name) => values[name] });

test.each([
    ["quadcopter", { FRAME_TYPE: 0 }, "quadcopter+"],
    ["quadcopter", { FRAME_TYPE: 1 }, "quadcopterx"],
    ["copter", { FRAME_CLASS: 1, FRAME_TYPE: 0 }, "quadcopter+"],
    ["copter", { FRAME_CLASS: 1, FRAME_TYPE: 1 }, "quadcopterx"],
    ["copter", { FRAME_CLASS: 2, FRAME_TYPE: 1 }, "hexacopter"],
    ["copter", { FRAME_CLASS: 6 }, "helicopter"],
    // an octocopter
    ["copter", { FRAME_CLASS: 3, FRAME_TYPE: 1 }, "copter"],
    ["copter", {}, "copter"],
    ["rover", { FRAME_CLASS: 1 }, "rover"],
    ["rover", { FRAME_CLASS: 2 }, "boat"],
    ["rover", {}, "rover"],
    ["boat", { FRAME_CLASS: 1 }, "boat"],
    ["airplane", { FRAME_CLASS: 1 }, "airplane"],
    ["airplane", { Q_ENABLE: 0 }, "airplane"],
    ["airplane", { Q_ENABLE: 1 }, "quadplane"],
    ["airplane", { Q_ENABLE: 1, Q_TAILSIT_ENABLE: 1 }, "airplane"],
])("a %s with %o is a %s", (type, values, vehicle) => {
    expect(vehicleWithFrame(type, params(values))).toBe(vehicle);
});

test("a log without parameters", () => {
    expect(vehicleWithFrame("quadcopter", undefined)).toBe("quadcopterx");
    expect(vehicleWithFrame("copter", undefined)).toBe("copter");
    expect(vehicleWithFrame(undefined, undefined)).toBeUndefined();
});
