import { existsSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";

// Log files for the parser tests: $TEST_LOG_DIR, else <tmp>/testlogs (filled by
// test/testlogfiles/logdownloader.sh), else test/testlogfiles
export function findTestLogs(extensions) {
    // any case: ArduPilot names logs *.BIN
    const wanted = new Set(extensions.map((e) => `.${e.toLowerCase()}`));
    const dirs = [
        process.env.TEST_LOG_DIR,
        join(tmpdir(), "testlogs"),
        "test/testlogfiles",
    ].filter((dir) => dir && existsSync(dir));
    for (const dir of dirs) {
        const files = readdirSync(dir)
            .filter((name) => wanted.has(extname(name).toLowerCase()))
            .map((name) => join(dir, name));
        if (files.length > 0) {
            return files;
        }
    }
    return [];
}
