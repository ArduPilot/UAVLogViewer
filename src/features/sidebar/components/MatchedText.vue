<template>
    <span
        ><template v-for="(part, i) in parts" :key="i"
            ><b v-if="part.matched">{{ part.text }}</b
            ><template v-else>{{ part.text }}</template></template
        ></span
    >
</template>

<script>
import { matchedParts } from "@/features/sidebar/lib/search.js";

// A name in the sidebar, with what the search found in it
export default {
    name: "MatchedText",
    inject: ["words"],
    props: {
        text: { type: String, required: true },
    },
    computed: {
        parts() {
            return matchedParts(this.text, this.words);
        },
    },
};
</script>

<style scoped>
b {
    text-decoration: underline;
    text-underline-offset: 3px;
}
</style>
