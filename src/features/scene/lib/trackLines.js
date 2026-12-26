import {
    Color,
    ColorGeometryInstanceAttribute,
    GeometryInstance,
    PolylineColorAppearance,
    PolylineGeometry,
    Primitive,
} from "cesium";

const LINE_WIDTH = 3;

// Splits the points ({ position, color }) into lines of one color. Each line starts where the
// previous one ends, so that the track has no gaps.
export function groupPointsByColor(points) {
    if (points.length === 0) return [];
    const segments = [];
    let currentSegment = {
        positions: [points[0].position],
        color: points[0].color,
    };
    for (let i = 1; i < points.length; i++) {
        const point = points[i];
        if (Color.equals(point.color, currentSegment.color)) {
            currentSegment.positions.push(point.position);
        } else {
            segments.push(currentSegment);
            currentSegment = {
                positions: [
                    currentSegment.positions[
                        currentSegment.positions.length - 1
                    ],
                    point.position,
                ],
                color: point.color,
            };
        }
    }
    segments.push(currentSegment);
    return segments;
}

// The Cesium primitive with these lines ({ positions, color }), or null when there is none to
// draw: a line needs two points
export function linesPrimitive(segments) {
    const geometryInstances = segments
        .filter((segment) => segment.positions.length > 1)
        .map(
            ({ positions, color }) =>
                new GeometryInstance({
                    geometry: new PolylineGeometry({
                        positions,
                        width: LINE_WIDTH,
                    }),
                    attributes: {
                        color: ColorGeometryInstanceAttribute.fromColor(color),
                    },
                }),
        );
    if (geometryInstances.length === 0) {
        return null;
    }
    return new Primitive({
        geometryInstances,
        appearance: new PolylineColorAppearance(),
    });
}
