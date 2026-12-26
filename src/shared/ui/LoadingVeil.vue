<template>
    <div class="loading-veil" role="status" :aria-label="label">
        <atom-spinner :animation-duration="1000" color="#64e9ff" :size="200" />
    </div>
</template>

<script>
import { AtomSpinner } from "epic-spinners";

// Covers only the element it is in, which must be positioned: the rest of the page stays usable
export default {
    name: "LoadingVeil",
    components: { AtomSpinner },
    props: {
        label: { type: String, required: true },
    },
};
</script>

<style scoped>
.loading-veil {
    position: absolute;
    inset: 0;
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: rgb(0 0 0 / 75%);
}
</style>
