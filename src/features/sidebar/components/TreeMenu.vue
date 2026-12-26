<template>
    <div>
        <!-- what the search leaves out is hidden, not removed: it comes back as it was -->
        <div
            v-for="(node, nodeName) in nodes"
            v-show="isFound(node, path + nodeName)"
            :key="nodeName"
        >
            <tree-row
                v-if="node.messages"
                :label="nodeName"
                :level="level"
                @choose="openPreset(node.messages)"
            >
                <!-- user presets (deletable) are flagged at index 3 of their first field (https://github.com/igoutta/UAVLogViewer/issues/4) -->
                <button
                    v-if="node.messages[0][3] === 1"
                    type="button"
                    class="remove-button"
                    title="Delete preset"
                    aria-label="Delete preset"
                    @click="deletePreset(path + nodeName)"
                >
                    <i class="fa-solid fa-trash"></i>
                </button>
            </tree-row>
            <template v-else>
                <tree-row
                    :label="nodeName"
                    :level="level"
                    :toggles="`preset:${path}${nodeName}`"
                />
                <Collapse
                    :name="`preset:${path}${nodeName}`"
                    :forced="words.length > 0 ? true : null"
                >
                    <tree-menu
                        :nodes="node"
                        :level="level + 1"
                        :path="`${path}${nodeName}/`"
                    />
                </Collapse>
            </template>
        </div>
    </div>
</template>

<script>
import { store, clearExpressions } from "@/shared/stores/index.js";
import Collapse from "@/shared/ui/Collapse.vue";
import TreeRow from "./TreeRow.vue";
import { isPresetFound } from "@/features/sidebar/lib/search.js";

export default {
    name: "TreeMenu",
    components: { Collapse, TreeRow },
    inject: ["words"],
    props: {
        // folders and presets by name, see presetTree()
        nodes: { type: Object, required: true },
        level: { type: Number, default: 0 },
        // of the folder these nodes are in, ending in "/"
        path: { type: String, default: "" },
    },
    data() {
        return {
            state: store,
        };
    },
    methods: {
        isFound(node, path) {
            return isPresetFound(node, path, this.words);
        },
        deletePreset(preset) {
            const text = `Are you sure you want to delete the preset "${preset}"?`;
            if (confirm(text) === false) {
                return;
            }
            const myStorage = window.localStorage;
            let saved = myStorage.getItem("savedFields");
            if (saved === null) {
                return;
            } else {
                saved = JSON.parse(saved);
            }
            delete saved[preset];
            myStorage.setItem("savedFields", JSON.stringify(saved));
            this.$eventHub.$emit("presetsChanged");
        },
        openPreset(preset) {
            clearExpressions(
                this.state,
                preset.map(([expression]) => expression),
            );
            this.state.plotOn = true;
            this.$nextTick(function () {
                const msgs = [];
                for (const msg of preset) {
                    msgs.push([msg[0], msg[1], msg[2]]);
                }
                this.$eventHub.$emit("addPlots", msgs);
            });
        },
    },
};
</script>
