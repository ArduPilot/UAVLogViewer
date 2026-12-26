import { Clock, Color, JulianDate } from "cesium";
import { FlightClock } from "@/features/scene/lib/flightClock.js";
import { modeGradient, zoomTimeline } from "@/features/scene/lib/timeline.js";

const HOUR = 3600e3;
const QUITO = [-78.5, -0.2, 0];
const at = (ms) => [...QUITO, ms];
const iso = (time) => JulianDate.toDate(time).toISOString();
function clockOf(times, metadata = { startTime: "2026-07-07T03:30:00Z" }) {
    const clock = new FlightClock();
    const range = clock.setFlight(times.map(at), metadata);
    return { clock, range };
}

test("the flight goes from its first point to its last, whatever their order", () => {
    const { clock, range } = clockOf([5000, 1000, 61000]);
    expect(range).toEqual([1000, 61000]);
    expect(iso(clock.start)).toBe("2026-07-07T03:30:01.000Z");
    expect(iso(clock.stop)).toBe("2026-07-07T03:31:01.000Z");
    expect(clock.hasLogTime).toBe(true);
});

test("log times and Cesium's go both ways, also after a day", () => {
    const { clock } = clockOf([1000, 30 * HOUR]);
    for (const ms of [0, 1000, 21 * HOUR, 25 * HOUR, 30 * HOUR]) {
        expect(clock.toMs(clock.toTime(ms))).toBeCloseTo(ms, 3);
    }
});

test("the dial and the timeline have the local date and time of the flight", () => {
    const { clock } = clockOf([0, 1000]);
    expect(clock.zone).toBe("America/Guayaquil");
    expect(clock.timeLabel(clock.start)).toMatch(/^10:30\sPM \(GMT-5\)$/u);
    // it was the 7th in UTC
    expect(clock.dateLabel(clock.start)).toBe("Jul 6 2026");
    expect(clock.dateTimeLabel(clock.start)).toBe("Jul 6 2026 22:30:00");
    const label = (ms) => clock.dateTimeLabel(clock.toTime(ms)).slice(11);
    expect(label(29999.9999)).toBe("22:30:30");
    expect(label(1250)).toBe("22:30:01.250");
});

test("a log without a date still plays", () => {
    const { clock } = clockOf([0, 1000], null);
    expect(clock.hasLogTime).toBe(false);
    expect(clock.toMs(clock.stop)).toBe(1000);
});

test("tells the whole flight from a part of it", () => {
    expect(new FlightClock().showsAll).toBe(false);
    const { clock } = clockOf([0, 100400]);
    expect(clock.showsAll).toBe(true);
    clock.show(clock.toTime(20000), clock.stop);
    expect(clock.showsAll).toBe(false);
});

test("the part on the timeline plays over and over", () => {
    const { clock } = clockOf([0, 100000]);
    const cesium = new Clock();
    clock.play(cesium);
    clock.show(clock.toTime(20000), clock.toTime(30000));
    const playedFrom = (ms) => {
        cesium.currentTime = clock.toTime(ms);
        clock.keepInView(cesium);
        return clock.toMs(cesium.currentTime);
    };
    expect(playedFrom(25000)).toBeCloseTo(25000);
    expect(playedFrom(30001)).toBeCloseTo(20000);
    expect(playedFrom(19000)).toBeCloseTo(20000);
});

test("the timeline has the colors of the modes it shows", () => {
    const changes = [
        [0, "A"],
        [100, "B"],
        [200, "C"],
    ];
    const colorAt = (time) =>
        [Color.RED, Color.LIME, Color.BLUE][Math.floor(time / 100)];
    const [a, b, c] = ["rgb(150, 0, 0)", "rgb(0, 150, 0)", "rgb(0, 0, 150)"];
    const gradient = (...range) => modeGradient(changes, colorAt, ...range);
    expect(gradient(50, 150)).toBe(
        `linear-gradient(to right, ${a} 0%, ${a} 50%, ${b} 50%, ${b} 100%)`,
    );
    // a mode that starts with the range, and the ones outside it
    expect(gradient(100, 150)).toBe(
        `linear-gradient(to right, ${b} 0%, ${b} 100%)`,
    );
    expect(gradient(250, 300)).toBe(
        `linear-gradient(to right, ${c} 0%, ${c} 100%)`,
    );
    expect(modeGradient([], colorAt, 0, 1)).toBeNull();
});

test("the timeline zooms only to another range", () => {
    const { clock } = clockOf([0, 100000]);
    const timeline = {
        _startJulian: clock.start,
        _endJulian: clock.stop,
        zoomTo: vi.fn(),
    };
    zoomTimeline(timeline, clock.toTime(400), clock.toTime(99500));
    expect(timeline.zoomTo).not.toHaveBeenCalled();
    zoomTimeline(timeline, clock.toTime(20000), clock.stop);
    expect(timeline.zoomTo).toHaveBeenCalledOnce();
});
