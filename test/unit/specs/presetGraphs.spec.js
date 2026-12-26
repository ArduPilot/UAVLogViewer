import "@/shared/lib/mavextra/mavextra";
import "@/shared/lib/mavextra/mymavextra";
import { loadPresetGraphs } from "@/features/plot/lib/presetGraphs.js";

const { presets, unsupported } = loadPresetGraphs();

// These use link_up, flow_vel_ef and gps_vel_body, which pymavlink doesn't have either
test("every built-in preset compiles, except the ones with unknown functions", () => {
    expect(Object.keys(presets).length).toBeGreaterThan(400);
    expect(
        Object.keys(unsupported)
            .map((name) => name.trim())
            .sort((a, b) => a.localeCompare(b)),
    ).toEqual([
        "Flow/Flow vel vs EKF",
        "Flow/Flow vel vs EKF",
        "Flow/GPS vel body",
        "OBC/Link Status",
    ]);
});

test("fields on several lines and on the second axis", () => {
    expect(presets["Sensors/GPS/GPS Accuracy"]).toEqual([
        ["GPA[0].HAcc", 0],
        ["GPA[0].SAcc", 0],
        ["GPA[0].VAcc", 0],
        ["GPS[0].NSats", 1],
    ]);
    for (const fields of Object.values(presets)) {
        for (const [expression] of fields) {
            expect(expression).not.toMatch(/\s|^$/);
        }
    }
});
