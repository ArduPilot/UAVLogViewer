import { DataflashDataExtractor } from "@/features/loader/extractors/dataflashDataExtractor";
import { DjiDataExtractor } from "@/features/loader/extractors/djiDataExtractor";
import { MavlinkDataExtractor } from "@/features/loader/extractors/mavlinkDataExtractor";

const api = (extractor) =>
    Object.getOwnPropertyNames(extractor)
        .filter((name) => name.startsWith("extract"))
        .sort((a, b) => a.localeCompare(b));

// Layout.vue and CesiumViewer.vue call them without knowing the log type
test("the three extractors have the same methods", () => {
    expect(api(MavlinkDataExtractor)).toEqual(api(DataflashDataExtractor));
    expect(api(DjiDataExtractor)).toEqual(api(DataflashDataExtractor));
});
