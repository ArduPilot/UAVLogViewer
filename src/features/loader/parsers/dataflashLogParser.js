import DataflashParser from "./JsDataflashParser/parser";

// The time of the frame each message belongs to: the last one that starts before it in the file.
// The positions of both are in order.
export function frameTimes(offsets, frameOffsets, times) {
    const result = new Float64Array(offsets.length);
    let frame = 0;
    for (const [i, offset] of offsets.entries()) {
        while (frameOffsets[frame + 1] < offset) {
            frame += 1;
        }
        result[i] = times[frame];
    }
    return result;
}

// The parser of the DataFlash logs, with a time for the messages of EKF's replay (LOG_REPLAY).
// RRNI, RISI, RBRI and the rest have no TimeUS: only RFRH, which starts each frame, does.
export class DataflashLogParser extends DataflashParser {
    // Every decoded type goes through here, instances one by one: "RRNI[0]"
    postData(data) {
        const { messageType, messageList } = data;
        const hasValues = Object.keys(messageList).length > 0;
        if (
            messageType.startsWith("R") &&
            hasValues &&
            messageList.time_boot_ms === undefined
        ) {
            this.addFrameTimes(messageType, messageList);
        }
        super.postData(data);
    }

    addFrameTimes(messageType, messageList) {
        const frames = this.getFMT("RFRH")?.OffsetArray;
        if (!frames?.length) {
            return;
        }
        this.frameTimes ??= this.get("RFRH", "TimeUS").map((us) => us / 1000);
        const [name, instance] = messageType.split(/[[\]]/);
        const format = this.getFMT(name);
        const offsets =
            instance === undefined
                ? format.OffsetArray
                : format.InstancesOffsetArray[instance];
        messageList.time_boot_ms = frameTimes(offsets, frames, this.frameTimes);
    }
}
