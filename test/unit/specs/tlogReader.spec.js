import { mavlink20 as mavlink } from "@/shared/lib/mavlink.js";
import { MavlinkParser } from "@/features/loader/parsers/mavlinkParser.js";
import {
    plottableFields,
    TlogReader,
} from "@/features/loader/parsers/tlogReader.js";

const START = 1_800_000_000_000_000; // us since 1970

// the checksum of the packet without its last step, the type's own byte
const partialCrc = (bytes) => {
    let crc = 0xffff;
    for (const byte of bytes) {
        let t = byte ^ (crc & 0xff);
        t = (t ^ (t << 4)) & 0xff;
        crc = ((crc >> 8) ^ (t << 8) ^ (t << 3) ^ (t >> 4)) & 0xffff;
    }
    return crc;
};

function packet(type, payload, { seq = 0, flags = 0 } = {}) {
    const id = mavlink.nameMap[type];
    const content = [
        payload.length,
        flags,
        0,
        seq,
        1,
        1,
        id & 0xff,
        (id >> 8) & 0xff,
        id >> 16,
        ...payload,
    ];
    const crc = partialCrc([...content, mavlink.map[id].crc_extra]);
    const signature = flags === 1 ? new Array(13).fill(0xfd) : [];
    return [0xfd, ...content, crc & 0xff, crc >> 8, ...signature];
}

// each packet after its time, one every second
function tlog(...packets) {
    const bytes = packets.flatMap((data, i) => {
        const time = Buffer.alloc(8);
        time.writeBigUInt64BE(BigInt(START + i * 1e6));
        return [...time, ...data];
    });
    return Uint8Array.from(bytes).buffer;
}

function payloadOf(size, write) {
    const payload = Buffer.alloc(size);
    write(payload);
    return [...payload];
}

const attitude = (roll) =>
    payloadOf(28, (p) => {
        p.writeUInt32LE(1234, 0);
        p.writeFloatLE(roll, 4);
    });

test("reads the packets of a type as columns, with the time they arrived", () => {
    const reader = new TlogReader(
        tlog(
            packet("ATTITUDE", attitude(0.5)),
            packet("ATTITUDE", attitude(-0.25)),
        ),
    );
    expect(reader.scan()).toEqual(["ATTITUDE"]);
    const { roll, yaw, time_boot_ms: time } = reader.readType("ATTITUDE");
    expect(roll).toEqual([0.5, -0.25]);
    expect(yaw).toEqual([0, 0]);
    expect(time).toEqual([0, 1000]);
    expect(reader.startTime).toBe(START / 1000);
    expect(reader.readType("HEARTBEAT")).toBeNull();
});

test("the fields after a list have their own values, and lists are lists", () => {
    // <iih10HhBBBbiB4HBI, sent without the zeros at its end
    const battery = payloadOf(36, (p) => {
        p.writeInt32LE(1500, 0); // current_consumed
        p.writeInt16LE(2500, 8); // temperature
        [4100, 4101, 4102].forEach((v, i) => p.writeUInt16LE(v, 10 + i * 2));
        p.writeInt16LE(3718, 30); // current_battery
        p[32] = 2; // id
        p.writeInt8(79, 35); // battery_remaining
    });
    const reader = new TlogReader(tlog(packet("BATTERY_STATUS", battery)));
    reader.scan();
    expect(reader.readType("BATTERY_STATUS")).toMatchObject({
        id: [2],
        voltages: [[4100, 4101, 4102, 0, 0, 0, 0, 0, 0, 0]],
        current_battery: [3718],
        current_consumed: [1500],
        temperature: [2500],
        battery_remaining: [79],
        fault_bitmask: [0],
    });
    expect(plottableFields("BATTERY_STATUS")).toEqual(
        expect.arrayContaining(["id", "voltages[0]", "voltages[9]"]),
    );
    // the bytes of a file are not values to plot one by one
    expect(plottableFields("LOG_DATA")).toEqual(["id", "ofs", "count", "data"]);
});

test("a packet inside another one, as in a log being downloaded, is not a message", () => {
    const inner = packet("ATTITUDE", attitude(9));
    const logData = payloadOf(97, (p) => p.set(inner, 7));
    const reader = new TlogReader(
        tlog(packet("LOG_DATA", logData), packet("ATTITUDE", attitude(1))),
    );
    expect(reader.scan()).toEqual(["ATTITUDE", "LOG_DATA"]);
    expect(reader.readType("ATTITUDE").roll).toEqual([1]);
});

test("finds the packets whose checksum is 0 before its last step", () => {
    // 1 of each 65536; they were lost
    let n = 0;
    let data;
    do {
        const payload = attitude(0);
        payload.splice(24, 4, n & 0xff, (n >> 8) & 0xff, n >> 16, 1);
        data = packet("ATTITUDE", payload);
        n += 1;
    } while (partialCrc(data.slice(1, -2)) !== 0);
    expect(new TlogReader(tlog(data)).scan()).toEqual(["ATTITUDE"]);
});

test("goes on after damaged packets, signatures and a file cut short", () => {
    const damaged = packet("ATTITUDE", attitude(1));
    damaged[14] ^= 0xff;
    const data = tlog(
        damaged,
        packet("ATTITUDE", attitude(2), { flags: 1 }),
        packet("ATTITUDE", attitude(3)),
        packet("ATTITUDE", attitude(4)),
    );
    const reader = new TlogReader(data.slice(0, -5));
    reader.scan();
    expect(reader.readType("ATTITUDE").roll).toEqual([2, 3]);
});

test("the scan reports its progress, and the parser one that only goes up", () => {
    const packets = Array.from({ length: 500 }, (_, i) =>
        packet(i % 2 ? "ATTITUDE" : "HEARTBEAT", i % 2 ? attitude(i) : [0]),
    );
    const shown = [];
    self.postMessage = ({ percentage }) =>
        percentage !== undefined && shown.push(percentage);
    const parser = new MavlinkParser();
    parser.processData(tlog(...packets));
    expect(shown.length).toBeGreaterThan(40);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
    expect(shown.at(-1)).toBe(100);
});

test("cuts the log at the heartbeats, before their time", () => {
    const beat = packet("HEARTBEAT", [0]);
    const reader = new TlogReader(tlog(beat, beat, beat, beat));
    reader.scan();
    reader.readType("HEARTBEAT");
    const size = beat.length + 8;
    expect(reader.slice(500, 2500).byteOffset).toBe(size);
    expect(reader.slice(500, 2500)).toHaveLength(size * 2);
    expect(reader.slice(-1, 9000)).toHaveLength(size * 4);
    // before any view has a time range
    expect(reader.slice(-Infinity, Infinity)).toHaveLength(size * 4);
});
