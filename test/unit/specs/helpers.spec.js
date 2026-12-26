import { store, firstFreeAxis, firstFreeColor } from "@/shared/stores/index.js";
import { Interpolator } from "@/shared/lib/interpolator.js";
import ExpressionEditor from "@/features/plot/components/ExpressionEditor.vue";
import { findMessages } from "@/features/plot/lib/expressionEvaluator.js";

describe("free plot axis and color", () => {
    const state = (expressions) => ({
        allAxis: store.allAxis,
        allColors: store.allColors,
        expressions,
    });

    test("start with the first axis and color", () => {
        expect(firstFreeAxis(state([]))).toBe(0);
        expect(firstFreeColor(state([]))).toBe(store.allColors[0]);
    });

    test("skip the ones in use, also axes saved as strings", () => {
        const s = state([
            { axis: 0, color: store.allColors[0] },
            { axis: "1", color: store.allColors[2] },
        ]);
        expect(firstFreeAxis(s)).toBe(2);
        expect(firstFreeColor(s)).toBe(store.allColors[1]);
    });

    test("fall back to the last ones when all are taken", () => {
        const axes = state(store.allAxis.map((axis) => ({ axis })));
        expect(firstFreeAxis(axes)).toBe(store.allAxis.at(-1));
        const colors = state(store.allColors.map((color) => ({ color })));
        expect(firstFreeColor(colors)).toBe(store.allColors.at(-1));
    });

    test("there are 10 different colors, and an axis for each", () => {
        expect(new Set(store.allColors).size).toBe(10);
        expect(store.allAxis).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });
});

describe("Interpolator", () => {
    const series = new Interpolator([0, 10, 20, 30, 40], [1, 2, 3, 4, 5]);

    test("returns the sample at or just before the time", () => {
        expect(series.at(10)).toBe(2);
        expect(series.at(25)).toBe(3);
        expect(series.at(12)).toBe(2);
    });
});

describe("plot expressions", () => {
    const find = findMessages;

    test("find messages, instances and fields", () => {
        expect(find("ATT.Roll * 2")).toEqual([["ATT", "Roll"]]);
        expect(find("lowpass(RFND[0].Dist, 0.9) + GPS.Alt")).toEqual([
            ["RFND[0]", "Dist"],
            ["GPS", "Alt"],
        ]);
    });

    test("ignore names after a dot, like Math.PI", () => {
        expect(find("ATT.Roll * Math.PI / 180")).toEqual([["ATT", "Roll"]]);
    });

    test("ignore quoted text", () => {
        expect(find('ATT.Roll + getParam("GND_TEMP", 0)')).toEqual([
            ["ATT", "Roll"],
        ]);
        expect(find("lowpass(IMU.GyrX, 'GX', 0.9) + GPS.Alt")).toEqual([
            ["IMU", "GyrX"],
            ["GPS", "Alt"],
        ]);
    });

    test("the editor completes the word being typed", () => {
        const word = ExpressionEditor.methods.getCurrentWord;
        expect(word("ATT.Roll*GP")).toBe("GP");
        expect(word("lowpass(ATT")).toBe("ATT");
        expect(word("ATT.Roll / ")).toBe("");
    });
});
