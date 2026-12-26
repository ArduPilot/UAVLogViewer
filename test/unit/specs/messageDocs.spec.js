import { readFileSync } from "node:fs";
import { fieldDoc, typeDoc } from "@/features/sidebar/lib/messageDocs.js";

test("messages and fields are described, also those of an instance", () => {
    expect(typeDoc("copter", "ATT")).toBe("Canonical vehicle attitude");
    expect(fieldDoc("copter", "ATT", "Roll")).toBe("achieved vehicle roll");
    expect(typeDoc("copter", "GPS[1]")).toBe(typeDoc("copter", "GPS"));
    expect(typeDoc("copter", "NOPE")).toBe("");
    expect(fieldDoc("copter", "ATT", "Nope")).toBe("");
    expect(fieldDoc("copter", "NOPE", "Nope")).toBe("");
});

test("a message that two vehicles share has the description of the log's", () => {
    // only Plane's CTUN has the angles
    expect(fieldDoc("airplane", "CTUN", "NavRoll")).not.toBe("");
    expect(fieldDoc("quadplane", "CTUN", "NavRoll")).not.toBe("");
    expect(fieldDoc("quadcopterx", "CTUN", "NavRoll")).toBe("");
    expect(fieldDoc("quadcopterx", "CTUN", "ThH")).not.toBe("");
    expect(typeDoc("copter", "GUIP")).not.toBe(typeDoc("rover", "GUIP"));
});

test.each([
    ["airplane", "plane"],
    ["copter", "copter"],
    ["tracker", "tracker"],
    ["rover", "rover"],
    ["submarine", "sub"],
])("%s: everything %s.xml describes is there", (vehicle, file) => {
    const xml = new DOMParser().parseFromString(
        readFileSync(`src/assets/logmetadata/${file}.xml`, "utf8"),
        "text/xml",
    );
    const text = (element) =>
        element.querySelector(":scope > description")?.textContent.trim() ?? "";
    const wrong = [];
    for (const message of xml.querySelectorAll("logformat")) {
        const type = message.getAttribute("name");
        if (typeDoc(vehicle, type) !== text(message)) {
            wrong.push(type);
        }
        for (const field of message.querySelectorAll("field")) {
            const name = field.getAttribute("name");
            if (fieldDoc(vehicle, type, name) !== text(field)) {
                wrong.push(`${type}.${name}`);
            }
        }
    }
    expect(wrong).toEqual([]);
});
