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

function fromQuaternion([q1, q2, q3, q4]) {
    const roll = Math.atan2(
        2 * (q1 * q2 + q3 * q4),
        1 - 2 * (q2 * q2 + q3 * q3),
    );
    let pitch = Math.asin(2 * (q1 * q3 - q4 * q2));
    if (Number.isNaN(pitch)) pitch = 0;
    const yaw = Math.atan2(
        2 * (q1 * q4 + q2 * q3),
        1 - 2 * (q3 * q3 + q4 * q4),
    );
    // Signs and roll offset are ad hoc for the models' axes (https://github.com/igoutta/UAVLogViewer/issues/3)
    return new HeadingPitchRoll(-yaw, -pitch, roll - Math.PI);
}

// The angles are in radians
function fromEuler([roll, pitch, yaw]) {
    return new HeadingPitchRoll(yaw, pitch, roll);
}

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
    const toHeadingPitchRoll = hasQuaternions ? fromQuaternion : fromEuler;
    const toFixedFrame = Transforms.localFrameToFixedFrameGenerator(
        "north",
        hasQuaternions ? "east" : "west",
    );
    // Each sample needs a reference position; outside the GPS time range the nearest end of
    // the trajectory is used
    const firstPosition = toPosition(points[0]);
    const lastPosition = toPosition(points.at(-1));
    for (const [timeMs, attitude] of attitudes) {
        if (!attitude) continue;
        const time = toTime(timeMs);
        const positionAtTime =
            position.getValue(time) ||
            (Number(timeMs) < points[0][3] ? firstPosition : lastPosition);
        sampled.addSample(
            time,
            Transforms.headingPitchRollQuaternion(
                positionAtTime,
                toHeadingPitchRoll(attitude),
                Ellipsoid.WGS84,
                toFixedFrame,
            ),
        );
    }
    return sampled;
}
