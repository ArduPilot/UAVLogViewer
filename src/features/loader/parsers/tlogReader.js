import { mavlink20 as mavlink } from "@/shared/lib/mavlink.js";

const V1 = 0xfe;
const V2 = 0xfd;
const CRC_LENGTH = 2;
const SIGNATURE_LENGTH = 13;
const SIGNED = 0x01; // of the incompatibility flags
const TIMESTAMP_LENGTH = 8; // before each packet, written by the ground station
// Timestamps this long after the start of the log are corrupt
const MAX_LOG_TIME = 8640000000; // 100 days, in ms
// Longer lists of bytes are pieces of files (LOG_DATA, FILE_TRANSFER_PROTOCOL), not values
const MAX_BYTES_LIST = 16;

// CRC-16/MCRF4XX, by byte
const CRC_TABLE = Uint16Array.from({ length: 256 }, (_, byte) => {
    const t = (byte ^ (byte << 4)) & 0xff;
    return (t << 8) ^ (t << 3) ^ (t >> 4);
});

const crcStep = (crc, byte) => (crc >> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];

// how to read each type of the format strings: [bytes, function]; the numbers are little-endian
const READERS = {
    c: [1, (view, at) => String.fromCharCode(view.getUint8(at))],
    b: [1, (view, at) => view.getInt8(at)],
    B: [1, (view, at) => view.getUint8(at)],
    h: [2, (view, at) => view.getInt16(at, true)],
    H: [2, (view, at) => view.getUint16(at, true)],
    i: [4, (view, at) => view.getInt32(at, true)],
    I: [4, (view, at) => view.getUint32(at, true)],
    f: [4, (view, at) => view.getFloat32(at, true)],
    d: [8, (view, at) => view.getFloat64(at, true)],
    q: [8, (view, at) => Number(view.getBigInt64(at, true))],
    Q: [8, (view, at) => Number(view.getBigUint64(at, true))],
};

function textReader(length) {
    return (view, at) => {
        let text = "";
        for (let i = 0; i < length; i++) {
            text += String.fromCharCode(view.getUint8(at + i));
        }
        return text;
    };
}

function listReader(read, size, length) {
    return (view, at) =>
        Array.from({ length }, (_, i) => read(view, at + i * size));
}

// What the payload has, in its own order, from a format such as "<iih10HhB4HBI": the position of
// each value or list, and how to read it
function payloadLayout(format) {
    const parts = [];
    let at = 0;
    // "<" is for little-endian, which all of them are; then a number, if any, and a letter
    for (const part of format.slice(1).split(/(?<=[a-zA-Z])/)) {
        const type = part.at(-1);
        const count = part.slice(0, -1);
        const length = Number(count || 1);
        if (type === "s") {
            parts.push({ at, read: textReader(length) });
            at += length;
            continue;
        }
        const [size, read] = READERS[type];
        const isList =
            count !== "" && !(type === "B" && length > MAX_BYTES_LIST);
        parts.push(
            isList
                ? { at, read: listReader(read, size, length), length }
                : { at, read },
        );
        at += size * length;
    }
    return { parts, size: at };
}

function nameOf(id) {
    return Object.keys(mavlink.nameMap).find(
        (name) => mavlink.nameMap[name] === id,
    );
}

// The names a message's fields have in the menu: one for each value of a list
export function plottableFields(type) {
    const { format, order_map: order } = mavlink.map[mavlink.nameMap[type]];
    const { parts } = payloadLayout(format);
    return mavlink.messageFields[type].flatMap((field, i) => {
        const { length = 0 } = parts[order[i]];
        return length > 1
            ? Array.from({ length }, (_, n) => `${field}[${n}]`)
            : [field];
    });
}

// Reads a tlog: MAVLink packets, each one after the time it arrived. The whole file is scanned
// once, to know where the packets of each type are; the types are decoded when needed, straight
// into columns. Nothing here creates an object for each packet: a log has millions.
export class TlogReader {
    constructor(data) {
        // an ArrayBuffer, or a view of one (Node's)
        const { buffer = data, byteOffset = 0, byteLength } = data;
        this.bytes = new Uint8Array(buffer, byteOffset, byteLength);
        this.view = new DataView(buffer, byteOffset, byteLength);
        this.offsets = new Map(); // message id -> where its packets start
        this.startTime = null; // ms since 1970
    }

    // The packet at a position: its message id and its end, or null if there is none. Its bytes
    // may be there by chance, so the checksum decides.
    packetAt(at) {
        const { bytes } = this;
        const isV2 = bytes[at] === V2;
        const start = at + (isV2 ? 10 : 6);
        const crcAt = start + bytes[at + 1];
        if (crcAt + CRC_LENGTH > bytes.length) {
            return null;
        }
        const id = isV2
            ? bytes[at + 7] | (bytes[at + 8] << 8) | (bytes[at + 9] << 16)
            : bytes[at + 5];
        const definition = mavlink.map[id];
        if (definition === undefined) {
            return null;
        }
        let crc = 0xffff;
        for (let i = at + 1; i < crcAt; i++) {
            crc = crcStep(crc, bytes[i]);
        }
        crc = crcStep(crc, definition.crc_extra);
        if (crc !== this.view.getUint16(crcAt, true)) {
            return null;
        }
        const isSigned = isV2 && bytes[at + 2] & SIGNED;
        return {
            id,
            end: crcAt + CRC_LENGTH + (isSigned ? SIGNATURE_LENGTH : 0),
        };
    }

    // Finds the packets, and returns the names of their types. onProgress gets 0 to 1.
    scan(onProgress = () => {}) {
        const { bytes } = this;
        const step = bytes.length / 50;
        let nextReport = step;
        let at = 0;
        while (at < bytes.length) {
            const isStart = bytes[at] === V2 || bytes[at] === V1;
            const packet = isStart ? this.packetAt(at) : null;
            if (packet === null) {
                at += 1;
                continue;
            }
            if (!this.offsets.has(packet.id)) {
                this.offsets.set(packet.id, []);
            }
            this.offsets.get(packet.id).push(at);
            // past its content, which may have other packets inside (a log being downloaded)
            at = packet.end;
            if (at > nextReport) {
                onProgress(at / bytes.length);
                nextReport = at + step;
            }
        }
        return [...this.offsets.keys()].sort((a, b) => a - b).map(nameOf);
    }

    // When the packet arrived, in ms since 1970: microseconds, big-endian, before it. The packet at
    // the start of a file without them reads as 0.
    timeOf(offset) {
        return offset >= TIMESTAMP_LENGTH
            ? Number(this.view.getBigUint64(offset - TIMESTAMP_LENGTH)) / 1000
            : 0;
    }

    // Every packet of a type as columns, one array for each field, or null if there are none.
    // time_boot_ms is the time since the first packet of the first type that is read.
    readType(type) {
        const id = mavlink.nameMap[type];
        const all = this.offsets.get(id);
        if (all === undefined) {
            return null;
        }
        this.startTime ??= this.timeOf(all[0]);
        const times = [];
        const offsets = [];
        for (const offset of all) {
            const time = this.timeOf(offset) - this.startTime;
            if (time < MAX_LOG_TIME) {
                times.push(time);
                offsets.push(offset);
            }
        }
        if (offsets.length === 0) {
            return null;
        }
        return { ...this.readFields(type, offsets), time_boot_ms: times };
    }

    readFields(type, offsets) {
        const { format, order_map: order } = mavlink.map[mavlink.nameMap[type]];
        const { parts, size } = payloadLayout(format);
        // MAVLink 2 leaves out the zeros at the end of a payload: each one is read from a copy
        // with its whole size
        const payload = new Uint8Array(Math.max(size, 256));
        const view = new DataView(payload.buffer);
        const columns = {};
        const readings = mavlink.messageFields[type].map((field, i) => {
            const values = [];
            columns[field] = values;
            return { values, ...parts[order[i]] };
        });
        for (const offset of offsets) {
            const start = offset + (this.bytes[offset] === V2 ? 10 : 6);
            payload.fill(0);
            payload.set(
                this.bytes.subarray(start, start + this.bytes[offset + 1]),
            );
            for (const { values, read, at } of readings) {
                values.push(read(view, at));
            }
        }
        return columns;
    }

    // The part of the file between two times (ms since the start of the log), cut at heartbeats
    // and before their timestamp, so that each packet keeps its own
    slice(start, end) {
        const heartbeats = this.offsets.get(mavlink.nameMap.HEARTBEAT) ?? [];
        const cutAfter = (limit) => {
            const offset = heartbeats.find((at) => {
                const time = this.timeOf(at) - this.startTime;
                return time > limit && time < MAX_LOG_TIME;
            });
            return offset === undefined
                ? undefined
                : Math.max(offset - TIMESTAMP_LENGTH, 0);
        };
        return this.bytes.subarray(cutAfter(start) ?? 0, cutAfter(end));
    }
}
