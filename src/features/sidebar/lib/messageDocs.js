import docs from "virtual:message-docs";

// ArduPilot's name for the firmware of each vehicle (see vehicleWithFrame) that describes some
// messages its own way
const FIRMWARE = new Map([
    ["airplane", "plane"],
    ["quadplane", "plane"],
    ["copter", "copter"],
    ["quadcopter+", "copter"],
    ["quadcopterx", "copter"],
    ["hexacopter", "copter"],
    ["helicopter", "copter"],
]);

function docsOf(vehicle, type) {
    // instances (GPYW[1]) are described once, without their number
    const [name] = type.split("[");
    return docs[FIRMWARE.get(vehicle)]?.[name] ?? docs.common[name];
}

export function typeDoc(vehicle, type) {
    return docsOf(vehicle, type)?.doc ?? "";
}

export function fieldDoc(vehicle, type, field) {
    return docsOf(vehicle, type)?.[field.split("[")[0]] ?? "";
}
