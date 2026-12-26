import ColorCoderRange from "@/features/scene/lib/colorCoderRange.js";

const RANGES = { time_boot_ms: [0, 1000, 2000], Dist: [0, 5, 10] };

describe("track colored by the rangefinder", () => {
    test.each(["RFND", "RFND[0]", "RFND[1]"])(
        "reads %s: red when shallow, blue when deep",
        (message) => {
            const coder = new ColorCoderRange(
                { messages: { [message]: RANGES } },
                message,
            );
            expect(coder.requiredMessages).toEqual([message]);
            expect(coder.getColor(0)).toMatchObject({ red: 1, blue: 0 });
            expect(coder.getColor(1000)).toMatchObject({ red: 0.5, blue: 0.5 });
            expect(coder.getColor(2000)).toMatchObject({ red: 0, blue: 1 });
            // back in time
            expect(coder.getColor(0)).toMatchObject({ red: 1, blue: 0 });
        },
    );
});
