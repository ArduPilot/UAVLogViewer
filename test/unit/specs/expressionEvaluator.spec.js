import { describe, expect, test } from "vitest";
import "@/shared/lib/mavextra/mavextra";
import {
    compileExpression,
    findMessages,
    hasField,
} from "@/features/plot/lib/expressionEvaluator.js";

test("a field of a list is there by its name, whatever the value asked for", () => {
    const battery = { expressions: ["id", "voltages[0]", "voltages[1]"] };
    expect(hasField(battery, "voltages")).toBe(true);
    expect(hasField(battery, "id")).toBe(true);
    expect(hasField(battery, "time_boot_ms")).toBe(true);
    expect(hasField(battery, "volts")).toBe(false);
    const row = [{ voltages: [4100, 4200] }];
    const value = "BATTERY_STATUS.voltages[1] / 100";
    expect(findMessages(value)).toEqual([["BATTERY_STATUS", "voltages"]]);
    expect(compileExpression(value, ["BATTERY_STATUS"])(row)).toBe(42);
});

describe("compileExpression", () => {
    test("arithmetic without message references", () => {
        expect(compileExpression("sqrt(4) + 2 * 3", [])([])).toBe(
            Math.sqrt(4) + 6,
        );
    });

    test("resolves a message field", () => {
        expect(compileExpression("GPS.Alt + 1", ["GPS"])([{ Alt: 100 }])).toBe(
            101,
        );
    });

    test("resolves an instanced message field", () => {
        expect(
            compileExpression("XKF2[0].VWN * XKF2[0].VWN", ["XKF2[0]"])([
                { VWN: -5 },
            ]),
        ).toBe(25);
    });

    test("Math.PI and bare PI agree", () => {
        expect(compileExpression("Math.PI", [])([])).toBe(Math.PI);
        expect(compileExpression("PI", [])([])).toBe(Math.PI);
    });

    test("ln is natural log", () => {
        expect(compileExpression("ln(E)", [])([])).toBeCloseTo(1);
        expect(compileExpression("log(E)", [])([])).toBeCloseTo(1);
    });

    test("arcsin/arccos/arctan alias the Math functions", () => {
        expect(compileExpression("arcsin(1)", [])([])).toBe(Math.PI / 2);
        expect(compileExpression("arccos(1)", [])([])).toBe(0);
        expect(compileExpression("arctan(1)", [])([])).toBeCloseTo(Math.PI / 4);
    });

    test("getParam reads a parameter, or its default", () => {
        globalThis.params = { GND_TEMP: 25 };
        const evaluate = (expression) => compileExpression(expression, [])([]);
        expect(evaluate('getParam("GND_TEMP", 0)')).toBe(25);
        expect(evaluate('getParam("NOT_THERE", 7) * 2')).toBe(14);
        delete globalThis.params;
    });

    test("quoted text is not rewritten as a message", () => {
        expect(
            compileExpression('ATT.Roll == "ATT"', ["ATT"])([{ Roll: "ATT" }]),
        ).toBe(true);
    });

    test("rejects fetch", () => {
        expect(() => compileExpression("fetch('x')", [])).toThrow(
            /unknown name/,
        );
    });

    test("rejects eval", () => {
        expect(() => compileExpression("eval('1')", [])).toThrow(
            /unknown name/,
        );
    });

    test("rejects alert", () => {
        expect(() => compileExpression("alert(1)", [])).toThrow(/unknown name/);
    });

    test("rejects unsupported syntax", () => {
        expect(() => compileExpression("function () {}", [])).toThrow();
    });

    test("rejects constructor access", () => {
        expect(() => compileExpression("Math.constructor", [])).toThrow(
            /forbidden/,
        );
        expect(() => compileExpression("Math['constructor']", [])).toThrow(
            /forbidden/,
        );
        expect(() =>
            compileExpression("Math.max.constructor('alert(1)')()", []),
        ).toThrow(/forbidden/);
    });
});

test("MAVExplorer's value{condition}: null when the condition is false", () => {
    const f = compileExpression("GPS.Alt-GPS2.Alt{GPS2.GMS==GPS.GMS}", [
        "GPS",
        "GPS2",
    ]);
    const gps = { Alt: 12, GMS: 100 };
    expect(f([gps, { Alt: 10, GMS: 100 }])).toBe(2);
    expect(f([gps, { Alt: 10, GMS: 200 }])).toBeNull();
    expect(() => compileExpression("GPS.Alt{fetch(1)}", ["GPS"])).toThrow();
});

test("constants are not messages", () => {
    expect(findMessages("ATT.Roll * PI / LN2")).toEqual([["ATT", "Roll"]]);
    expect(compileExpression("ATT.Roll * PI", ["ATT"])([{ Roll: 2 }])).toBe(
        2 * Math.PI,
    );
});
