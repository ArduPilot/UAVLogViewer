import { Color } from "cesium";

export default class ColorCoderRange {
    lastindex = 0; // lets track this so we are more efficient
    maxDist = 3;
    stats = null;
    // message: RFND, or RFND[n] in the logs with one per rangefinder
    constructor(state, message = "RFND") {
        this.state = state;
        this.message = message;
        this.requiredMessages = [message];
    }

    computeStats(arr) {
        const n = arr.length;
        if (n === 0) return { min: null, max: null, avg: null, std: null };

        let min = Infinity;
        let max = -Infinity;
        let sum = 0;
        let sumOfSquares = 0;

        for (let i = 0; i < n; i++) {
            const value = arr[i];
            if (value < min) min = value;
            if (value > max) max = value;
            sum += value;
            sumOfSquares += value * value;
        }

        const avg = sum / n;
        // Calculate variance as: (sumOfSquares/n) - avg^2
        // Then, standard deviation is the square root of variance
        const std = Math.sqrt(sumOfSquares / n - avg * avg);

        return { min, max, avg, std };
    }

    getLegend() {
        const legend = [
            {
                name: "shallow",
                color: "rgb(255, 0, 0)",
            },
            {
                name: "deep",
                color: "rgb(0, 0, 255)",
            },
        ];
        return legend;
    }

    getMax() {
        return this.stats.avg + this.stats.std * 2;
    }

    getColor(time) {
        const { Dist: distances, time_boot_ms: times } =
            this.state.messages[this.message];
        if (!this.stats) {
            this.stats = this.computeStats(distances);
        }
        if (times[this.lastindex] - time > 1000) {
            this.lastindex = 0;
        }
        while (
            times[this.lastindex] < time &&
            this.lastindex < times.length - 1
        ) {
            this.lastindex++;
        }
        const maxDist = Math.min(
            this.stats.avg + this.stats.std * 3,
            this.stats.max,
        );
        // 0 (shallow) to 1 (deep): red to blue, as in the legend
        const color = Math.max(
            Math.min(distances[this.lastindex] / maxDist, 1),
            0,
        );
        return new Color(1 - color, 0, color);
    }
}
