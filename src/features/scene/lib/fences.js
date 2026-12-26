import { Cartesian3, Cartographic, Color } from "cesium";

// Fence ceiling (metres above terrain) when the log has no FENCE_ALT_MAX
const DEFAULT_CEILING = 120;

// Fence descriptor: circular fences (single point + radius) become closed cylinders,
// polygon fences walls (a closed vertical tube). Exclusion fences are tagged by the
// extractor; everything else is treated as an inclusion fence.
function fenceItem(fence) {
    const exclusion = fence.exclusion === true;
    if (fence.length === 1) {
        const pos = fence[0];
        if (pos[2] === 0) {
            return null;
        }
        return {
            type: "circle",
            center: Cartographic.fromDegrees(pos[0], pos[1]),
            radius: pos[2],
            exclusion,
        };
    }
    if (fence.length === 0) {
        return null;
    }
    const ring = fence.map((pos) => Cartographic.fromDegrees(pos[0], pos[1]));
    // close the polygon
    ring.push(Cartographic.fromDegrees(fence[0][0], fence[0][1]));
    return { type: "polygon", ring, exclusion };
}

const fencePoints = (f) => (f.type === "circle" ? [f.center] : f.ring);

function fenceCylinder(f, groundPoint, fenceAltMax, color) {
    const ground = groundPoint.height || 0;
    return {
        position: Cartesian3.fromRadians(
            groundPoint.longitude,
            groundPoint.latitude,
            ground + fenceAltMax / 2,
        ),
        cylinder: {
            length: fenceAltMax,
            topRadius: f.radius,
            bottomRadius: f.radius,
            material: color.withAlpha(0.3),
        },
    };
}

function fenceWall(groundPoints, fenceAltMax, color) {
    const positions = [];
    const minimumHeights = [];
    const maximumHeights = [];
    for (const sp of groundPoints) {
        const ground = sp.height || 0;
        minimumHeights.push(ground);
        maximumHeights.push(ground + fenceAltMax);
        positions.push(
            Cartesian3.fromRadians(
                sp.longitude,
                sp.latitude,
                ground + fenceAltMax,
            ),
        );
    }
    return {
        wall: {
            positions,
            minimumHeights,
            maximumHeights,
            material: color.withAlpha(0.3),
            outline: false,
        },
    };
}

// Fence ceiling height (metres above terrain): ArduPilot's FENCE_ALT_MAX
export function fenceCeiling(params) {
    const max = params?.values?.FENCE_ALT_MAX;
    // a positive number (null, undefined, NaN and text that is no number are not)
    return Number(max) > 0 ? max : DEFAULT_CEILING;
}

// The Cesium entities of the fences: inclusion fences green, exclusion fences red.
// groundPoints: async function that gives the points their terrain height, so that the
// fences stand on the ground rather than at ellipsoid height 0.
export async function fenceEntities(fences, ceiling, groundPoints) {
    const items = fences.map(fenceItem).filter(Boolean);
    if (items.length === 0) {
        return [];
    }
    const grounded = await groundPoints(items.flatMap(fencePoints));
    let idx = 0;
    return items.map((f) => {
        const color = f.exclusion ? Color.RED : Color.LIME;
        const points = grounded.slice(idx, idx + fencePoints(f).length);
        idx += points.length;
        return f.type === "circle"
            ? fenceCylinder(f, points[0], ceiling, color)
            : fenceWall(points, ceiling, color);
    });
}
