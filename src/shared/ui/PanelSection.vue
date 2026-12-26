<template>
    <section class="panel-section">
        <button
            v-collapse-toggle="name"
            type="button"
            class="section-header"
            :title="description"
        >
            <i class="expand--closed fa-solid fa-caret-right"></i>
            <i class="expand--open fa-solid fa-caret-down"></i>
            {{ title }}
            <small v-if="note">{{ note }}</small>
        </button>
        <Collapse :name="name" :visible="visible" :forced="forced">
            <slot />
        </Collapse>
    </section>
</template>

<script>
import Collapse from "./Collapse.vue";

// A section of the sidebar: a bar with its title, which opens and closes what is in the slot
export default {
    name: "PanelSection",
    components: { Collapse },
    props: {
        // of its Collapse, see v-collapse-toggle
        name: { type: String, required: true },
        title: { type: String, required: true },
        // shows on hover
        description: { type: String, default: undefined },
        // at the right of the bar: how many things it has
        note: { type: [String, Number], default: "" },
        visible: { type: Boolean, default: false },
        // see Collapse
        forced: { type: Boolean, default: null },
    },
};
</script>

<style scoped>
.section-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    height: 34px;
    padding: 0 0.75rem;
    border: 0;
    border-top: 1px solid rgb(91 100 117 / 40%);
    background: #1a1e24;
    color: #fff;
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    text-align: start;
    transition: background-color 0.15s ease;
}

.section-header:hover {
    background: color-mix(in srgb, #1a1e24 92%, white);
}

.section-header:active {
    background: #252b33;
}

i {
    width: 10px;
    color: #a0a8b8;
    font-size: 0.75rem;
}

small {
    margin-left: auto;
    color: #a0a8b8;
    font-size: 0.6875rem;
    font-weight: 400;
}
</style>
