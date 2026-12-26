import MessageViewer from "@/features/widgets/instances/MessageViewer.vue";
import { DataflashDataExtractor } from "@/features/loader/extractors/dataflashDataExtractor.js";
import { MavlinkDataExtractor } from "@/features/loader/extractors/mavlinkDataExtractor.js";

const { level } = MessageViewer.methods;

test("each severity has its name and color", () => {
    expect([0, 3, 4, 5, 7].map((severity) => level(severity).color)).toEqual([
        "error",
        "error",
        "warning",
        "notice",
        "debug",
    ]);
    expect(level(6)).toEqual({ name: "Info" });
});

test("a DataFlash message has no level, so it does not look like an emergency", () => {
    const [[time, severity, text]] = DataflashDataExtractor.extractTextMessages(
        {
            MSG: { time_boot_ms: [5], Message: ["Throttle armed"] },
        },
    );
    expect([time, text]).toEqual([5, "Throttle armed"]);
    expect(level(severity)).toEqual({});
});

test("a telemetry message keeps its level and loses MAVLink's padding", () => {
    const messages = MavlinkDataExtractor.extractTextMessages({
        STATUSTEXT: {
            time_boot_ms: [7],
            severity: [4],
            text: ["Airspeed 1 warning\0\0\0"],
        },
    });
    expect(messages).toEqual([[7, 4, "Airspeed 1 warning"]]);
});

test("all the messages show until the time moves, then only the earlier ones", () => {
    const textMessages = [[5], [20], [90]];
    const shown = (cursorTime) =>
        MessageViewer.computed.filteredData.call({
            dependOnParams() {},
            state: { textMessages },
            cursorTime,
        });
    expect(shown(MessageViewer.data().cursorTime)).toEqual(textMessages);
    expect(shown(0)).toEqual([]);
    expect(shown(21)).toEqual([[5], [20]]);
});
