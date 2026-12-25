import { DATAFLASH_TYPES } from "@/features/loader/parsers/dataflashTypes.js";

// Part of a DataFlash log's progress that is the scan of the file; the rest is the decoding
const SCAN_SHARE = 50;
// 100 is for the page, once it has extracted the flight data
const MAX_PARSING = 99;

// One percentage for the whole load, which only goes up. A tlog reports a single 0 to 100 %, but
// a DataFlash log reports one for the scan and another for each message type: there, every type
// decoded adds its part. Returns a function that takes each worker message and gives the
// percentage to show.
export function createParseProgress(logType) {
    const isDataflash = logType === "bin";
    let types = null;
    let pending = null;
    let shown = 0;

    const percentageOf = (data) => {
        if (data.percentage && !types) {
            return isDataflash
                ? (data.percentage * SCAN_SHARE) / 100
                : data.percentage;
        }
        if (data.messageType && types?.size) {
            // instances (XKF4[0], XKF4[1]) count once
            pending.delete(data.messageType.split("[")[0]);
            const decoded = 1 - pending.size / types.size;
            return SCAN_SHARE + (100 - SCAN_SHARE) * decoded;
        }
        return shown;
    };

    return (data) => {
        if (isDataflash && data.availableMessages) {
            types = new Set(
                DATAFLASH_TYPES.filter(
                    (type) => type in data.availableMessages,
                ),
            );
            pending = new Set(types);
        }
        shown = Math.max(shown, Math.min(percentageOf(data), MAX_PARSING));
        return shown;
    };
}
