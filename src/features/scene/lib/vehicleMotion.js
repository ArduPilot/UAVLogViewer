import {
    Ellipsoid,
    HeadingPitchRoll,
    Quaternion,
    SampledPositionProperty,
    SampledProperty,
    Transforms,
} from "cesium";

// The vehicle's position and orientation over time, as Cesium properties.
// A point is [longitude, latitude, altitude, time]. toTime turns a log time (ms) into Cesium's;
// toPosition turns a point into a Cartesian3.

export function sampledPosition(points, toPosition, toTime) {
    const sampled = new SampledPositionProperty();
    for (const point of points) {
        sampled.addSample(toTime(point[3]), toPosition(point));
    }
    return sampled;
}

// ArduPilot's quaternion, from the body (forward, right, down) to north, east, down, as the angles
// [roll, pitch, yaw] in radians
function eulerAngles([q1, q2, q3, q4]) {
    const roll = Math.atan2(
        2 * (q1 * q2 + q3 * q4),
        1 - 2 * (q2 * q2 + q3 * q3),
    );
    // rounding can take the sine a little past 1, straight up or down
    const sinPitch = 2 * (q1 * q3 - q4 * q2);
    const pitch = Math.asin(Math.max(-1, Math.min(1, sinPitch)));
    const yaw = Math.atan2(
        2 * (q1 * q4 + q2 * q3),
        1 - 2 * (q3 * q3 + q4 * q4),
    );
    return [roll, pitch, yaw];
}

// Cesium turns a model (its front, glTF's +Z, is X here) around the axes of a local frame. With
// north, west and up as X, Y and Z, its heading, pitch and roll are ArduPilot's yaw, pitch and
// roll: clockwise from north, nose up and right side down.
const northWestUp = Transforms.localFrameToFixedFrameGenerator("north", "west");

// attitudes: { time: [q1, q2, q3, q4] } in quaternions, or { time: [roll, pitch, yaw] } in
// eulers, used when there are no quaternions. position is the vehicle's sampledPosition().
export function sampledOrientation({
    quaternions,
    eulers,
    points,
    position,
    toPosition,
    toTime,
}) {
    const sampled = new SampledProperty(Quaternion);
    const hasQuaternions = Object.keys(quaternions).length > 0;
    const attitudes = Object.entries(hasQuaternions ? quaternions : eulers);
    if (attitudes.length === 0) {
        return sampled;
    }
    // Each sample needs a reference position; outside the GPS time range the nearest end of
    // the trajectory is used
    const firstPosition = toPosition(points[0]);
    const lastPosition = toPosition(points.at(-1));
    for (const [timeMs, attitude] of attitudes) {
        if (!attitude) continue;
        const [roll, pitch, yaw] = hasQuaternions
            ? eulerAngles(attitude)
            : attitude;
        const time = toTime(timeMs);
        const positionAtTime =
            position.getValue(time) ||
            (Number(timeMs) < points[0][3] ? firstPosition : lastPosition);
        sampled.addSample(
            time,
            Transforms.headingPitchRollQuaternion(
                positionAtTime,
                new HeadingPitchRoll(yaw, pitch, roll),
                Ellipsoid.WGS84,
                northWestUp,
            ),
        );
    }
    return sampled;
}
