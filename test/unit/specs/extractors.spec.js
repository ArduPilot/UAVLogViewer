import { DataflashDataExtractor } from "@/features/loader/extractors/dataflashDataExtractor";
import { DjiDataExtractor } from "@/features/loader/extractors/djiDataExtractor";
import {
    MavlinkDataExtractor,
    VEHICLE_TYPES,
} from "@/features/loader/extractors/mavlinkDataExtractor";
import { mavlink20 as mavlink } from "@/shared/lib/mavlink.js";

const api = (extractor) =>
    Object.getOwnPropertyNames(extractor)
        .filter((name) => name.startsWith("extract"))
        .sort((a, b) => a.localeCompare(b));

// ArduRover also runs the boats: vehicleWithFrame tells them apart
test("the DataFlash vehicle comes from the firmware's name", () => {
    const vehicle = (text) =>
        DataflashDataExtractor.extractVehicleType({ MSG: { Message: [text] } });
    expect(vehicle("ArduRover V4.6.3 (3fc7011a)")).toBe("rover");
    expect(vehicle("ArduCopter V4.6.3 (3fc7011a)")).toBe("copter");
    expect(vehicle("ArduPlane V4.6.3 (3fc7011a)")).toBe("airplane");
});

// Layout.vue and CesiumViewer.vue call them without knowing the log type
test("the three extractors have the same methods", () => {
    expect(api(MavlinkDataExtractor)).toEqual(api(DataflashDataExtractor));
    expect(api(DjiDataExtractor)).toEqual(api(DataflashDataExtractor));
});

test("the vehicle types have MAVLink's numbers", () => {
    for (const [name, number] of Object.entries(VEHICLE_TYPES)) {
        expect(mavlink[`MAV_TYPE_${name}`], name).toBe(number);
    }
});
