import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { XMLParser } from "fast-xml-parser";

const ID = "virtual:message-docs";

// The last one describes a message that they share, unless another says something else about it
const VEHICLES = ["plane", "copter", "tracker", "rover", "sub"];

// The messages of one of ArduPilot's XML files, as { ATT: { doc, Roll, Pitch, ... } }
function readDocs(file) {
    // attributes (message and field names) come back as "@_name"
    const parser = new XMLParser({ ignoreAttributes: false });
    const { logformat } = parser.parse(
        readFileSync(file, "utf8"),
    ).loggermessagefile;
    const docs = {};
    for (const message of logformat) {
        // a message with one field has it alone, not in an array
        const fields = [message.fields.field ?? []].flat();
        docs[message["@_name"]] = {
            doc: message.description,
            ...Object.fromEntries(
                fields.map((field) => [field["@_name"], field.description]),
            ),
        };
    }
    return docs;
}

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// { common: { ATT: ... }, plane: { CTUN: ... }, ... }: the messages of every vehicle, and for each
// one those that mean something else in it
function mergeDocs(docsByVehicle) {
    const common = Object.assign({}, ...Object.values(docsByVehicle));
    const merged = { common };
    for (const [vehicle, docs] of Object.entries(docsByVehicle)) {
        merged[vehicle] = Object.fromEntries(
            Object.entries(docs).filter(
                ([type, doc]) => !isSame(doc, common[type]),
            ),
        );
    }
    return merged;
}

// Vite plugin: `import docs from "virtual:message-docs"` gives the descriptions of the log messages
// in the XML files of this folder, merged. They are 2.4 MB that repeat each other: the app gets
// 0.13 MB and does not parse XML when it starts.
export default function messageDocs() {
    return {
        name: "message-docs",
        resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
        load(id) {
            if (id !== `\0${ID}`) {
                return undefined;
            }
            const docs = {};
            for (const vehicle of VEHICLES) {
                const file = fileURLToPath(
                    new URL(`${vehicle}.xml`, import.meta.url),
                );
                this.addWatchFile(file);
                docs[vehicle] = readDocs(file);
            }
            const json = JSON.stringify(JSON.stringify(mergeDocs(docs)));
            return `export default JSON.parse(${json});`;
        },
    };
}
