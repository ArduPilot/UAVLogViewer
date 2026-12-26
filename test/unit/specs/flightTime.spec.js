import { logStartTime, zoneOfFlight } from "@/shared/lib/flightTime.js";
import { DataflashDataExtractor } from "@/features/loader/extractors/dataflashDataExtractor.js";
import { MavlinkDataExtractor } from "@/features/loader/extractors/mavlinkDataExtractor.js";
import extractStartTime from "@/shared/lib/datetools.js";

describe("log start time and place", () => {
    test("metadata start time as milliseconds", () => {
        expect(logStartTime({ startTime: new Date(5000) })).toBe(5000);
        expect(logStartTime({ startTime: 5000 })).toBe(5000);
        expect(logStartTime(null)).toBeNaN();
    });

    test("time zone of the first trajectory point", () => {
        expect(zoneOfFlight([[-99.13, 19.43, 2240, 0]])).toBe(
            "America/Mexico_City",
        );
        expect(zoneOfFlight([])).toBeNull();
        expect(zoneOfFlight(undefined)).toBeNull();
    });

    test("positions before the GPS fix are not part of the flight", () => {
        const { trajectory } = MavlinkDataExtractor.extractTrajectory(
            {
                GLOBAL_POSITION_INT: {
                    time_boot_ms: [0, 1000, 2000],
                    // on the equator, the latitude can be 0
                    lat: [0.00001, 0, -0.1],
                    lon: [-0.00002, 37, 37],
                    alt: [0, 2800000, 2801000],
                    relative_alt: [0, 0, 1000],
                },
            },
            "GLOBAL_POSITION_INT",
        ).GLOBAL_POSITION_INT;
        expect(trajectory.map((point) => point[3])).toEqual([1000, 2000]);
        expect(zoneOfFlight(trajectory)).toBe("Africa/Nairobi");

        const { POS } = DataflashDataExtractor.extractTrajectory(
            {
                POS: {
                    time_boot_ms: [1000, 2000],
                    Lat: [12, -353600000],
                    Lng: [0, 1491700000],
                    Alt: [0, 584],
                },
            },
            "POS",
        );
        expect(POS.trajectory).toEqual([[149.17, -35.36, 584, 2000]]);
        expect(POS.startAltitude).toBe(584);
    });

    test("DataFlash start time is the time at boot", () => {
        // the first sample with a GPS time was logged 2 s after boot
        const gps = {
            time_boot_ms: [1000, 2000],
            GWk: [0, 2300],
            GMS: [0, 100000],
        };
        const gpsTime = (315964800 + 2300 * 7 * 86400 + 100) * 1000;
        // 18 leap seconds between GPS time and UTC
        expect(extractStartTime(gps).getTime()).toBe(gpsTime - 18000 - 2000);
    });
});
