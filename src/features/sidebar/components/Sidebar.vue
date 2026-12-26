<template>
    <div class="nav-side-menu col-lg-2">
        <!-- the header, the views, the search and the footer stay; only the middle scrolls -->
        <h1 class="brand">
            <a href="./" title="Start page"
                ><img :src="logo" alt="" /><span><b>UAV</b> Log Viewer</span></a
            >
        </h1>
        <i
            v-collapse-toggle="'menucontent'"
            class="fa-solid fa-bars fa-2x toggle-btn"
        ></i>
        <Collapse name="menucontent" class="menu-content" visible>
            <FileManager />
            <div v-if="state.processDone" class="tabholder">
                <!-- each view: lit while it shows, a click shows or hides it -->
                <button
                    type="button"
                    class="menu-item"
                    :aria-pressed="state.plotOn"
                    :disabled="state.expressions.length === 0"
                    :title="plotTitle"
                    @click="state.plotOn = !state.plotOn"
                >
                    <i class="fa-solid fa-chart-line"></i>Plot
                </button>
                <button
                    type="button"
                    class="menu-item"
                    :aria-pressed="state.showMap"
                    :disabled="!state.mapAvailable"
                    :title="mapTitle"
                    @click="state.showMap = !state.showMap"
                >
                    <i class="fa-solid fa-cube"></i>3D
                </button>
            </div>
            <div v-show="state.processDone" class="search">
                <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                <input
                    ref="search"
                    v-model.trim="search"
                    type="search"
                    placeholder="Search"
                    aria-label="Search fields, presets, tools and files"
                    @keydown.esc="clearSearch"
                />
                <button
                    v-if="search !== ''"
                    type="button"
                    title="Clear the search"
                    aria-label="Clear the search"
                    @click="clearSearch"
                >
                    <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
            </div>
            <div class="scroller">
                <div v-show="state.processDone">
                    <plotSetup :folded="words.length > 0" />
                    <message-menu />
                </div>
                <!-- at the bottom of what shows, so the rows do not move under the mouse -->
                <div v-if="undoable" class="undo" role="status">
                    <span>{{ undoText }}</span>
                    <button
                        type="button"
                        class="text-button"
                        @click="undoPlots(state)"
                    >
                        <i
                            class="fa-solid fa-rotate-left"
                            aria-hidden="true"
                        ></i
                        >Undo
                    </button>
                </div>
            </div>
            <!-- these stay in sight, whatever the lists above take -->
            <div v-show="state.processDone" class="fixed-sections">
                <panel-section
                    v-show="toolsFound"
                    name="tools"
                    title="Tools"
                    :forced="words.length > 0 ? true : null"
                    description="Windows, and the screen recorder"
                    :note="openWindows"
                >
                    <div class="menu-grid">
                        <button
                            v-for="{ flag, name, icon } in widgets"
                            v-show="isFound(name)"
                            :key="flag"
                            type="button"
                            class="menu-item"
                            :aria-pressed="state[flag]"
                            @click="state[flag] = !state[flag]"
                        >
                            <i class="fa-solid" :class="icon"></i>
                            <matched-text :text="name" />
                        </button>
                        <button
                            v-if="!recording"
                            v-show="isFound('Record')"
                            type="button"
                            class="menu-item"
                            title="Record the screen as a video"
                            @click="startCapture"
                        >
                            <i class="fa-solid fa-video"></i>
                            <matched-text text="Record" />
                        </button>
                        <button
                            v-if="recording"
                            v-show="isFound('End Rec')"
                            type="button"
                            class="menu-item"
                            @click="stopCapture"
                        >
                            <i class="fa-solid fa-stop"></i>
                            <matched-text text="End Rec" />
                        </button>
                        <a
                            v-if="chunks"
                            v-show="isFound('Download')"
                            class="menu-item"
                            title="Download the recorded video"
                            :href="downloadURL"
                            :download="fileName"
                        >
                            <i class="fa-solid fa-download"></i>
                            <matched-text text="Download" />
                        </a>
                    </div>
                </panel-section>
                <panel-section
                    v-if="files.length > 0 || isTlog"
                    v-show="filesFound"
                    :forced="words.length > 0 ? true : null"
                    name="files"
                    title="Files"
                    description="To download"
                    :note="files.length + Number(isTlog)"
                >
                    <div class="files">
                        <tree-row
                            v-if="isTlog"
                            v-show="isFound('Trimmed log')"
                            label="Trimmed log"
                            icon="fa-scissors"
                            title="Download a log with starting and end time matching the current views"
                            @choose="downloadTrimmed"
                        />
                        <tree-row
                            v-for="{ path, name, folder, size } in files"
                            v-show="isFound(path)"
                            :key="path"
                            :label="name"
                            :description="folder"
                            :title="`Download ${path}`"
                            :note="size"
                            icon="fa-file-arrow-down"
                            @choose="downloadFile(path)"
                        />
                    </div>
                </panel-section>
            </div>
            <footer class="footer">
                <a href="https://github.com/ardupilot/uavlogviewer"
                    ><i class="fa-brands fa-github" aria-hidden="true"></i
                    >GitHub</a
                >
                <a
                    href="https://ardupilot.org/copter/docs/common-uavlogviewer.html"
                    title="Guide in the ArduPilot wiki"
                    ><i class="fa-solid fa-book" aria-hidden="true"></i>Guide</a
                >
                <span class="version" :title="`Built ${state.buildDate}`"
                    >{{ state.version }} · {{ state.commit }}</span
                >
            </footer>
        </Collapse>
    </div>
</template>
<script>
import logo from "@/assets/images/logo.svg";
import FileManager from "@/features/loader/components/FileManager.vue";
import MessageMenu from "./SideBarMessageMenu.vue";
import MatchedText from "./MatchedText.vue";
import TreeRow from "./TreeRow.vue";
import { matches, searchWords } from "@/features/sidebar/lib/search.js";
import { computed } from "vue";
import { store, undoablePlots, undoPlots } from "@/shared/stores/index.js";
import { downloadData } from "@/shared/lib/download.js";
import PlotSetup from "@/features/plot/components/PlotSetup.vue";
import Collapse from "@/shared/ui/Collapse.vue";
import PanelSection from "@/shared/ui/PanelSection.vue";

// the tool windows, by use; flag is what shows them in the store
const WIDGETS = [
    { flag: "showAttitude", name: "Attitude", icon: "fa-plane-departure" },
    { flag: "showRcInputs", name: "RC Inputs", icon: "fa-gamepad" },
    { flag: "showParams", name: "Parameters", icon: "fa-sliders" },
    { flag: "showMessages", name: "Messages", icon: "fa-comment" },
    { flag: "showDeviceIDs", name: "Sensors", icon: "fa-microchip" },
    { flag: "showEkfHelper", name: "EKF Helper", icon: "fa-heart-pulse" },
    { flag: "showMagfit", name: "Mag Fit", icon: "fa-compass" },
];

export default {
    name: "Sidebar",
    components: {
        PlotSetup,
        MessageMenu,
        MatchedText,
        FileManager,
        Collapse,
        PanelSection,
        TreeRow,
    },
    // to the lists, and to the names, which show what was found
    provide() {
        return { words: computed(() => this.words) };
    },
    data() {
        return {
            logo,
            search: "",
            state: store,
            chunks: false,
            blob: null,
            recording: false,
            recorder: null,
            stream: null,
            downloadURL: "",
            fileName: "video.mp4",
        };
    },
    computed: {
        words() {
            return searchWords(this.search);
        },
        toolsFound() {
            const names = this.widgets.map(({ name }) => name);
            names.push(this.recording ? "End Rec" : "Record");
            if (this.chunks) {
                names.push("Download");
            }
            return names.some(this.isFound);
        },
        filesFound() {
            const names = this.files.map(({ path }) => path);
            if (this.isTlog) {
                names.push("Trimmed log");
            }
            return names.some(this.isFound);
        },
        plotTitle() {
            if (this.state.expressions.length === 0) {
                return "Plot a preset or a field first";
            }
            return this.state.plotOn ? "Hide the plot" : "Show the plot";
        },
        mapTitle() {
            if (!this.state.mapAvailable) {
                return "This log has no positions";
            }
            return this.state.showMap ? "Hide the 3D view" : "Show the 3D view";
        },
        undoable() {
            return undoablePlots(this.state);
        },
        undoText() {
            const { plots, names } = this.undoable;
            const count =
                plots.length === 1 ? "1 plot" : `${plots.length} plots`;
            return `${count} ${names.length > 0 ? "replaced" : "removed"}`;
        },
        openWindows() {
            const open = this.widgets.filter(({ flag }) => this.state[flag]);
            return open.length > 0 ? `${open.length} open` : "";
        },
        isTlog() {
            return this.state.logType === "tlog";
        },
        widgets() {
            // these two need their data
            const missing = {
                showParams: !this.state.params,
                showMessages: !this.state.textMessages,
            };
            return WIDGETS.filter(({ flag }) => !missing[flag]);
        },
        // the files inside a DataFlash log, such as @SYS/uarts.txt
        files() {
            return Object.entries(this.state.files ?? {}).map(
                ([path, { length }]) => {
                    const cut = path.lastIndexOf("/");
                    return {
                        path,
                        name: path.slice(cut + 1),
                        folder: path.slice(0, Math.max(cut, 0)),
                        size:
                            length < 1000
                                ? `${length} B`
                                : `${(length / 1000).toFixed(1)} kB`,
                    };
                },
            );
        },
    },
    watch: {
        // another log has other fields
        "state.processDone"() {
            this.search = "";
        },
        blob() {
            this.downloadURL = URL.createObjectURL(this.blob);
        },
    },
    methods: {
        undoPlots,
        isFound(name) {
            return matches(name, this.words);
        },
        clearSearch() {
            this.search = "";
            this.$refs.search.focus();
        },
        startCapture() {
            navigator.mediaDevices
                .getDisplayMedia({ video: { mediaSource: "screen" } })
                .then((stream) => {
                    this.record(stream);
                })
                .catch((err) => {
                    console.error("Error:" + err);
                    return null;
                });
        },

        stopCapture() {
            this.recorder.stop();
            this.stream.getTracks().forEach((track) => track.stop());
        },

        record(stream) {
            const recorder = new MediaRecorder(stream);
            const chunks = [];
            recorder.ondataavailable = (e) => chunks.push(e.data);

            this.stream = stream;
            this.recorder = recorder;
            this.recorder.start();

            this.recording = true;

            recorder.onstop = () => {
                const completeBlob = new Blob(chunks, { type: chunks[0].type });
                this.chunks = true;
                this.blob = completeBlob;
                this.recording = false;
            };
        },

        downloadTrimmed() {
            this.$eventHub.$emit("trimFile");
        },

        downloadFile(filename) {
            downloadData(this.state.files[filename], filename);
        },
    },
};
</script>
<style scoped>
.nav-side-menu.col-lg-2 {
    padding: 0;
}

/* NAV SIDE MENU */

.nav-side-menu {
    display: flex;
    flex-direction: column;
    padding: 0;
    background: #22272f;
    position: fixed;
    top: 0;
    height: 100%;
    color: rgb(255 255 255);
}

.nav-side-menu .toggle-btn {
    display: none;
}

.menu-content.show,
.menu-content.collapsing {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
}

.scroller {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden auto;
}

.undo {
    position: sticky;
    bottom: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    padding: 0 0.75rem;
    border-top: 1px solid rgb(91 100 117 / 40%);
    background: #1a1e24;
    font-size: 0.8125rem;
}

/* they open upwards; in a low window they scroll and leave room for the lists */
.fixed-sections {
    flex: none;
    max-height: 60%;
    overflow: hidden auto;
}

.fixed-sections .menu-grid {
    margin: 0;
    padding: 0.625rem 0.75rem 0.75rem;
}

.files {
    max-height: 30vh;
    padding: 0.25rem 0;
    overflow: hidden auto;
}

.search {
    position: relative;
    margin: 0 0.75rem 0.75rem;
}

.search > i {
    position: absolute;
    top: 0;
    left: 0.75rem;
    color: #6b7280;
    font-size: 0.8125rem;
    line-height: 2rem;
    pointer-events: none;
}

.search input {
    box-sizing: border-box;
    width: 100%;
    height: 2rem;
    padding: 0 2.25rem;
    border: 1px solid rgb(133 133 133);
    border-radius: 4px;
    background: #fff;
    color: #141924;
    font-family: inherit;
    font-size: 0.8125rem;
}

/* Chrome and Edge draw their own; Firefox has none */
.search input::-webkit-search-cancel-button {
    display: none;
}

.search button {
    position: absolute;
    top: 4px;
    right: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: none;
    color: #6b7280;
    font-size: 0.875rem;
    transition: background-color 0.15s ease;
}

.search button:hover {
    background: rgb(0 0 0 / 10%);
}

.search button:active {
    background: rgb(0 0 0 / 18%);
}

.search input::placeholder {
    color: #6b7280;
    opacity: 1;
}

.footer {
    display: flex;
    flex: none;
    align-items: center;
    gap: 1rem;
    height: 2rem;
    padding: 0 0.75rem;
    border-top: 1px solid rgb(91 100 117 / 40%);
    background: #1a1e24;
    color: #a0a8b8;
    font-size: 0.75rem;
}

.footer a {
    color: inherit;
    transition: color 0.15s ease;
}

.footer a:hover {
    color: #fff;
}

.footer i {
    margin-right: 0.375rem;
    font-size: 0.875rem;
}

.version {
    margin-left: auto;
}

/* BRAND */

.brand {
    flex: none;
    height: 50px;
    margin: 0;
    border-bottom: 1px solid rgb(91 100 117 / 40%);
    background: #1a1e24;
    font-size: 22px;
}

.brand a {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    height: 100%;
    color: #fff;
}

.brand img {
    width: 28px;
    height: 28px;
}

/* TABHOLDER */

.tabholder {
    display: flex;
    justify-content: space-evenly;
    padding: 0 0 12px;
}

/* MEDIA QUERIES */

@media only screen and (max-width: 992px) {
    .nav-side-menu {
        position: fixed;
        width: 100%;
        height: auto;
        max-height: 100%;
        z-index: 1002;
    }

    .nav-side-menu .toggle-btn {
        display: block;
        cursor: pointer;
        position: absolute;
        right: 10px;
        margin: 0;
        top: 5px;
        z-index: 10;
        padding: 3px;
        background-color: rgb(248 248 248 / 76.9%);
        color: rgb(58 58 58);
        height: auto;
        width: 40px;
        text-align: center;
        border-radius: 2px;
    }
}

/* MIN */

@media only screen and (min-width: 991px) and (max-width: 1439px) {
    .nav-side-menu.col-lg-2 {
        width: 27%;
        max-width: 27%;
    }
}

@media only screen and (min-width: 1440px) and (max-width: 2000px) {
    .nav-side-menu.col-lg-2 {
        width: 20%;
        max-width: 20%;
    }
}

@media only screen and (min-width: 2000px) {
    .nav-side-menu.col-lg-2 {
        width: 15%;
        max-width: 15%;
    }
}
</style>

<style>
/* SCROLLBAR -- white thumb to stand out against the dark sidebar.
   The tool windows have their own dark one (widget.css), so these rules are
   scoped to .nav-side-menu. */

.nav-side-menu,
.nav-side-menu * {
    scrollbar-width: thin; /* Firefox: thin bar */
    scrollbar-color: rgb(255 255 255 / 60%) transparent; /* Firefox: white thumb on empty track */
}

.nav-side-menu::-webkit-scrollbar,
.nav-side-menu ::-webkit-scrollbar {
    width: 12px; /* matches prior size, no layout shift */
    background-color: rgb(0 0 0 / 0%);
}

.nav-side-menu::-webkit-scrollbar-thumb,
.nav-side-menu ::-webkit-scrollbar-thumb {
    border-radius: 5px; /* matches prior radius */
    box-shadow: inset 0 0 6px rgb(0 0 0 / 10%); /* preserves prior subtle inset */
    background: rgb(255 255 255 / 60%); /* white thumb */
}
</style>
