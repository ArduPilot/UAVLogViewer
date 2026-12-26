<template>
    <div>
        <!-- the log that is open, and how to open another -->
        <div v-if="state.processDone" class="file-row">
            <span class="filename" :title="state.file">{{ state.file }}</span>
            <button
                type="button"
                class="open-button"
                title="Open another log"
                @click="openAnother"
            >
                <i class="fa-solid fa-folder-open" aria-hidden="true"></i>Open
            </button>
        </div>
        <span
            v-else-if="loading"
            class="filename loading"
            :title="state.file"
            >{{ state.file }}</span
        >
        <template v-else>
            <button
                id="drop_zone"
                type="button"
                @click="browse"
                @dragover.prevent
                @drop="onDrop"
            >
                <i class="fa-solid fa-file-arrow-up" aria-hidden="true"></i>
                <span>
                    Drop a <strong>.bin</strong>, <strong>.tlog</strong> or DJI
                    <strong>.txt</strong> log here, or click to browse
                </span>
            </button>
            <div class="menu-grid centered">
                <button
                    type="button"
                    class="menu-item"
                    @click="onLoadSample('sample')"
                >
                    <i class="fa-solid fa-file-waveform"></i>Open Sample
                </button>
            </div>
        </template>
        <div v-if="url" class="menu-grid centered">
            <button type="button" class="menu-item" @click="share">
                <i class="fa-solid fa-share-nodes"></i
                >{{ shared ? "Copied to clipboard!" : "Share link" }}
            </button>
            <a :href="'/uploaded/' + url" class="menu-item" target="_blank"
                ><i class="fa-solid fa-download"></i>Download</a
            >
        </div>
        <!-- the buttons above open it -->
        <input
            ref="fileInput"
            class="visually-hidden"
            type="file"
            accept=".bin,.tlog,.txt"
            tabindex="-1"
            aria-hidden="true"
            @change="onChange"
        />
        <VProgress
            v-if="uploadpercentage > -1"
            task="Transferring"
            :percent="uploadpercentage"
        />
        <VProgress
            v-else-if="loading"
            task="Processing"
            :percent="state.processPercentage"
        />
        <p v-if="state.processStatus" class="error error-text" role="alert">
            <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
            <span>{{ state.processStatus }}</span>
        </p>
        <Modal
            :show="askingToReplace"
            title="Open another log?"
            @ok="replace"
            @cancel="askingToReplace = false"
        >
            The plots of this log will be lost. To keep them, cancel and save
            them as a preset.
        </Modal>
    </div>
</template>
<script>
import VProgress from "./ProgressRing.vue";
import Modal from "@/shared/ui/Modal.vue";
import sampleLog from "@/assets/samples/vtol.tlog";
import { toRaw } from "vue";
import { keepRaw, store, resetLogState } from "@/shared/stores/index.js";
import { downloadObjectUrl } from "@/shared/lib/download.js";
import { createParseProgress } from "@/features/loader/lib/parseProgress.js";

// Vite bundles a worker created this way by itself
const worker = new Worker(
    new URL("../parsers/parser.worker.js", import.meta.url),
    { type: "module" },
);

// Progress of the log being parsed; null when none is, as types decoded later report theirs too
let parseProgress = null;

// Start parsing a log; clears everything left from a previous log first
function parseLog(file, { isTlog, isDji }) {
    resetLogState();
    parseProgress = createParseProgress(store.logType);
    store.processPercentage = 0;
    worker.postMessage({ action: "parse", file, isTlog, isDji });
}

// The worker lives as long as the page, and this component only as long as its route. Forward
// on-demand requests to the worker from one app-wide listener, registered the first time the
// component is created and never removed (per-instance listeners would either stop working once
// the component is destroyed or pile up each time it is recreated).
let workerRequestsForwarded = false;
// A ?file= log loads once per page: loading it again would discard the plots
let urlFileLoaded = false;
function forwardWorkerRequests(eventHub) {
    if (workerRequestsForwarded) {
        return;
    }
    workerRequestsForwarded = true;
    // logs sent by an embedding page
    window.addEventListener("message", (event) => {
        if (event.data.type === "arrayBuffer") {
            // embedding pages send DataFlash logs; the previous log may have been a tlog
            store.logType = "bin";
            parseLog(event.data.data, { isTlog: false, isDji: false });
        }
    });
    eventHub.$on("loadType", (type) => {
        worker.postMessage({ action: "loadType", type });
    });
    eventHub.$on("trimFile", () => {
        // a plain array: the worker can't receive Vue's proxy of it
        worker.postMessage({
            action: "trimFile",
            time: toRaw(store.timeRange),
        });
    });
}

export default {
    name: "Dropzone",
    components: {
        VProgress,
        Modal,
    },
    data: function () {
        return {
            uploadpercentage: -1,
            shared: false,
            url: null,
            state: store,
            file: null,
            uploadStarted: false,
            askingToReplace: false,
        };
    },
    computed: {
        // from the choice of a log until it shows
        loading() {
            return (
                !this.state.processDone &&
                (this.uploadpercentage > -1 ||
                    this.state.processPercentage > -1)
            );
        },
    },
    created() {
        forwardWorkerRequests(this.$eventHub);
    },
    mounted() {
        worker.onmessage = (event) => {
            if (parseProgress) {
                this.state.processPercentage = parseProgress(event.data);
            }
            if (event.data.availableMessages) {
                this.$eventHub.$emit(
                    "messageTypes",
                    event.data.availableMessages,
                );
            } else if (event.data.metadata) {
                this.state.metadata = event.data.metadata;
            } else if (event.data.messages) {
                this.state.messages = keepRaw(event.data.messages);
            } else if (event.data.messagesDoneLoading) {
                parseProgress = null;
                if (Object.keys(this.state.messageTypes).length === 0) {
                    this.failLog("there are no log messages in it");
                } else {
                    this.$eventHub.$emit("messagesDoneLoading");
                }
            } else if (event.data.messageType) {
                this.state.messages[event.data.messageType] =
                    event.data.messageList;
            } else if (event.data.files) {
                this.state.files = keepRaw(event.data.files);
            } else if (event.data.url) {
                this.downloadFileFromURL(event.data.url);
            } else if (event.data.error) {
                this.failLog(event.data.error);
            }
        };
        const url = document.location.search.split("?file=")[1];
        if (url && !urlFileLoaded) {
            urlFileLoaded = true;
            this.onLoadSample(decodeURIComponent(url));
        }
    },
    methods: {
        onLoadSample(file) {
            let url;
            if (file === "sample") {
                this.state.file = "sample";
                url = sampleLog;
                this.state.logType = "tlog";
            } else {
                url = file;
                // Set the file name for display purposes
                const urlParts = url.split("/");
                this.state.file = urlParts[urlParts.length - 1];
            }
            this.state.processStatus = "";
            this.uploadpercentage = 0;
            const oReq = new XMLHttpRequest();
            console.log(`loading file from ${url}`);

            // Set the log type based on file extension
            this.state.logType = url.indexOf(".tlog") > 0 ? "tlog" : "bin";
            if (url.indexOf(".txt") > 0) {
                this.state.logType = "dji";
            }

            oReq.open("GET", url, true);
            oReq.responseType = "arraybuffer";

            // Use arrow function to preserve 'this' context
            oReq.onload = () => {
                if (oReq.status >= 400) {
                    this.showDownloadError(
                        `the server answered ${oReq.status}`,
                    );
                    return;
                }
                const arrayBuffer = oReq.response;

                this.uploadpercentage = -1;
                parseLog(arrayBuffer, {
                    isTlog: url.indexOf(".tlog") > 0,
                    isDji: url.indexOf(".txt") > 0,
                });
            };
            oReq.addEventListener(
                "progress",
                (e) => {
                    if (e.lengthComputable) {
                        this.uploadpercentage = (100 * e.loaded) / e.total;
                    }
                },
                false,
            );
            oReq.onerror = () =>
                this.showDownloadError(
                    "check the address, and that its server allows other sites (CORS)",
                );

            oReq.send();
        },
        showDownloadError(reason) {
            this.uploadpercentage = -1;
            this.state.processStatus = `Could not download the log: ${reason}`;
        },
        // the worker could not read it: back to the drop zone, to choose another
        failLog(reason) {
            parseProgress = null;
            this.state.processPercentage = -1;
            this.state.processStatus = `Could not read ${this.state.file}: ${reason}`;
        },
        onChange(event) {
            const [file] = event.target.files;
            // choosing the same file again is a change too
            event.target.value = "";
            if (file) {
                this.process(file);
            }
        },
        openAnother() {
            if (this.state.expressions.length > 0) {
                this.askingToReplace = true;
            } else {
                this.browse();
            }
        },
        replace() {
            this.askingToReplace = false;
            this.browse();
        },
        // the address may name the previous log and its plots (?file=, #/?plots=)
        forgetAddress() {
            globalThis.history.replaceState(
                globalThis.history.state,
                "",
                globalThis.location.pathname + globalThis.location.hash,
            );
            this.$router.replace({ query: {} });
        },
        onDrop(ev) {
            // Prevent default behavior (Prevent file from being opened)
            ev.preventDefault();
            if (ev.dataTransfer.items) {
                // Use DataTransferItemList interface to access the file(s)
                for (const element of ev.dataTransfer.items) {
                    // If dropped items aren't files, reject them
                    if (element.kind === "file") {
                        const file = element.getAsFile();
                        this.process(file);
                    }
                }
            } else {
                // Use DataTransfer interface to access the file(s)
                for (let i = 0; i < ev.dataTransfer.files.length; i++) {
                    console.log(
                        "... file[" +
                            i +
                            "].name = " +
                            ev.dataTransfer.files[i].name,
                    );
                    console.log(ev.dataTransfer.files[i]);
                }
            }
        },
        process: async function (file) {
            if (this.state.processDone) {
                this.forgetAddress();
            }
            this.state.file = file.name;
            this.state.processDone = false;
            this.state.processPercentage = 0;
            this.file = file;
            this.state.logType = file.name.endsWith("tlog") ? "tlog" : "bin";
            if (file.name.endsWith(".txt")) {
                this.state.logType = "dji";
            }
            let data;
            try {
                data = await file.arrayBuffer();
            } catch (error) {
                console.error("Failed to read file", error);
                this.state.processStatus =
                    "Error reading file: " + (error?.message ?? error);
                this.state.processPercentage = -1;
                return;
            }
            parseLog(data, {
                isTlog: file.name.endsWith("tlog"),
                isDji: file.name.endsWith("txt"),
            });
        },
        uploadFile() {
            this.uploadStarted = true;
            this.uploadpercentage = 0;
            const formData = new FormData();
            formData.append("file", this.file);

            const request = new XMLHttpRequest();
            request.onload = () => {
                if (request.status >= 200 && request.status < 400) {
                    this.uploadpercentage = 100;
                    this.url = request.responseText;
                } else {
                    this.state.processStatus = `Could not upload the log: the server answered ${request.status}`;
                    this.uploadpercentage = -1;
                    console.log(request);
                }
            };
            request.upload.addEventListener(
                "progress",
                (e) => {
                    if (e.lengthComputable) {
                        this.uploadpercentage = (100 * e.loaded) / e.total;
                    }
                },
                false,
            );
            request.open("POST", "/upload");
            request.send(formData);
        },
        browse() {
            this.$refs.fileInput.click();
        },
        share() {
            const el = document.createElement("textarea");
            el.value = globalThis.location.host + "/#/v/" + this.url;
            document.body.appendChild(el);
            el.select();
            document.execCommand("copy");
            el.remove();
            this.shared = true;
        },
        downloadFileFromURL(url) {
            downloadObjectUrl(
                url,
                this.state.file + "-trimmed." + this.state.logType,
            );
        },
    },
};
</script>
<style scoped>
.file-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.5rem 0.75rem;
}

/* one line; the whole name shows on hover */
.filename {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 0.8125rem;
    white-space: nowrap;
    opacity: 0.85;
}

.loading {
    display: block;
    margin: 0.75rem;
    text-align: center;
}

.open-button {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.375rem;
    height: 1.75rem;
    padding: 0 0.75rem;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 4px;
    background: #1a1e24;
    color: #fff;
    font-family: inherit;
    font-size: 0.75rem;
    transition: background-color 0.15s ease;
}

.open-button:hover,
#drop_zone:hover {
    background: color-mix(in srgb, #1a1e24 92%, white);
}

.open-button:active,
#drop_zone:active {
    background: #252b33;
}

#drop_zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    width: calc(100% - 2rem);
    margin: 1rem;
    padding: 2rem 1rem;
    border: 2px dashed #5b6475;
    border-radius: 4px;
    background: none;
    color: inherit;
    font-family: inherit;
    font-size: 0.9375rem;
    line-height: 1.5;
    transition: background-color 0.15s ease;
}

#drop_zone i {
    color: #a0a8b8;
    font-size: 1.875rem;
}

.error {
    margin: 1rem;
    text-align: center;
    overflow-wrap: anywhere;
}
</style>
