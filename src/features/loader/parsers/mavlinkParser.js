import { mavlink20 as mavlink } from "@/shared/lib/mavlink.js";
import { plottableFields, TlogReader } from "./tlogReader";
import {
    modeMappingAcm,
    modeMappingApm,
    modeMappingBlimp,
    modeMappingRover,
    modeMappingSub,
    modeMappingTracker,
} from "./modeMaps";

const vehicles = {
    1: "airplane", // Fixed wing aircraft.
    2: "quadcopter", // Quadrotor
    3: "copter", // Coaxial helicopter
    4: "helicopter", // Normal helicopter with tail rotor.
    5: "tracker", // Ground installation
    10: "rover", // Ground rover
    11: "boat", // Surface vessel, boat, ship
    12: "submarine", // Submarine
    13: "hexacopter", // Hexarotor
    14: "copter", // Octorotor
    15: "copter", // Tricopter
    19: "airplane", // Two-rotor VTOL using control surfaces in vertical operation in addition. Tailsitter.
    20: "airplane", // Quad-rotor VTOL using a V-shaped quad config in vertical operation. Tailsitter.
    21: "quadplane", // Tiltrotor VTOL
    22: "quadplane", // VTOL with separate motors to lift and to push
    23: "airplane",
    24: "airplane",
    25: "airplane",
    29: "copter", // Dodecarotor
    35: "copter", // Decarotor
};

// The mode table for each vehicle type, as pymavlink's AP_MAV_TYPE_MODE_MAP:
// every ArduPilot VTOL (a QuadPlane reports its Q_MAV_TYPE) runs Plane's modes
const MODE_MAPS = new Map([
    [mavlink.MAV_TYPE_QUADROTOR, modeMappingAcm],
    [mavlink.MAV_TYPE_HELICOPTER, modeMappingAcm],
    [mavlink.MAV_TYPE_HEXAROTOR, modeMappingAcm],
    [mavlink.MAV_TYPE_OCTOROTOR, modeMappingAcm],
    [mavlink.MAV_TYPE_DECAROTOR, modeMappingAcm],
    [mavlink.MAV_TYPE_DODECAROTOR, modeMappingAcm],
    [mavlink.MAV_TYPE_COAXIAL, modeMappingAcm],
    [mavlink.MAV_TYPE_TRICOPTER, modeMappingAcm],
    [mavlink.MAV_TYPE_FIXED_WING, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_DUOROTOR, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_QUADROTOR, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_TILTROTOR, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_RESERVED2, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_RESERVED3, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_RESERVED4, modeMappingApm],
    [mavlink.MAV_TYPE_VTOL_RESERVED5, modeMappingApm],
    [mavlink.MAV_TYPE_GROUND_ROVER, modeMappingRover],
    [mavlink.MAV_TYPE_SURFACE_BOAT, modeMappingRover],
    [mavlink.MAV_TYPE_ANTENNA_TRACKER, modeMappingTracker],
    [mavlink.MAV_TYPE_SUBMARINE, modeMappingSub],
    [mavlink.MAV_TYPE_AIRSHIP, modeMappingBlimp],
]);

function getModeString(mavtype, cmode, basemode) {
    if (mavtype === mavlink.MAV_TYPE_GCS) {
        return "";
    }
    const map = MODE_MAPS.get(mavtype);
    if (map === undefined) {
        if ((basemode & 4) > 0) {
            return "Auto";
        }
        if ((basemode & 8) > 0) {
            return "Guided";
        }
        if ((basemode & 16) > 0) {
            return "Stabilize";
        }
        return "Unknown";
    }
    // a mode newer than this table: show its number, as pymavlink does
    return map[cmode] ?? `Mode(${cmode})`;
}

// decoded with the log; the others, when a plot or a window needs them
const EAGER_TYPES = [
    "SYSTEM_TIME",
    "GLOBAL_POSITION_INT",
    "GPS_RAW_INT",
    "HEARTBEAT",
    "ATTITUDE",
    "AHRS",
    "PARAM_VALUE",
    "STATUSTEXT",
    "AHRS2",
    "AHRS3",
    "NAMED_VALUE_FLOAT",
];

// Part of the progress that is the scan of the file; the rest is the decoding
const SCAN_SHARE = 50;

// What the app adds to a type or expects in other units
const ADJUSTMENTS = {
    GLOBAL_POSITION_INT(columns) {
        columns.lat = columns.lat.map((lat) => lat / 10000000);
        columns.lon = columns.lon.map((lon) => lon / 10000000);
        columns.relative_alt = columns.relative_alt.map((alt) => alt / 1000);
    },
    HEARTBEAT(columns) {
        columns.asText = columns.type.map((type, i) =>
            getModeString(type, columns.custom_mode[i], columns.base_mode[i]),
        );
        columns.craft = columns.type.map((type) => vehicles[type]);
    },
};

export class MavlinkParser {
    constructor() {
        this.messages = {};
        this.reader = null;
    }

    extractStartTime() {
        return new Date(this.reader.startTime);
    }

    processData(data) {
        this.reader = new TlogReader(data);
        const availableMessages = this.reader.scan((part) =>
            self.postMessage({ percentage: part * SCAN_SHARE }),
        );
        for (const [i, type] of EAGER_TYPES.entries()) {
            this.decode(type);
            const decoded = i / EAGER_TYPES.length;
            self.postMessage({
                percentage: SCAN_SHARE + decoded * (100 - SCAN_SHARE),
            });
        }
        self.postMessage({ percentage: 100 });
        self.postMessage({ messages: this.messages });
        const messageTypes = {};
        for (const type of availableMessages) {
            const fields = plottableFields(type).filter(
                (e) => e !== "time_boot_ms" && e !== "time_usec",
            );
            const complexFields = {};
            for (const name of fields) {
                complexFields[name] = { name, units: "?", multiplier: 1 };
            }
            messageTypes[type] = {
                expressions: fields,
                units: null,
                multipiers: null,
                complexFields,
            };
        }
        const metadata = {
            startTime: this.extractStartTime(),
        };

        self.postMessage({ metadata });
        self.postMessage({ availableMessages: messageTypes });
        self.postMessage({ messagesDoneLoading: true });
        // self.postMessage({done: true})
        return { types: messageTypes, messages: this.messages };
    }

    trimFile([start, end]) {
        const part = this.reader.slice(start, end);
        const blob = new Blob([part], { type: "application/octet-stream" });
        self.postMessage({ url: URL.createObjectURL(blob) });
    }

    // false if the log has none
    decode(type) {
        const columns = this.reader.readType(type);
        if (columns === null) {
            return false;
        }
        ADJUSTMENTS[type]?.(columns);
        this.messages[type] = columns;
        return true;
    }

    loadType(type) {
        if (this.decode(type)) {
            self.postMessage({
                messageType: type,
                messageList: this.messages[type],
            });
        }
    }
}
