import { Cartesian3, JulianDate, Math as CesiumMath } from "cesium";

import {
    sampledOrientation,
    sampledPosition,
} from "@/features/scene/lib/vehicleMotion.js";

const start = JulianDate.fromIso8601("2026-07-07T12:00:00Z");
const toTime = (ms) =>
    JulianDate.addSeconds(start, ms / 1000, new JulianDate());
const toPosition = ([lon, lat, alt]) => Cartesian3.fromDegrees(lon, lat, alt);
const points = [
    [-78, -0.2, 100, 1000],
    [-78, -0.1, 200, 3000],
];

describe("vehicle motion", () => {
    const position = sampledPosition(points, toPosition, toTime);
    const orientation = (attitudes) =>
        sampledOrientation({
            quaternions: {},
            eulers: {},
            points,
            position,
            toPosition,
            toTime,
            ...attitudes,
        });

    test("the position goes through the points at their times", () => {
        for (const point of points) {
            expect(
                Cartesian3.distance(
                    position.getValue(toTime(point[3])),
                    toPosition(point),
                ),
            ).toBeCloseTo(0, 3);
        }
    });

    test("quaternions win over euler angles", () => {
        const eulers = { 1000: [0, 0, 0] };
        const quaternions = { 1000: [1, 0, 0, 0] };
        const at = (o) => o.getValue(toTime(1000));
        expect(at(orientation({ quaternions, eulers }))).toEqual(
            at(orientation({ quaternions })),
        );
    });

    test("also has the attitudes outside the positions' time", () => {
        const eulers = { 0: [0, 0, 0], 5000: [0, 0, CesiumMath.PI_OVER_2] };
        const sampled = orientation({ eulers });
        expect(sampled.getValue(toTime(0))).toBeDefined();
        expect(sampled.getValue(toTime(5000))).toBeDefined();
    });

    test("no attitudes, no orientation", () => {
        expect(orientation({}).getValue(toTime(1000))).toBeUndefined();
    });
});
