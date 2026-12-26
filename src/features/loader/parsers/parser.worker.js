// Worker.js
// Must stay the first import: registers this worker's message handler before the parsers' own
import { onMessage } from "./workerMessages";
import { MavlinkParser } from "./mavlinkParser";
import { DataflashLogParser } from "./dataflashLogParser";
import DjiParser from "./djiParser";
import { DATAFLASH_TYPES } from "./dataflashTypes";

let parser;

async function parse({ file, isTlog, isDji }) {
    if (isTlog) {
        parser = new MavlinkParser();
        parser.processData(file);
    } else if (isDji) {
        parser = new DjiParser();
        await parser.processData(file);
    } else {
        parser = new DataflashLogParser(true);
        parser.processData(file, DATAFLASH_TYPES);
    }
}

onMessage(async function (event) {
    if (event.data === null) {
        console.log("got bad file message!");
    } else if (event.data.action === "parse") {
        try {
            await parse(event.data);
        } catch (e) {
            console.error("could not read the log:", e);
            self.postMessage({ error: e.message });
        }
    } else if (event.data.action === "loadType") {
        if (!parser) {
            console.log("parser not ready");
            return;
        }
        try {
            parser.loadType(event.data.type.split("[")[0]);
        } catch (e) {
            // e.g. a type the log does not contain; the page times out waiting for it
            console.warn(`could not load message type ${event.data.type}:`, e);
        }
    } else if (event.data.action === "trimFile") {
        parser.trimFile(event.data.time);
    }
});
