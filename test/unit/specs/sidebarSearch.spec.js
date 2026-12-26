import {
    isPresetFound,
    matchedParts,
    matches,
    searchWords,
} from "@/features/sidebar/lib/search.js";

test("every word has to be in the name, in any order and case", () => {
    const find = (name, text) => matches(name, searchWords(text));
    expect(find("ATT.Roll", "roll")).toBe(true);
    expect(find("ATT.Roll", "Roll att")).toBe(true);
    expect(find("ATT.Roll", "att.roll")).toBe(true);
    expect(find("GPS[0].Alt", "GPS[0]")).toBe(true);
    expect(find("GPS[1].Alt", "GPS[0]")).toBe(false);
    expect(find("ATT.Pitch", "att roll")).toBe(false);
    expect(find("anything", "  ")).toBe(true);
});

test("a preset is found by its folders too, and a folder by its presets", () => {
    const preset = { messages: [["ATT.Roll", 0]] };
    const folder = { Sub: { "Roll and Pitch": preset } };
    const find = (text) => isPresetFound(folder, "Attitude", searchWords(text));
    expect(find("attitude")).toBe(true);
    expect(find("sub pitch")).toBe(true);
    expect(find("yaw")).toBe(false);
});

test("the name comes in pieces that show what was found", () => {
    const show = (text, search) =>
        matchedParts(text, searchWords(search))
            .map(({ text: part, matched }) => (matched ? `[${part}]` : part))
            .join("");
    expect(show("Attitude", "att")).toBe("[Att]itude");
    expect(show("Roll", "att.roll")).toBe("[Roll]");
    expect(show("DesRollRate", "r")).toBe("Des[R]oll[R]ate");
    expect(show("GPS (1)", "(1)")).toBe("GPS [(1)]");
    expect(show("Messages", "")).toBe("Messages");
});
