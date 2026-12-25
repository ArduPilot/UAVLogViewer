import "@/shared/lib/mavextra/mavextra";
import "@/shared/lib/mavextra/mymavextra";

// Expected values computed with pymavlink 2.4.50 (mavextra.py) from the same samples; the
// magnetic ones with this app's field tables, which are older than pymavlink's
const GPS = { Status: 3, Lat: -35.3632621, Lng: 149.1652374, Alt: 584 };
const GPS_RAW_INT = { fix_type: 3, lat: -353632621, lon: 1491652374, cog: 0 };
const ATT = { Roll: 5, Pitch: -3, Yaw: 80 };
const MAG = { MagX: 120, MagY: -230, MagZ: -480 };

const expectVector = (actual, expected) => {
    expect(actual.x).toBeCloseTo(expected[0], 2);
    expect(actual.y).toBeCloseTo(expected[1], 2);
    expect(actual.z).toBeCloseTo(expected[2], 2);
};

beforeEach(() => globalThis.resetFilterState());

test("gravity, from MAVLink and DataFlash", () => {
    expect(globalThis.gravity({ xacc: 12, yacc: -40, zacc: -998 })).toBeCloseTo(
        9.79895,
        4,
    );
    expect(
        globalThis.gravity({ AccX: 0.1, AccY: 0.2, AccZ: -9.7 }),
    ).toBeCloseTo(9.70258, 4);
});

test("magnetic field expected from the magnetometer's heading", () => {
    expect(globalThis.mag_yaw(GPS, ATT, MAG)).toBeCloseTo(64.73163, 3);
    expectVector(
        globalThis.expected_mag_yaw(GPS, ATT, MAG),
        [118.75171, -234.13736, -516.9779],
    );
});

test("earth field error, also after a log from another place", () => {
    const NKF2 = { MN: 250, ME: 50, MD: -500 };
    expectVector(
        globalThis.earth_field_error(GPS, NKF2),
        [17.23543, -2.25255, 28.4683],
    );
    globalThis.resetFilterState();
    const other = globalThis.expected_earth_field({ ...GPS, Lat: 0, Lng: -78 });
    expect(other.z).toBeGreaterThan(0);
});

test("distances", () => {
    const other = { Status: 3, Lat: -35.36, Lng: 149.17, Alt: 604 };
    expect(globalThis.distance_two(GPS, other)).toBeCloseTo(563.99567, 3);
    expect(globalThis.distance_two(GPS, other, false)).toBeCloseTo(
        Math.hypot(563.99567, 20),
        3,
    );
    const noFix = { fix_type: 1, lat: 0, lon: 0, cog: 0 };
    const away = { fix_type: 3, lat: -353600000, lon: 1491700000, cog: 0 };
    expect(globalThis.distance_home(noFix)).toBe(0);
    expect(globalThis.distance_home(GPS_RAW_INT)).toBe(0);
    expect(globalThis.distance_home(away)).toBeCloseTo(563.99567, 3);
});

test("diff and delta", () => {
    expect([5, 8, 6].map((v) => globalThis.diff(v, "k"))).toEqual([0, 3, -2]);
    expect([5, 8, 6].map((v) => globalThis.delta(v, "k"))).toEqual([0, 3, -2]);
    expect(globalThis.delta(5, "t", 1e6)).toBe(0);
    expect(globalThis.delta(8, "t", 1.5e6)).toBeCloseTo(6);
});

test("body rates from the simulator", () => {
    const rates = [
        { Roll: 1, Pitch: 2, Yaw: 30, TimeUS: 1000000 },
        { Roll: 1.5, Pitch: 1, Yaw: 32, TimeUS: 1100000 },
        { Roll: 2.5, Pitch: 0.5, Yaw: 33, TimeUS: 1200000 },
    ].map((sample) => globalThis.sim_body_rates(sample));
    expectVector(rates[0], [0, 0, 0]);
    expectVector(rates[1], [0.08117, -0.16534, 0.35346]);
    expectVector(rates[2], [0.17301, -0.07957, 0.17817]);
});
