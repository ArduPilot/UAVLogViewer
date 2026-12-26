<template>
    <div v-if="hasMessages">
        <panel-section
            v-if="Object.keys(availableMessagePresets).length > 0"
            name="presets"
            title="Presets"
        >
            <tree-menu :nodes="availableMessagePresets" />
        </panel-section>
        <panel-section
            name="fields"
            title="Fields"
            :forced="filter === '' ? null : true"
        >
            <template
                v-for="key of Object.keys(messageTypesFiltered).sort()"
                :key="key"
            >
                <tree-row
                    :label="messageTypes[key].isArray ? `${key} [...]` : key"
                    :description="typeDoc(key)"
                    :toggles="`type:${key}`"
                />
                <Collapse
                    :name="`type:${key}`"
                    :forced="filter === '' ? null : true"
                >
                    <template
                        v-for="item in messageTypes[key].complexFields"
                        :key="key + '.' + item.name"
                    >
                        <tree-row
                            v-if="
                                isPlottable(key, item.name) &&
                                item.name
                                    .toLowerCase()
                                    .includes(filter.toLowerCase())
                            "
                            :label="item.name"
                            :unit="item.units === '?' ? '' : item.units"
                            :description="fieldDoc(key, item.name)"
                            :level="1"
                            :pressed="isPlotted(key, item.name)"
                            :color="plotOf(key, item.name)?.color"
                            @choose="toggle(key, item.name)"
                        >
                            <button
                                v-if="isPlotted(key, item.name)"
                                type="button"
                                class="remove-button"
                                title="Remove data"
                                aria-label="Remove data"
                                @click="toggle(key, item.name)"
                            >
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </tree-row>
                    </template>
                </Collapse>
            </template>
        </panel-section>
    </div>
</template>
<script>
import { store } from "@/shared/stores/index.js";
import TreeMenu from "./TreeMenu.vue";
import TreeRow from "./TreeRow.vue";
import Collapse from "@/shared/ui/Collapse.vue";
import PanelSection from "@/shared/ui/PanelSection.vue";
import { XMLParser } from "fast-xml-parser";
import { findMessages } from "@/features/plot/lib/expressionEvaluator.js";
import { loadPresetGraphs } from "@/features/plot/lib/presetGraphs.js";
import planeDocs from "@/assets/logmetadata/plane.xml?raw";
import copterDocs from "@/assets/logmetadata/copter.xml?raw";
import trackerDocs from "@/assets/logmetadata/tracker.xml?raw";
import roverDocs from "@/assets/logmetadata/rover.xml?raw";
import subDocs from "@/assets/logmetadata/sub.xml?raw";

// attributes (graph and field names) come back as "@_name"
const xmlParser = new XMLParser({ ignoreAttributes: false });

// presets keyed "Folder/Sub/Name" as nested objects, for the tree menu
function presetTree(presets) {
    const tree = {};
    for (const [key, value] of Object.entries(presets)) {
        let current = tree;
        const fields = key.trim().split("/");
        const lastField = fields.pop();
        for (const field of fields) {
            if (!(field in current)) {
                console.log("overwriting " + field);
                current[field] = {};
            }
            current = current[field];
        }
        current[lastField] = value;
    }
    return tree;
}

export default {
    name: "MessageMenu",
    components: { TreeMenu, TreeRow, Collapse, PanelSection },
    props: {
        // the text of the sidebar's search
        filter: { type: String, default: "" },
    },
    data() {
        return {
            checkboxes: {},
            state: store,
            messages: {},
            messageTypes: [],
            hiddenTypes: [
                "MISSION_CURRENT",
                "SYSTEM_TIME",
                "HEARTBEAT",
                "STATUSTEXT",
                "COMMAND_ACK",
                "PARAM_VALUE",
                "AUTOPILOT_VERSION",
                "TIMESYNC",
                "MISSION_COUNT",
                "MISSION_ITEM_INT",
                "MISSION_ITEM",
                "MISSION_ITEM_REACHED",
                "MISSION_ACK",
                "HOME_POSITION",
                "STRT",
                "FMT",
                "PARM",
                "MSG",
                "FMTU",
                "UNIT",
                "MULT",
            ],
            // Preset fields are positional arrays (https://github.com/igoutta/UAVLogViewer/issues/4)
            messagePresets: {},
            userPresets: {},
            messageDocs: {},
        };
    },
    computed: {
        hasMessages() {
            return Object.keys(this.messageTypes).length > 0;
        },
        messageTypesFiltered() {
            const filtered = {};
            // the matching types' panels open while a filter is typed (Collapse :forced)
            const filter = this.filter.toLowerCase();
            for (const key of Object.keys(this.messageTypes)) {
                const matches =
                    filter === "" ||
                    this.messageTypes[key].expressions.some((field) =>
                        field.toLowerCase().includes(filter),
                    );
                if (!this.hiddenTypes.includes(key) && matches) {
                    filtered[key] = this.messageTypes[key];
                }
            }
            return filtered;
        },
        availableMessagePresets() {
            const dict = {};
            // built-in presets only when the log has all of their fields
            for (const [key, value] of Object.entries(this.messagePresets)) {
                if (!this.addPresetFields(dict, key, value)) {
                    delete dict[key];
                }
            }
            // user presets keep the fields before the first one the log doesn't have
            for (const [key, value] of Object.entries(this.userPresets)) {
                this.addPresetFields(dict, key, value);
            }
            return presetTree(dict);
        },
    },
    created() {
        this.$eventHub.$on("messageTypes", this.handleMessageTypes);
        this.$eventHub.$on("presetsChanged", this.loadLocalPresets);
        this.messagePresets = loadPresetGraphs().presets;
        this.messageDocs = this.loadXmlDocs();
        this.loadLocalPresets();
    },
    beforeUnmount() {
        this.$eventHub.$off("messageTypes", this.handleMessageTypes);
        this.$eventHub.$off("presetsChanged", this.loadLocalPresets);
    },
    methods: {
        // adds the fields (each with a color index) to dict[key] up to the first one
        // the log doesn't have; false if there was such a field
        addPresetFields(dict, key, fields) {
            let color = 0;
            for (const field of fields) {
                if (!this.isAvailable(field)) {
                    return false;
                }
                dict[key] ??= { messages: [] };
                dict[key].messages.push([...field, color++]);
            }
            return true;
        },
        loadLocalPresets() {
            const saved = globalThis.localStorage.getItem("savedFields");
            if (saved !== null) {
                this.userPresets = JSON.parse(saved);
                for (const preset in this.userPresets) {
                    for (const message in this.userPresets[preset]) {
                        // Field 3 means it is a user preset and can be deleted
                        this.userPresets[preset][message][3] = 1;
                    }
                }
            }
        },
        loadXmlDocs() {
            const logDocs = {};
            const files = [
                planeDocs,
                copterDocs,
                trackerDocs,
                roverDocs,
                subDocs,
            ];
            for (const contents of files) {
                const result = xmlParser.parse(contents);
                const igraphs = result.loggermessagefile;
                for (const graph of igraphs.logformat) {
                    logDocs[graph["@_name"]] = { doc: graph.description };
                    if (!Array.isArray(graph.fields.field)) {
                        continue;
                    }
                    for (const field of graph.fields.field) {
                        logDocs[graph["@_name"]][field["@_name"]] =
                            field.description;
                    }
                }
            }
            return logDocs;
        },
        handleMessageTypes(messageTypes) {
            if (this.$route.query.plots) {
                this.state.plotOn = true;
            }
            const newMessages = {};
            // populate list of message types
            for (const messageType of Object.keys(messageTypes)) {
                if (messageTypes[messageType].instances !== undefined) {
                    continue;
                }
                this.checkboxes[messageType] =
                    messageTypes[messageType].expressions.expressions;
                newMessages[messageType] = messageTypes[messageType];
            }
            // populate checkbox status
            for (const messageType of Object.keys(messageTypes)) {
                if (messageTypes[messageType].instances !== undefined) {
                    continue;
                }
                this.checkboxes[messageType] = { expressions: {} };
                // for (let field of this.getMessageNumericField(this.state.messages[messageType][0])) {
                for (const field of messageTypes[messageType].expressions) {
                    if (this.state.plotOn) {
                        this.checkboxes[messageType].expressions[field] =
                            this.$route.query?.plots?.indexOf(
                                messageType + "." + field,
                            ) !== -1;
                    } else {
                        this.checkboxes[messageType].expressions[field] = false;
                    }
                }
            }
            this.messageTypes = newMessages;
            this.state.messageTypes = newMessages;
        },
        typeDoc(type) {
            return this.messageDocs[type.split("[")[0]]?.doc ?? "";
        },
        fieldDoc(msgtype, field) {
            // Message types can carry an instance suffix (e.g. GPYW[1]) which the
            // metadata is not keyed by, so strip it before looking the docs up.
            const docs = this.messageDocs[msgtype.split("[")[0]];
            return docs ? docs[field.split("[")[0]] || "" : "";
        },
        plotOf(message, field) {
            const fullname = message + "." + field;
            return this.state.expressions.find(({ name }) => name === fullname);
        },
        isPlotted(message, field) {
            return this.plotOf(message, field) !== undefined;
        },
        getMessageNumericField(message) {
            const numberFields = [];
            if (message && message.fieldnames) {
                for (const field of message.fieldnames) {
                    if (!Number.isNaN(Number(message[field]))) {
                        numberFields.push(field);
                    }
                }
            }
            return numberFields;
        },
        toggle(message, item) {
            this.state.plotOn = true;
            this.$nextTick(function () {
                this.$eventHub.$emit("togglePlot", message + "." + item);
            });
        },
        isPlottable(msgtype, item) {
            return item !== "TimeUS";
        },
        // whether the log has every message and field of a preset's expression
        isAvailable([expression]) {
            return findMessages(expression).every(([message, field]) => {
                const type = this.messageTypes[message];
                return (
                    type !== undefined &&
                    (field === undefined ||
                        field === "time_boot_ms" ||
                        type.complexFields[field] !== undefined)
                );
            });
        },
    },
};
</script>
