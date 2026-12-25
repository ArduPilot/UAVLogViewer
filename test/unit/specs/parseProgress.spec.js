import { createParseProgress } from "@/features/loader/lib/parseProgress.js";

const run = (logType, messages) => messages.map(createParseProgress(logType));

describe("parse progress", () => {
    test("a DataFlash log's steps make one progress that only goes up", () => {
        const shown = run("bin", [
            { percentage: 40 },
            { percentage: 100 },
            // the units, decoded before the list of messages is known
            { percentage: 10 },
            { availableMessages: { ATT: {}, XKF4: {}, IMU: {} } },
            { percentage: 5 },
            { messageType: "ATT", messageList: {} },
            { percentage: 100 },
            { messageType: "XKF4[0]", messageList: {} },
            { messageType: "XKF4[1]", messageList: {} },
        ]);
        expect(shown).toEqual([20, 50, 50, 50, 50, 75, 75, 99, 99]);
    });

    test("a DataFlash log with none of the usual messages keeps its scan", () => {
        const shown = run("bin", [
            { percentage: 100 },
            { availableMessages: { IMU: {} } },
            { messageType: "IMU", messageList: {} },
        ]);
        expect(shown).toEqual([50, 50, 50]);
    });

    test("a tlog's progress is the parser's, up to 99", () => {
        const shown = run("tlog", [
            { percentage: 9 },
            { messages: {} },
            { percentage: 100 },
            { availableMessages: { ATTITUDE: {} } },
        ]);
        expect(shown).toEqual([9, 9, 99, 99]);
    });
});
