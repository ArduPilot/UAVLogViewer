// The names of the plotted lines. A trace's meta is its whole expression. Its name, which the legend
// shows and lets edit, is the expression, cut when it is long, and the statistics after SEPARATOR.

const LONGEST = 36;
// a space that nobody types
const SEPARATOR = "\u2002";
// each statistic has its color, see docs/ui-standard.md
const COLORS = {
    min: "#0b5394",
    max: "#a3120a",
    mean: "#1a7f37",
    std: "#6b2fa0",
};

export function shortName(expression) {
    return expression.length > LONGEST
        ? `${expression.slice(0, LONGEST - 1).trimEnd()}…`
        : expression;
}

export function withoutStats(name) {
    return name.split(SEPARATOR)[0];
}

// the name given in the legend, or the whole expression
export function fullName({ name, meta }) {
    const plain = withoutStats(name);
    return meta && plain === shortName(meta) ? meta : plain;
}

// The name of a trace with the statistics of its samples between two x values.
// Gaps (null samples) don't count. The tags are the few that Plotly draws.
export function nameWithStats({ name, x, y }, [from, to]) {
    let min = Infinity;
    let max = -Infinity;
    let mean = 0;
    let squares = 0; // the sum of the squares of the differences to the mean (Welford's method)
    let count = 0;
    for (const [i, value] of y.entries()) {
        if (value !== null && x[i] >= from && x[i] <= to) {
            min = Math.min(min, value);
            max = Math.max(max, value);
            count += 1;
            const difference = value - mean;
            mean += difference / count;
            squares += difference * (value - mean);
        }
    }
    const plain = withoutStats(name);
    if (count === 0) {
        return plain;
    }
    const std = Math.sqrt(squares / count);
    const stats = Object.entries({ min, max, mean, std }).map(
        ([key, value]) =>
            `<span style="color:${COLORS[key]}"><i>${key}:</i> ${value.toFixed(2)}</span>`,
    );
    return `${plain}${SEPARATOR}[${stats.join(", ")}]`;
}
