import DjiParser from "@/features/loader/parsers/djiParser.js";
import { findMessages } from "@/features/plot/lib/expressionEvaluator.js";

const frame = (seconds, pitch) => ({
    custom: { dateTime: `2026-01-01T00:00:0${seconds}Z` },
    gimbal: { pitch, mode: "FPV" },
    osd: { height: 10 * seconds },
});

vi.mock("dji-log-parser-js", () => ({
    DJILog: class {
        async fetchKeychains() {
            return [];
        }

        frames() {
            return [frame(0, -10), frame(1, -20)];
        }
    },
}));

test("the messages of a DJI log can be plotted by the names in the menu", async () => {
    const posted = {};
    self.postMessage = (message) => Object.assign(posted, message);
    await new DjiParser().processData(new ArrayBuffer(0));

    for (const type of Object.keys(posted.availableMessages)) {
        expect(findMessages(`${type}.x`)).toEqual([[type, "x"]]);
    }
    expect(posted.messages.GIMBAL.pitch).toEqual([-10, -20]);
    expect(posted.messages.GIMBAL.time_boot_ms).toEqual([0, 1000]);
    expect(posted.availableMessages.GIMBAL.expressions).toContain("pitch");
});
