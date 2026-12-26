import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".wasm": "application/wasm",
};

function isFile(path) {
    return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

// The build at /, the logs at /logs/<number>/<name> and the terrain at /quantized/, only for this
// computer. Nothing is copied into the build.
export async function serveFiles({ dist, terrain, logs }) {
    const pathOf = (url) => {
        // normalize() drops the ".." that would leave the folder
        const path = normalize(decodeURIComponent(url.split("?")[0]));
        const [, folder, ...rest] = path.split(/[\\/]/);
        if (folder === "logs") {
            return logs[Number(rest[0])];
        }
        if (folder === "quantized") {
            return terrain && join(terrain, ...rest);
        }
        return join(dist, path === normalize("/") ? "index.html" : path);
    };
    const server = createServer((request, response) => {
        const path = pathOf(request.url);
        if (!path || !isFile(path)) {
            response.writeHead(404).end();
            return;
        }
        response.setHeader(
            "Content-Type",
            TYPES[extname(path)] ?? "application/octet-stream",
        );
        response.setHeader("Content-Length", statSync(path).size);
        // as serve.json
        if (path.endsWith(".terrain")) {
            response.setHeader("Content-Encoding", "gzip");
        }
        createReadStream(path).pipe(response);
    });
    await new Promise((resolve) => server.listen(0, "localhost", resolve));
    return {
        url: `http://localhost:${server.address().port}`,
        close() {
            server.close();
            server.closeAllConnections();
        },
    };
}
