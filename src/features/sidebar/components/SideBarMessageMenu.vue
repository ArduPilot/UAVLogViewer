<template>
    <div v-if="hasMessages">
        <panel-section
            v-if="Object.keys(availableMessagePresets).length > 0"
            v-show="presetsFound"
            name="presets"
            title="Presets"
            :forced="searching"
        >
            <tree-menu :nodes="availableMessagePresets" />
        </panel-section>
        <panel-section
            v-show="foundTypes.size > 0"
            name="fields"
            title="Fields"
            :forced="searching"
        >
            <!-- what the search leaves out is hidden, not removed: it comes back as it was -->
            <div
                v-for="key of shownTypes"
                v-show="foundTypes.has(key)"
                :key="key"
            >
                <tree-row
                    :label="messageTypes[key].isArray ? `${key} [...]` : key"
                    :description="typeDoc(key)"
                    :toggles="`type:${key}`"
                />
                <Collapse :name="`type:${key}`" :forced="searching">
                    <template
                        v-for="item in messageTypes[key].complexFields"
                        :key="key + '.' + item.name"
                    >
                        <tree-row
                            v-if="isPlottable(key, item.name)"
                            v-show="isFound(key, item.name)"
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
            </div>
        </panel-section>
        <p v-if="foundTypes.size === 0 && !presetsFound" class="nothing">
            No presets or fields with that name
        </p>
        <Modal
            :show="deleting"
            title="Delete the preset?"
            ok-text="Delete"
            @ok="deletePreset"
            @cancel="deleting = false"
        >
            <b>{{ presetToDelete }}</b> cannot be recovered.
        </Modal>
    </div>
</template>
<script>
import { store } from "@/shared/stores/index.js";
import TreeMenu from "./TreeMenu.vue";
import TreeRow from "./TreeRow.vue";
import Collapse from "@/shared/ui/Collapse.vue";
import PanelSection from "@/shared/ui/PanelSection.vue";
import Modal from "@/shared/ui/Modal.vue";
import { isPresetFound, matches } from "@/features/sidebar/lib/search.js";
import { XMLParser } from "fast-xml-parser";
import {
    findMessages,
    hasField,
} from "@/features/plot/lib/expressionEvaluator.js";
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
    components: { TreeMenu, TreeRow, Collapse, PanelSection, Modal },
    provide() {
        return { askToDelete: this.askToDelete };
    },
    // of the sidebar's search
    inject: ["words"],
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
            // the dialog, and the preset it asks about, which stays while it fades
            deleting: false,
            presetToDelete: "",
        };
    },
    computed: {
        hasMessages() {
            return Object.keys(this.messageTypes).length > 0;
        },
        // for the sections and folders: open while there is a search, then as they were
        searching() {
            return this.words.length > 0 ? true : null;
        },
        shownTypes() {
            return Object.keys(this.messageTypes)
                .filter((key) => !this.hiddenTypes.includes(key))
                .sort();
        },
        // by the name of the message or of one of its fields
        foundTypes() {
            return new Set(
                this.shownTypes.filter(
                    (key) =>
                        matches(key, this.words) ||
                        this.messageTypes[key].expressions.some((field) =>
                            this.isFound(key, field),
                        ),
                ),
            );
        },
        presetsFound() {
            const presets = this.availableMessagePresets;
            return Object.entries(presets).some(([name, node]) =>
                isPresetFound(node, name, this.words),
            );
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
        askToDelete(preset) {
            this.presetToDelete = preset;
            this.deleting = true;
        },
        deletePreset() {
            this.deleting = false;
            const saved = JSON.parse(
                globalThis.localStorage.getItem("savedFields"),
            );
            delete saved[this.presetToDelete];
            globalThis.localStorage.setItem(
                "savedFields",
                JSON.stringify(saved),
            );
            this.loadLocalPresets();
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
        // "att" finds all the fields of ATT, "roll" those of every message, "att roll" or "att.roll"
        // that one
        isFound(type, field) {
            return (
                this.isPlottable(type, field) &&
                matches(`${type}.${field}`, this.words)
            );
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
                    (field === undefined || hasField(type, field))
                );
            });
        },
    },
};
</script>

<style scoped>
.nothing {
    margin: 0;
    padding: 0.75rem;
    color: #a0a8b8;
    font-size: 0.8125rem;
    text-align: center;
}
</style>
