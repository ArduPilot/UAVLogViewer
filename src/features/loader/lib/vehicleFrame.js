// FRAME_CLASS of Copter: the ones with a model of their own
const COPTERS = new Map([
    [2, "hexacopter"],
    [6, "helicopter"],
    [11, "helicopter"], // two main rotors
]);
const QUAD = 1;
// FRAME_CLASS of Rover
const BOAT = 2;
// FRAME_TYPE
const PLUS = 0;

function copterFrame(frameClass, frameType) {
    if (frameClass === QUAD) {
        return frameType === PLUS ? "quadcopter+" : "quadcopterx";
    }
    return COPTERS.get(frameClass) ?? "copter";
}

// A plane with lift motors. A tailsitter has them too, but it looks like a plane.
function isQuadPlane(params) {
    const isTailsitter = params?.get("Q_TAILSIT_ENABLE") > 0;
    return params?.get("Q_ENABLE") > 0 && !isTailsitter;
}

// The type in the log, made precise with the frame in the parameters. A "quadcopter"
// is known to be a quad; a "copter" can have any number of motors, and a "rover" can
// be a boat, which runs the same firmware.
export function vehicleWithFrame(type, params) {
    const frameClass = params?.get("FRAME_CLASS");
    const frameType = params?.get("FRAME_TYPE");
    if (type === "quadcopter") {
        return copterFrame(QUAD, frameType);
    }
    if (type === "copter") {
        return copterFrame(frameClass, frameType);
    }
    if (type === "rover" && frameClass === BOAT) {
        return "boat";
    }
    if (type === "airplane" && isQuadPlane(params)) {
        return "quadplane";
    }
    return type;
}
