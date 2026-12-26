<template>
    <div class="tree-row" :class="{ marked: pressed }">
        <button
            v-if="toggles"
            v-collapse-toggle="toggles"
            type="button"
            :style="indent"
            :title="description"
        >
            <i class="expand--closed fa-solid fa-caret-right"></i>
            <i class="expand--open fa-solid fa-caret-down"></i>
            <matched-text :text="label" />
            <small class="description">{{ description }}</small>
        </button>
        <button
            v-else
            type="button"
            :style="indent"
            :title="title ?? description"
            :aria-pressed="pressed"
            @click="$emit('choose')"
        >
            <i
                v-if="pressed !== undefined"
                class="line-color"
                :style="{ background: color, borderColor: color }"
            ></i>
            <i v-else class="fa-solid" :class="icon" aria-hidden="true"></i>
            <matched-text :text="label" />
            <small v-if="unit">{{ unit }}</small>
            <small class="description">{{ description }}</small>
            <small v-if="note">{{ note }}</small>
        </button>
        <!-- what else can be done with it, as its trash -->
        <slot />
    </div>
</template>

<script>
import MatchedText from "./MatchedText.vue";

// A row of the sidebar's lists: a folder that opens and closes (toggles), or something to choose
export default {
    name: "TreeRow",
    components: { MatchedText },
    props: {
        label: { type: String, required: true },
        description: { type: String, default: "" },
        // on hover, instead of the description
        title: { type: String, default: undefined },
        unit: { type: String, default: "" },
        // at the right
        note: { type: String, default: "" },
        // in the place of the caret
        icon: { type: String, default: "" },
        level: { type: Number, default: 0 },
        // the name of the Collapse it opens
        toggles: { type: String, default: null },
        // for what is either on or off, as a plotted field
        pressed: { type: Boolean, default: undefined },
        // of its square while it is on
        color: { type: String, default: undefined },
    },
    emits: ["choose"],
    computed: {
        indent() {
            return { paddingLeft: `${0.75 + this.level * 0.875}rem` };
        },
    },
};
</script>

<style scoped>
.tree-row {
    display: flex;
    align-items: center;
    padding-right: 0.75rem;
    transition: background-color 0.15s ease;
}

.tree-row:hover {
    background: rgb(255 255 255 / 6%);
}

.marked {
    background: rgb(255 255 255 / 6%);
}

.marked:hover {
    background: rgb(255 255 255 / 10%);
}

/* the whole row is clickable, but for its other buttons */
.tree-row > button:first-child {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    height: 28px;
    padding: 0;
    border: 0;
    background: none;
    color: #fff;
    font-family: inherit;
    font-size: 0.8125rem;
    text-align: start;
    white-space: nowrap;
}

i {
    flex: none;
    width: 10px;
    color: #a0a8b8;
    font-size: 0.75rem;
    text-align: center;
}

.line-color {
    box-sizing: border-box;
    height: 10px;
    border: 1px solid #a0a8b8;
    border-radius: 2px;
}

small {
    color: #a0a8b8;
    font-size: 0.6875rem;
}

.description {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
}
</style>
