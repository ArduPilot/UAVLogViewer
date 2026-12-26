<template>
    <div>
        <panel-section
            name="plots"
            title="Plots"
            :note="state.expressions.length || ''"
            visible
            :forced="folded ? false : null"
        >
            <div class="plots">
                <template
                    v-for="(field, index) in state.expressions"
                    :key="'field' + index"
                >
                    <div class="plot">
                        <expression-editor
                            v-model="field.name"
                            :suggestions="completionOptions"
                            class="expression-editor"
                        />
                        <button
                            type="button"
                            class="plot-button"
                            :aria-label="
                                'Plot axis: ' +
                                field.axis +
                                '. Click to advance.'
                            "
                            title="Click to advance axis"
                            @click="advanceAxis(field)"
                        >
                            {{ field.axis }}
                        </button>
                        <color-picker
                            v-model="field.color"
                            :colors="state.allColors"
                            aria-label="Plot color"
                        />
                        <button
                            type="button"
                            class="plot-button"
                            title="Remove data"
                            aria-label="Remove data"
                            @click="$eventHub.$emit('togglePlot', field.name)"
                        >
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                    <p
                        v-if="state.expressionErrors[index]"
                        class="error error-text"
                    >
                        <i
                            class="fa-solid fa-circle-exclamation"
                            :title="state.expressionErrors[index]"
                        ></i>
                        <span>{{ state.expressionErrors[index] }}</span>
                    </p>
                </template>
                <p v-if="state.expressions.length === 0" class="empty">
                    Add an expression, or choose a preset or a field
                </p>
            </div>
            <div class="actions">
                <button
                    type="button"
                    class="menu-item"
                    title="Add an expression"
                    @click="createNewExpression"
                >
                    <i class="fa-solid fa-plus" aria-hidden="true"></i>Add
                </button>
                <button
                    type="button"
                    class="menu-item"
                    :disabled="state.expressions.length === 0"
                    :title="
                        state.expressions.length === 0
                            ? 'No plots to save'
                            : 'Save the plots as a preset'
                    "
                    @click="openSaveModal"
                >
                    <i class="fa-solid fa-bookmark" aria-hidden="true"></i>Save
                </button>
                <button
                    type="button"
                    class="menu-item"
                    :disabled="state.expressions.length === 0"
                    :title="
                        state.expressions.length === 0
                            ? 'No plots to remove'
                            : 'Remove all the plots'
                    "
                    @click="clearExpressions(state)"
                >
                    <i class="fa-solid fa-trash" aria-hidden="true"></i>Clear
                </button>
            </div>
        </panel-section>
        <Modal
            :show="saveModalOpen"
            title="Save the plots as a preset"
            ok-text="Save"
            @ok="handleOk"
            @cancel="saveModalOpen = false"
        >
            <form @submit.prevent="handleOk">
                <label for="name-input">Name, with its folder if any</label>
                <input
                    id="name-input"
                    ref="nameInput"
                    v-model="name"
                    class="preset-name"
                    placeholder="Attitude/OtherRoll"
                    required
                    autofocus
                />
            </form>
        </Modal>
    </div>
</template>
<script>
import {
    store,
    firstFreeAxis,
    firstFreeColor,
    clearExpressions,
} from "@/shared/stores/index.js";
import ExpressionEditor from "./ExpressionEditor.vue";
import ColorPicker from "./ColorPicker.vue";
import PanelSection from "@/shared/ui/PanelSection.vue";
import Modal from "@/shared/ui/Modal.vue";

export default {
    name: "PlotSetup",
    components: {
        ExpressionEditor,
        ColorPicker,
        PanelSection,
        Modal,
    },
    props: {
        // closed while the sidebar shows the results of a search
        folded: { type: Boolean, default: false },
    },
    data() {
        return {
            state: store,
            name: "",
            saveModalOpen: false,
        };
    },
    computed: {
        additionalCompletionItems() {
            const additionalCompletionItems = [
                "mag_heading_df(MAG[0],ATT)",
                "mag_heading(RAW_IMU,ATTITUDE)",
                "max(x,y)",
                "min(x,y)",
            ];
            for (const name of this.state.namedFloats) {
                additionalCompletionItems.push(
                    `named(NAMED_VALUE_FLOAT,"${name}")`,
                );
            }
            return additionalCompletionItems;
        },
        completionOptions() {
            const messageOptions = Object.keys(this.state.messageTypes).flatMap(
                (key) => {
                    const fields = this.state.messageTypes[key].expressions.map(
                        (field) => `${key}.${field}`,
                    );
                    return [key, ...fields];
                },
            );
            return [...this.additionalCompletionItems, ...messageOptions];
        },
    },
    methods: {
        clearExpressions,
        advanceAxis(field) {
            const axes = this.state.allAxis;
            const currentIndex = axes.indexOf(field.axis);
            field.axis = axes[(currentIndex + 1) % axes.length];
        },
        createNewExpression() {
            this.state.plotOn = true;
            this.$nextTick(() => {
                this.state.expressions.push({
                    name: "1+1",
                    color: firstFreeColor(this.state),
                    axis: firstFreeAxis(this.state),
                });
            });
        },
        savePreset(name) {
            const myStorage = globalThis.localStorage;
            const saved = JSON.parse(myStorage.getItem("savedFields")) || {};
            saved[name] = this.state.expressions.map((field) => [
                field.name,
                field.axis,
                field.color,
                field.function,
            ]);
            myStorage.setItem("savedFields", JSON.stringify(saved));
            this.$eventHub.$emit("presetsChanged");
        },

        openSaveModal() {
            this.name = "";
            this.saveModalOpen = true;
        },
        handleOk() {
            if (this.name.length > 0) {
                this.savePreset(this.name);
                this.saveModalOpen = false;
            }
        },
    },
};
</script>
<style scoped>
.plots {
    padding: 0.625rem 0.75rem 0;
}

.plot {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    margin-bottom: 0.5rem;
}

.plot .expression-editor {
    flex: 1;
    min-width: 0;
}

.empty {
    margin: 0;
    padding: 0 0 0.625rem;
    color: #a0a8b8;
    font-size: 0.8125rem;
    text-align: center;
}

/* its axis, which goes to the next one on click, and its trash; the color has its own */

.plot-button {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 4px;
    background: #1a1e24;
    color: #fff;
    font-family: inherit;
    font-size: 0.8125rem;
    cursor: pointer;
    transition: background-color 0.15s ease;
}

.plot-button:hover {
    background: color-mix(in srgb, #1a1e24 92%, white);
}

.plot-button:active {
    background: #252b33;
}

.preset-name {
    display: block;
    box-sizing: border-box;
    width: 100%;
    height: 2rem;
    margin-top: 0.25rem;
    padding: 0 0.75rem;
    border: 1px solid rgb(133 133 133);
    border-radius: 4px;
    background: #fff;
    color: #141924;
    font: inherit;
}

.preset-name::placeholder {
    color: #6b7280;
    opacity: 1;
}

.actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.25rem 0.75rem 0.75rem;
}

.error {
    margin: 0 0 0.5rem;
}
</style>
