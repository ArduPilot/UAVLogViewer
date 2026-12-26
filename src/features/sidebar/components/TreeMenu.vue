<template>
    <div>
        <li
            v-collapse-toggle="cleanName"
            :style="{ 'margin-left': '' + level * 15 + 'px' }"
        >
            <a class="section">
                {{ label }}
                <i class="expand--closed fa-solid fa-caret-right"></i
                ><i class="expand--open fa-solid fa-caret-down"></i
            ></a>
        </li>
        <template v-if="nodes.length === undefined">
            <Collapse :name="cleanName">
                <template
                    v-for="(newNode, nodeName) in nodes"
                    :key="cleanNodeName(nodeName)"
                >
                    <tree-menu
                        v-if="
                            newNode.length === undefined &&
                            newNode.messages === undefined
                        "
                        :label="nodeName"
                        :nodes="newNode"
                        :level="level + 1"
                        :name="name + nodeName + '/'"
                        :clean-name="cleanNodeName(nodeName)"
                    >
                    </tree-menu>
                    <li
                        v-if="
                            newNode.messages !== undefined &&
                            newNode.messages.length !== undefined
                        "
                        :style="{ 'margin-left': '' + (level + 1) * 15 + 'px' }"
                        class="type"
                    >
                        <a
                            class="section"
                            @click="openPreset(newNode.messages)"
                        >
                            {{ nodeName }}
                        </a>
                        <!-- user presets (deletable) are flagged at index 3 of their first field (https://github.com/igoutta/UAVLogViewer/issues/4) -->
                        <button
                            v-if="newNode[Object.keys(newNode)[0]][0][3] === 1"
                            type="button"
                            class="remove-button"
                            title="Delete preset"
                            aria-label="Delete preset"
                            @click="deletePreset(name + nodeName)"
                        >
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </li>
                </template>
            </Collapse>
        </template>
    </div>
</template>

<script>
import { store, clearExpressions } from "@/shared/stores/index.js";
import Collapse from "@/shared/ui/Collapse.vue";

export default {
    name: "TreeMenu",
    components: { Collapse },
    props: {
        label: { type: String, required: true },
        nodes: { type: Object, required: true },
        level: { type: Number, required: true },
        name: {
            type: String,
            default: "",
        },
        cleanName: {
            type: String,
            default: "",
        },
    },
    data() {
        return {
            state: store,
        };
    },
    methods: {
        cleanNodeName(name) {
            return name.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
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
            clearExpressions(this.state);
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

<style scoped>
/* Neutralise Sidebar.vue's global 'li a i { width: 20px; padding-right: 20px }',
   which gives the caret a 40px footprint that pushes it away from the label. */
.section i {
    display: inline-block;
    width: auto;
    padding: 0;
    margin-left: 0.25rem;
}

.section .expand--open {
    display: none;
}

.is-open .section .expand--closed {
    display: none;
}

.is-open .section .expand--open {
    display: inline;
}
</style>
