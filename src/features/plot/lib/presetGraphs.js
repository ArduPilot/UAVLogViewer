import { XMLParser } from "fast-xml-parser";
import mavgraphs from "@/assets/xml/mavgraphs.xml?raw";
import mavgraphs2 from "@/assets/xml/mavgraphs2.xml?raw";
import ekfGraphs from "@/assets/xml/ekfGraphs.xml?raw";
import ekf3Graphs from "@/assets/xml/ekf3Graphs.xml?raw";
import {
    compileExpression,
    findMessages,
} from "@/features/plot/lib/expressionEvaluator.js";

// The fields of a graph, separated by spaces or new lines, as [expression, axis]:
// "MSG.field:2" goes on the second axis
function presetFields(expression) {
    return expression
        .split(/\s+/)
        .filter((field) => field !== "")
        .map((field) =>
            field.includes(":") ? [field.replace(":2", ""), 1] : [field, 0],
        );
}

function compiles([expression]) {
    try {
        const messages = findMessages(expression).map(([message]) => message);
        compileExpression(expression, messages);
        return true;
    } catch {
        return false;
    }
}

// The graphs of the XML files (MAVExplorer format) as { name: fields }. The ones that use functions
// this app doesn't have are in unsupported, not in presets.
export function loadPresetGraphs() {
    const xmlParser = new XMLParser({ ignoreAttributes: false });
    const presets = {};
    const unsupported = {};
    for (const contents of [mavgraphs, mavgraphs2, ekfGraphs, ekf3Graphs]) {
        for (const graph of xmlParser.parse(contents).graphs.graph) {
            // attributes come back as "@_name"
            const name = graph["@_name"];
            // graphs with several expressions share a name: pad it so each keeps its own key
            [graph.expression].flat().forEach((expression, i) => {
                const fields = presetFields(expression);
                const group = fields.every(compiles) ? presets : unsupported;
                group[name + " ".repeat(i)] = fields;
            });
        }
    }
    return { presets, unsupported };
}
