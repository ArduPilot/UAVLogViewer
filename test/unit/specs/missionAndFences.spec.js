import { Color } from "cesium";

import { fenceCeiling, fenceEntities } from "@/features/scene/lib/fences.js";
import {
    placedWaypoints,
    waypointHeights,
} from "@/features/scene/lib/mission.js";

// [longitude, latitude, altitude, , , sequence number, MAV_FRAME]
const waypoint = (altitude, seq, frame) => [1, 2, altitude, 0, 0, seq, frame];

describe("mission", () => {
    test("each waypoint's height follows its frame", () => {
        const mission = [
            waypoint(500, 0, 0), // home, absolute
            waypoint(30, 1, 3), // above home
            waypoint(20, 2, 10), // above the terrain
            waypoint(600, 3, 5), // absolute
        ];
        const ground = [480, 490, 510, 520].map((height) => ({ height }));
        // the height offset moves the track, not what stands on the terrain
        expect(waypointHeights(mission, ground, 5)).toEqual([
            505, 535, 530, 605,
        ]);
    });

    test("leaves out the waypoints without a position", () => {
        const mission = [waypoint(Number.NaN, 1, 0), waypoint(10, 2, 0)];
        expect(placedWaypoints(mission)).toEqual([mission[1]]);
    });
});

describe("fences", () => {
    const flat = async (points) => points;

    test("circles become cylinders, polygons closed walls", async () => {
        const polygon = [
            [1, 1],
            [1, 2],
            [2, 2],
        ];
        polygon.exclusion = true;
        const noRadius = [[1, 1, 0]];
        const [circle, wall, ...rest] = await fenceEntities(
            [[[1, 1, 50]], noRadius, [], polygon],
            100,
            flat,
        );
        expect(rest).toEqual([]);
        expect(circle.cylinder).toMatchObject({ length: 100, topRadius: 50 });
        expect(circle.cylinder.material).toEqual(Color.LIME.withAlpha(0.3));
        expect(wall.wall.positions).toHaveLength(4);
        expect(wall.wall.maximumHeights).toEqual([100, 100, 100, 100]);
        expect(wall.wall.material).toEqual(Color.RED.withAlpha(0.3));
    });

    test("the ceiling is FENCE_ALT_MAX, or 120 m without it", () => {
        const params = (max) => ({ values: { FENCE_ALT_MAX: max } });
        expect(fenceCeiling(params(80))).toBe(80);
        for (const missing of [undefined, null, {}, params(0), params("x")]) {
            expect(fenceCeiling(missing)).toBe(120);
        }
    });
});
