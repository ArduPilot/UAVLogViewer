<template>
    <div class="progress-ring">
        <div
            class="dial"
            role="progressbar"
            :aria-label="task"
            :aria-valuenow="Math.round(percent)"
            aria-valuemin="0"
            aria-valuemax="100"
        >
            <svg viewBox="0 0 96 96" aria-hidden="true">
                <circle class="track" cx="48" cy="48" r="44" />
                <!-- pathLength: the dashes are percentages -->
                <circle
                    class="fill"
                    cx="48"
                    cy="48"
                    r="44"
                    pathLength="100"
                    :stroke-dasharray="`${percent} 100`"
                />
            </svg>
            <span class="percent">{{ percent.toFixed(0) }}%</span>
        </div>
        <span>{{ task }}</span>
    </div>
</template>

<script>
export default {
    name: "Progress",
    props: {
        percent: { type: Number, required: true },
        // what it is doing
        task: { type: String, required: true },
    },
};
</script>

<style scoped>
.progress-ring {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    margin: 1.5rem 1rem;
    font-size: 0.8125rem;
}

.dial {
    position: relative;
    width: 96px;
    height: 96px;
}

circle {
    fill: none;
    stroke-width: 6;
}

.track {
    stroke: rgb(91 100 117 / 40%);
}

/* from the top, clockwise */
.fill {
    stroke: #64e9ff;
    transform: rotate(-90deg);
    transform-origin: center;
    transition: stroke-dasharray 0.15s ease;
}

.percent {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.125rem;
    font-variant-numeric: tabular-nums;
}
</style>
