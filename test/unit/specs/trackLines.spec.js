import { Cartesian3, Color } from "cesium";

import {
    groupPointsByColor,
    linesPrimitive,
} from "@/features/scene/lib/trackLines.js";

const point = (x, color) => ({ position: new Cartesian3(x, 0, 0), color });
const { RED, BLUE } = Color;

describe("3D track lines", () => {
    test("a new color starts a line where the previous one ends", () => {
        const lines = groupPointsByColor([
            point(0, RED),
            point(1, RED.clone()),
            point(2, BLUE),
            point(3, RED),
        ]);
        expect(
            lines.map((line) => [line.color, line.positions.map((p) => p.x)]),
        ).toEqual([
            [RED, [0, 1]],
            [BLUE, [1, 2]],
            [RED, [2, 3]],
        ]);
    });

    test("nothing to draw without two points", () => {
        expect(groupPointsByColor([])).toEqual([]);
        expect(linesPrimitive([])).toBeNull();
        expect(linesPrimitive(groupPointsByColor([point(0, RED)]))).toBeNull();
    });
});
