import {
    Cartesian3,
    JulianDate,
    Math as CesiumMath,
    Matrix3,
    Matrix4,
    Transforms,
} from "cesium";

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

    // where the front, the right side and the top of the model point, as [east, north, up].
    // In Cesium a glTF model has its front at X, its left at Y and its top at Z.
    function pointing(attitudes) {
        const rotation = Matrix3.fromQuaternion(
            orientation(attitudes).getValue(toTime(1000)),
        );
        const local = Matrix4.getMatrix3(
            Transforms.eastNorthUpToFixedFrame(toPosition(points[0])),
            new Matrix3(),
        );
        const toLocal = Matrix3.transpose(local, new Matrix3());
        const [front, right, top] = [
            new Cartesian3(1, 0, 0),
            new Cartesian3(0, -1, 0),
            new Cartesian3(0, 0, 1),
        ].map((axis) => {
            const world = Matrix3.multiplyByVector(rotation, axis, axis);
            const { x, y, z } = Matrix3.multiplyByVector(toLocal, world, world);
            return [x, y, z].map(
                (value) => Math.round(value * 1000) / 1000 + 0,
            );
        });
        return { front, right, top };
    }
    const D30 = CesiumMath.toRadians(30);
    const D90 = CesiumMath.PI_OVER_TWO;
    const half = Math.SQRT1_2;

    // each attitude as a quaternion (w, x, y, z) and as [roll, pitch, yaw]
    test.each([
        ["level, to the north", [1, 0, 0, 0], [0, 0, 0], [0, 1, 0], [1, 0, 0]],
        ["to the east", [half, 0, 0, half], [0, 0, D90], [1, 0, 0], [0, -1, 0]],
        [
            "nose 30 degrees up",
            [Math.cos(D30 / 2), 0, Math.sin(D30 / 2), 0],
            [0, D30, 0],
            [0, 0.866, 0.5],
            [1, 0, 0],
        ],
        [
            "right side 30 degrees down",
            [Math.cos(D30 / 2), Math.sin(D30 / 2), 0, 0],
            [D30, 0, 0],
            [0, 1, 0],
            [0.866, 0, -0.5],
        ],
        // the sine of this pitch is 1.0000000000000002
        [
            "straight up",
            [half + 1e-16, 0, half + 1e-16, 0],
            [0, D90, 0],
            [0, 0, 1],
            [1, 0, 0],
        ],
    ])(
        "%s, from both kinds of attitude",
        (_, quaternion, euler, front, right) => {
            const fromQuaternion = pointing({
                quaternions: { 1000: quaternion },
            });
            expect(fromQuaternion).toMatchObject({ front, right });
            expect(pointing({ eulers: { 1000: euler } })).toEqual(
                fromQuaternion,
            );
        },
    );

    test("also has the attitudes outside the positions' time", () => {
        const eulers = { 0: [0, 0, 0], 5000: [0, 0, CesiumMath.PI_OVER_TWO] };
        const sampled = orientation({ eulers });
        expect(sampled.getValue(toTime(0))).toBeDefined();
        expect(sampled.getValue(toTime(5000))).toBeDefined();
    });

    test("no attitudes, no orientation", () => {
        expect(orientation({}).getValue(toTime(1000))).toBeUndefined();
    });
});
