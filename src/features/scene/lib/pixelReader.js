const POLL_MS = 20;
const TIMEOUT_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Reads a rectangle of the frame just drawn (call it from postRender, while the canvas still has
// it), without making the page wait for the graphics card: reading the canvas directly stops the
// page until everything pending is drawn, 50 to 140 ms on an integrated card.
// The rectangle is in canvas pixels, from the bottom left corner. Gives its RGBA bytes, or null
// when they could not be read.
export async function readPixels(canvas, { x, y, width, height }) {
    const gl = canvas.getContext("webgl2");
    if (!gl) {
        return null;
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 4 * width * height, gl.STREAM_READ);
    // Cesium remembers what is bound: leave it as it was
    const bound = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bound);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();

    const deadline = performance.now() + TIMEOUT_MS;
    const isDone = () =>
        gl.getSyncParameter(done, gl.SYNC_STATUS) === gl.SIGNALED;
    while (!isDone() && !gl.isContextLost() && performance.now() < deadline) {
        await sleep(POLL_MS);
    }
    let pixels = null;
    if (!gl.isContextLost() && isDone()) {
        pixels = new Uint8Array(4 * width * height);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    gl.deleteSync(done);
    gl.deleteBuffer(buffer);
    return pixels;
}
