<template>
    <div>
        <ul>
            <li class="type">
                <div v-collapse-toggle="'plotsetupcontent'">
                    <a class="section">
                        Plots Setup
                        <i
                            class="expand expand--closed fa-solid fa-caret-right"
                        ></i>
                        <i
                            class="expand expand--open fa-solid fa-caret-down"
                        ></i>
                    </a>
                </div>
            </li>
        </ul>
        <Collapse
            name="plotsetupcontent"
            visible
            :forced="folded ? false : null"
        >
            <ul class="colorpicker plot-wrapper">
                <template v-if="state.expressions.length">
                    <template
                        v-for="(field, index) in state.expressions"
                        :key="'field' + index"
                    >
                        <li class="field plotsetup">
                            <expression-editor
                                v-model="field.name"
                                :suggestions="completionOptions"
                                class="expression-editor"
                            />
                            <button
                                type="button"
                                class="axis-toggle"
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
                                class="remove-button"
                                title="Remove data"
                                aria-label="Remove data"
                                @click="
                                    $eventHub.$emit('togglePlot', field.name)
                                "
                            >
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </li>
                        <li
                            v-if="state.expressionErrors[index]"
                            class="error error-text"
                        >
                            <i
                                class="fa-solid fa-circle-exclamation"
                                :title="state.expressionErrors[index]"
                            ></i>
                            <span>{{ state.expressionErrors[index] }}</span>
                        </li>
                    </template>
                </template>
                <li v-else>Please plot something first.</li>
            </ul>
            <!-- BUTTONS -->
            <div class="menu-grid centered buttons">
                <button class="menu-item" @click="createNewExpression">
                    <i class="fa-solid fa-plus" aria-hidden="true"></i>Add
                    Expression
                </button>
                <button
                    v-if="state.expressions.length > 0"
                    class="menu-item"
                    @click="openSaveModal"
                >
                    <i class="fa-solid fa-bookmark" aria-hidden="true"></i>Save
                    Preset
                </button>
                <button
                    v-if="state.expressions.length > 0"
                    class="menu-item"
                    @click="clearExpressions(state)"
                >
                    <i class="fa-solid fa-trash" aria-hidden="true"></i>
                    Clear
                </button>
            </div>
        </Collapse>
        <!-- MODAL -->
        <Modal
            :show="saveModalOpen"
            @ok="handleOk"
            @cancel="saveModalOpen = false"
        >
            <form @submit.prevent="handleOk">
                <label for="name-input" class="form-label"
                    >New Preset Name</label
                >
                <input
                    id="name-input"
                    ref="nameInput"
                    v-model="name"
                    class="form-control"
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
import Collapse from "@/shared/ui/Collapse.vue";
import Modal from "@/shared/ui/Modal.vue";

export default {
    name: "PlotSetup",
    components: {
        ExpressionEditor,
        ColorPicker,
        Collapse,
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
/* MAIN */
.plot-wrapper {
    min-height: 160px;
    overflow: hidden;
    overflow-y: scroll;
}

/* COLOR PICKER */

ul.colorpicker {
    font-family: Montserrat, sans-serif;
}

ul.colorpicker li {
    text-align: center;
    cursor: default;
    font-size: 13px;
    padding-top: 1px;
}

ul.colorpicker li:hover {
    background-color: #1e2536;
    border-left: 3px solid #1e2536;
}

ul.colorpicker li a {
    cursor: pointer;
}

li.field {
    line-height: 26px;
    padding-left: 20px;
    font-size: 90%;
}

li.plotsetup {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

li.plotsetup .expression-editor {
    flex: 1;
    min-width: 0;
}

li.plotsetup .axis-toggle {
    flex-shrink: 0;
}

/* Axis toggle -- cycles through state.allAxis on click */

.axis-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2rem;
    height: 2rem;
    padding: 0 0.75rem;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 4px;
    background: #1a1e24;
    color: #fff;
    font-family: inherit;
    font-size: 0.8125rem;
    cursor: pointer;
    transition: background-color 0.15s ease;
}

.axis-toggle:hover {
    background: color-mix(in srgb, #1a1e24 92%, white);
}

.axis-toggle:active {
    background: #252b33;
}

.form-label {
    display: block;
    padding: 6px;
}

/* BUTTONS */

.buttons {
    margin-top: 0.75rem;
}

.expand {
    width: 20px;
    margin: 8px;
    padding-right: 20px;
}

.expand--open {
    display: none;
}

.is-open .expand--closed {
    display: none;
}

.is-open .expand--open {
    display: inline;
}

/* 7px at the left balance the list's scrollbar */
ul.colorpicker li.error {
    padding: 0.5rem 0 0.5rem 7px;
    font-size: 0.875rem;
    line-height: 1.25rem;
}
</style>
