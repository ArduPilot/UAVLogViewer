import { ClockRange, JulianDate } from "cesium";
import { DateTime } from "luxon";

import { logStartTime, zoneOfFlight } from "@/shared/lib/flightTime.js";

const addSeconds = (time, seconds) =>
    JulianDate.addSeconds(time, seconds, new JulianDate());

// The times of the flight: between the log's (ms, as in the plots) and Cesium's (JulianDate).
export class FlightClock {
    // the flight, and the part of it on the timeline; undefined until setFlight()
    start = undefined;
    stop = undefined;
    shownStart = undefined;
    shownStop = undefined;
    // the log time at start
    startMs = 0;
    // whether the log says when it was; otherwise the date is made up
    hasLogTime = false;
    // time zone where the flight was, null if unknown
    zone = null;

    // points: [longitude, latitude, altitude, time]
    setFlight(points, metadata) {
        const times = points.map((point) => point[3]);
        const min = (a, b) => Math.min(a, b);
        const max = (a, b) => Math.max(a, b);
        this.startMs = times.reduce(min);
        const timespan = times.reduce(max) - this.startMs;

        const start = new Date(logStartTime(metadata) + this.startMs);
        this.hasLogTime = !Number.isNaN(start.getTime());
        this.start = JulianDate.fromDate(
            this.hasLogTime ? start : new Date(2015, 2, 25, 16),
        );
        this.stop = addSeconds(this.start, Math.round(timespan / 1000));
        this.show(this.start, this.stop);
        this.zone = zoneOfFlight(points);
        return [this.startMs, this.startMs + timespan];
    }

    // whether the timeline shows the whole flight (to the second)
    get showsAll() {
        const same = (a, b) =>
            Math.abs(JulianDate.secondsDifference(a, b)) <= 1;
        return (
            this.start !== undefined &&
            same(this.start, this.shownStart) &&
            same(this.stop, this.shownStop)
        );
    }

    // the timeline shows this part of the flight
    show(start, stop) {
        this.shownStart = start;
        this.shownStop = stop;
    }

    // An arrow function, to be passed around
    toTime = (ms) => addSeconds(this.start, (ms - this.startMs) / 1000);

    toMs(time) {
        return (
            this.startMs + JulianDate.secondsDifference(time, this.start) * 1000
        );
    }

    // Cesium's clock plays the flight, over and over
    play(clock) {
        clock.startTime = this.start.clone();
        clock.stopTime = this.stop.clone();
        clock.clockRange = ClockRange.LOOP_STOP;
        clock.multiplier = 1;
    }

    // The part of the flight on the timeline plays over and over, too
    keepInView(clock) {
        const { currentTime } = clock;
        if (
            JulianDate.lessThan(currentTime, this.shownStart) ||
            JulianDate.greaterThan(currentTime, this.shownStop)
        ) {
            clock.currentTime = this.shownStart.clone();
        }
    }

    // The dates and times of the dial and the timeline are those of the place of the flight, as in
    // the plots
    dateLabel(time) {
        return this.local(time).toFormat("MMM d yyyy");
    }

    // with milliseconds only where the timeline is zoomed in enough to need them
    dateTimeLabel(time) {
        // the timeline adds up seconds: 29.9999999 is 30
        const local = this.local(addSeconds(time, 0.0005));
        const milliseconds = local.millisecond === 0 ? "" : ".SSS";
        return local.toFormat(`MMM d yyyy HH:mm:ss${milliseconds}`);
    }

    timeLabel(time) {
        const local = this.local(time);
        const offset = local.offsetNameShort || local.offsetNameLong;
        return `${local.toLocaleString(DateTime.TIME_SIMPLE)} (${offset})`;
    }

    local(time) {
        const dateTime = DateTime.fromISO(JulianDate.toIso8601(time));
        const zoned = this.zone ? dateTime.setZone(this.zone) : dateTime;
        // a zone newer than the browser's time zone data gives an invalid date: the browser's own
        // zone then. The names of the months are in English, as the rest of the app.
        return (zoned.isValid ? zoned : dateTime).setLocale("en");
    }
}
