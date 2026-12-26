import { frameTimes } from "@/features/loader/parsers/dataflashLogParser.js";

test("a replay message has the time of the frame it is in", () => {
    const frames = [100, 200, 300];
    const times = [1, 2.5, 4];
    // before the first frame, two in the first, none in the second, one in the third
    expect([...frameTimes([50, 110, 190, 350], frames, times)]).toEqual([
        1, 1, 1, 4,
    ]);
    expect(frameTimes([], frames, times)).toHaveLength(0);
});
