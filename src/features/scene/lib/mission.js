import {
    Cartesian3,
    Cartographic,
    Color,
    LabelStyle,
    PolylineDashMaterialProperty,
} from "cesium";

// A waypoint is [longitude, latitude, altitude, , , sequence number, MAV_FRAME]

// The waypoints with a position
export function placedWaypoints(mission) {
    return mission.filter(
        ([longitude, latitude, altitude]) =>
            !Number.isNaN(longitude) &&
            !Number.isNaN(latitude) &&
            !Number.isNaN(altitude),
    );
}

export function waypointPositions(waypoints) {
    return waypoints.map(([longitude, latitude, altitude]) =>
        Cartographic.fromDegrees(longitude, latitude, altitude),
    );
}

// Height of each waypoint per its MAV_FRAME (a mission can mix frames):
//   GLOBAL (0) / GLOBAL_INT (5)                -> alt is absolute AMSL
//   GLOBAL_RELATIVE_ALT (3) / _INT (6)         -> alt is above home
//   GLOBAL_TERRAIN_ALT (10) / _INT (11)        -> alt is above terrain
// ground[i].height is the sampled terrain. Our terrain is orthometric (same datum as AMSL), so
// absolute alt renders at the right height above the visible ground (geoid cancels) just like
// the track. Home altitude (AMSL) for relative frames is the home waypoint (seq 0).
export function waypointHeights(waypoints, ground, heightOffset) {
    const homeAlt = waypoints.find((point) => point[5] === 0)?.[2] ?? 0;
    return waypoints.map((point, i) => {
        const alt = point[2];
        const frame = point[6];
        if (frame === 10 || frame === 11) {
            return ground[i].height + alt;
        }
        if (frame === 3 || frame === 6) {
            return homeAlt + alt + heightOffset;
        }
        return alt + heightOffset;
    });
}

// Adds the mission to the entities: a dashed line and, as its children, the numbers of the
// waypoints. Returns the line.
export function addMission(entities, waypoints, ground, heightOffset) {
    const heights = waypointHeights(waypoints, ground, heightOffset);
    const position = (i, above = 0) =>
        Cartesian3.fromRadians(
            ground[i].longitude,
            ground[i].latitude,
            heights[i] + above,
        );
    const line = entities.add({
        polyline: {
            positions: waypoints.map((_waypoint, i) => position(i)),
            width: 1,
            material: new PolylineDashMaterialProperty({
                color: Color.WHITE,
                dashLength: 8,
            }),
        },
    });
    for (const [i, waypoint] of waypoints.entries()) {
        entities.add({
            parent: line,
            position: position(i, 0.3),
            label: {
                text: String(waypoint[5]),
                font: "12px sans-serif",
                style: LabelStyle.FILL_AND_OUTLINE,
                fillColor: Color.WHITE,
                outlineColor: Color.BLACK,
                showBackground: false,
                outlineWidth: 3,
            },
        });
    }
    return line;
}
