const NTP_UNIX_OFFSET = 2208988800;
const GPS_MINUS_TAI = 19;

// Fallback table, oldest first: [since yyyymm, TAI-UTC seconds].
// Used only if the runtime leap-seconds.list cannot be loaded.
const FALLBACK_TAI_MINUS_UTC = [
    [199601, 30],
    [199707, 31],
    [199901, 32],
    [200601, 33],
    [200901, 34],
    [201207, 35],
    [201507, 36],
    [201701, 37],
];

let leapTable = null; // [{ ntp, taiMinusUtc }], sorted ascending

// Lines with the seconds since 1900 and TAI-UTC; those that start with # are comments, and among
// them #@ is when the list expires
export function parseLeapSecondsList(text) {
    const lines = text.split(/\r?\n/).map((line) => line.trim());
    const entries = lines
        .filter((line) => line !== "" && !line.startsWith("#"))
        .map((line) => line.split(/\s+/).map(Number))
        .filter(
            ([ntp, taiMinusUtc]) =>
                Number.isFinite(ntp) && Number.isFinite(taiMinusUtc),
        )
        .map(([ntp, taiMinusUtc]) => ({ ntp, taiMinusUtc }))
        .sort((a, b) => a.ntp - b.ntp);
    const expires = lines.findLast((line) => line.startsWith("#@"));
    return {
        entries,
        expiresNtp: expires ? Number(expires.slice(2).trim()) : null,
    };
}

function taiMinusUtcFromFallback(year, month) {
    const yyyymm = year * 100 + month;
    let value = 0;
    for (const [since, offset] of FALLBACK_TAI_MINUS_UTC) {
        if (yyyymm >= since) value = offset;
    }
    return value;
}

function taiMinusUtcAt(unixSeconds) {
    if (!leapTable || leapTable.length === 0) {
        const date = new Date(unixSeconds * 1000);
        return taiMinusUtcFromFallback(
            date.getUTCFullYear(),
            date.getUTCMonth() + 1,
        );
    }

    const ntp = unixSeconds + NTP_UNIX_OFFSET;
    let lo = 0;
    let hi = leapTable.length - 1;
    let best = null;

    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (leapTable[mid].ntp <= ntp) {
            best = leapTable[mid];
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }

    // Before 1972 the offset was 10 s; GPS didn't exist, but returning
    // something sane beats 0 if a pre-1980 log ever appears.
    return best ? best.taiMinusUtc : 10;
}

function leapSecondsGPS(unixSeconds) {
    return taiMinusUtcAt(unixSeconds) - GPS_MINUS_TAI;
}

// The app waits for the list before it mounts, so both requests together get this long
const LEAP_SECONDS_TIMEOUT_MS = 3000;

// the entries of a list, or null when the server does not have it
async function fetchLeapSeconds(url, signal) {
    const response = await fetch(url, { cache: "no-cache", signal });
    if (!response.ok) {
        return null;
    }
    const { entries, expiresNtp } = parseLeapSecondsList(await response.text());
    if (entries.length === 0) {
        return null;
    }
    const expires = (expiresNtp - NTP_UNIX_OFFSET) * 1000;
    if (expiresNtp && Date.now() > expires) {
        console.warn(
            "leap-seconds.list is past its expiry:",
            new Date(expires).toISOString(),
        );
    }
    return entries;
}

// Call once at startup. Tries the app's own copy first, then IANA
// (best effort — CORS may block it), then keeps the fallback.
export async function initLeapSeconds() {
    const candidates = [
        // public/, next to index.html: also right when the app is in a subfolder
        new URL("leap-seconds.list", document.baseURI),
        "https://data.iana.org/time-zones/data/leap-seconds.list", // best effort
    ];

    const signal = AbortSignal.timeout(LEAP_SECONDS_TIMEOUT_MS);

    for (const url of candidates) {
        try {
            const entries = await fetchLeapSeconds(url, signal);
            if (entries) {
                leapTable = entries;
                return;
            }
        } catch {
            // CORS, network failure or timeout — try the next candidate.
        }
    }

    console.warn("leap-seconds.list unavailable; using built-in table");
}

// GPS week + time-of-week (ms) to a UTC Date, adjusted for leap seconds.
// The offset is looked up from GPS time interpreted as if it were UTC;
// this can be off by at most one leap second across an insertion
// boundary, which nothing downstream cares about.
function gpsTimeToUtc(gpsWeek, gpsMs) {
    const unixSeconds = 315964800 + 7 * 86400 * gpsWeek + gpsMs / 1000;
    const leapSeconds = leapSecondsGPS(unixSeconds);
    return new Date((unixSeconds - leapSeconds) * 1000);
}

// The absolute time at boot (the log's time 0), from the first GPS sample
// with a plausible GPS week.
export default function extractStartTime(msgs) {
    const i = msgs.time_boot_ms.findIndex((_, j) => msgs.GWk[j] > 2000);
    if (i === -1) return;

    const bootUtc = gpsTimeToUtc(msgs.GWk[i], msgs.GMS[i]);
    return new Date(bootUtc.getTime() - msgs.time_boot_ms[i]);
}
