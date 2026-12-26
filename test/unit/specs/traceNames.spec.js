import {
    fullName,
    nameWithStats,
    shortName,
} from "@/features/plot/lib/traceNames.js";

const INFINITE = [-Infinity, Infinity];
const LONG = "lowpass(sqrt(IMU[0].AccX**2+IMU[0].AccY**2),0.9)";
// as the legend shows it
const read = (name) => name.replaceAll(/<[^<>]*>/g, "").replace("\u2002", " ");

describe("the statistics in the legend", () => {
    const trace = { name: "ALT", x: [1, 2, 3, 4], y: [600, null, 620, 640] };

    test("leave out the gaps", () => {
        expect(read(nameWithStats(trace, INFINITE))).toBe(
            "ALT [min: 600.00, max: 640.00, mean: 620.00, std: 16.33]",
        );
    });

    test("are those of the samples on screen, and replace the previous ones", () => {
        const name = nameWithStats(trace, INFINITE);
        expect(read(nameWithStats({ ...trace, name }, [3, 4]))).toBe(
            "ALT [min: 620.00, max: 640.00, mean: 630.00, std: 10.00]",
        );
        expect(nameWithStats({ ...trace, name }, [10, 20])).toBe("ALT");
    });

    test("work with more samples than a function takes arguments", () => {
        const y = new Array(300000).fill(1);
        const long = { name: "LONG", x: y.map((_, i) => i), y };
        expect(read(nameWithStats(long, INFINITE))).toContain("max: 1.00");
    });
});

test("a long expression is cut in the legend, and whole elsewhere", () => {
    const name = shortName(LONG);
    expect(name).toHaveLength(36);
    expect(name.endsWith("…")).toBe(true);
    const trace = { name, meta: LONG, x: [1], y: [2] };
    const shown = { ...trace, name: nameWithStats(trace, INFINITE) };
    expect(fullName(shown)).toBe(LONG);
    // unless it got another name in the legend
    expect(fullName({ ...shown, name: "Vibration" })).toBe("Vibration");
    expect(shortName("ATT.Roll")).toBe("ATT.Roll");
});
