<template>
    <div class="nav-side-menu col-lg-2">
        <!-- HEADER -->
        <h1 class="brand">
            <a
                class="header-link"
                href="https://github.com/ardupilot/uavlogviewer"
                title="Source code on GitHub"
                aria-label="UAV Log Viewer on GitHub"
                ><i class="fa-brands fa-github"></i
            ></a>
            <a href="/"
                ><b>UAV</b> Log Viewer<i class="fa-solid fa-jet-fighter"></i></a
            ><a
                class="header-link"
                href="https://ardupilot.org/copter/docs/common-uavlogviewer.html"
                title="Guide in the ArduPilot wiki"
                aria-label="UAV Log Viewer in the ArduPilot wiki"
                ><i class="fa-solid fa-book"></i
            ></a>
        </h1>
        <!-- TABHOLDER -->
        <i
            v-collapse-toggle="'menucontent'"
            class="fa-solid fa-bars fa-2x toggle-btn"
        ></i>
        <Collapse name="menucontent" class="menu-content" visible>
            <span v-if="state.file" class="filename" :title="state.file">{{
                state.file
            }}</span>
            <div class="tabholder">
                <!-- Home -->
                <button
                    v-if="!state.processDone"
                    type="button"
                    class="menu-item"
                    :aria-pressed="selected === 'home'"
                    @click="selected = 'home'"
                >
                    <i class="fa-solid fa-house"></i>Home
                </button>
                <!-- Plot -->
                <button
                    v-if="state.processDone"
                    type="button"
                    class="menu-item"
                    :aria-pressed="selected === 'plot'"
                    @click="selected = 'plot'"
                >
                    <i class="fa-solid fa-chart-line"></i>Plot
                </button>
                <!-- 3D: reopens the 3D view after its close button -->
                <button
                    v-if="state.mapAvailable && !state.showMap"
                    type="button"
                    class="menu-item"
                    title="Show the 3D view"
                    @click="state.showMap = true"
                >
                    <i class="fa-solid fa-cube"></i>3D
                </button>
                <!-- more -->
                <button
                    v-if="state.processDone"
                    type="button"
                    class="menu-item"
                    title="Tool windows, recording and downloads"
                    aria-label="Tool windows, recording and downloads"
                    :aria-pressed="selected === 'other'"
                    @click="selected = 'other'"
                >
                    <i class="fa-solid fa-ellipsis-vertical"></i>
                </button>
            </div>
        </Collapse>
        <!-- TOGGLE MENU -->
        <div class="menu-list">
            <Collapse name="menucontent" class="menu-content" visible>
                <div :style="{ display: selected === 'plot' ? '' : 'none' }">
                    <plotSetup />
                    <message-menu />
                </div>
                <div v-if="selected === 'home'">
                    <Dropzone />
                    <span class="buildinfo">Commit {{ state.commit }}</span>
                    <span class="buildinfo">Built {{ state.buildDate }}</span>
                </div>
                <div v-if="selected === 'other'">
                    <!-- PARAM/MESSAGES/RADIO -->
                    <div v-if="state.processDone" class="menu-grid">
                        <span class="menu-title">Show / Hide</span>
                        <button
                            v-for="{ flag, name, icon } in widgets"
                            :key="flag"
                            type="button"
                            class="menu-item"
                            :aria-pressed="state[flag]"
                            @click="state[flag] = !state[flag]"
                        >
                            <i class="fa-solid" :class="icon"></i>
                            <span>{{ name }}</span>
                        </button>
                        <span class="menu-title">Record / Export</span>
                        <button
                            v-if="!recording"
                            type="button"
                            class="menu-item"
                            @click="startCapture"
                        >
                            <i class="fa-solid fa-video"></i>
                            <span>Record</span>
                        </button>
                        <button
                            v-if="recording"
                            type="button"
                            class="menu-item"
                            @click="stopCapture"
                        >
                            <i class="fa-solid fa-stop"></i>
                            <span>End Rec</span>
                        </button>
                        <a
                            v-if="chunks"
                            class="menu-item"
                            :href="downloadURL"
                            :download="fileName"
                        >
                            <i class="fa-solid fa-download"></i>
                            <span>Download</span>
                        </a>
                        <button
                            v-if="state.logType === 'tlog'"
                            type="button"
                            class="menu-item"
                            title="Download a log with starting and end time matching the current views"
                            @click="downloadTrimmed"
                        >
                            <i class="fa-solid fa-scissors"></i>
                            <span>Trimmed log</span>
                        </button>
                    </div>
                    <div v-if="state.files" class="menu-grid">
                        <span class="menu-title">Files</span>
                        <button
                            v-for="{ path, name, folder, size } in files"
                            :key="path"
                            type="button"
                            class="menu-item file"
                            :title="path"
                            @click="downloadFile(path)"
                        >
                            <i class="fa-solid fa-file-arrow-down"></i>
                            <span class="file-name"
                                >{{ name
                                }}<small v-if="folder">{{
                                    folder
                                }}</small></span
                            >
                            <small>{{ size }}</small>
                        </button>
                    </div>
                </div>
            </Collapse>
        </div>
    </div>
</template>
<script>
import Dropzone from "@/features/loader/components/FileManager.vue";
import MessageMenu from "./SideBarMessageMenu.vue";
import { store } from "@/shared/stores/index.js";
import { downloadData } from "@/shared/lib/download.js";
import PlotSetup from "@/features/plot/components/PlotSetup.vue";
import Collapse from "@/shared/ui/Collapse.vue";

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
    components: { PlotSetup, MessageMenu, Dropzone, Collapse },
    data() {
        return {
            selected: "home",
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
        blob() {
            this.downloadURL = URL.createObjectURL(this.blob);
        },
    },
    created() {
        this.$eventHub.$on("set-selected", this.setSelected);
    },
    beforeUnmount() {
        this.$eventHub.$off("set-selected", this.setSelected);
    },
    methods: {
        setSelected(selected) {
            this.selected = selected;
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
@media (min-width: 575px) and (max-width: 992px) {
    a {
        padding: 2px 60px 2px 55px;
    }
}

span.buildinfo {
    font-size: 70%;
    margin-left: 1rem;
    display: block;
    opacity: 0.5;
}

.nav-side-menu.col-lg-2 {
    padding: 0;
}

/* NAV SIDE MENU */

.nav-side-menu {
    overflow-x: hidden;
    padding: 0;
    background: linear-gradient(0deg, rgb(20 25 36) 51%, rgb(37 47 71) 100%);
    position: fixed;
    top: 0;
    height: 100%;
    color: rgb(255 255 255);
}

.nav-side-menu .toggle-btn {
    display: none;
}

/* a list: name and folder, and the size at the end of the row */
.menu-item.file {
    grid-column: 1 / -1;
}

.file-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.file small {
    font-size: 0.6875rem;
    opacity: 0.7;
}

.file-name small {
    display: block;
}

/* BRAND */

.brand .fa-jet-fighter {
    margin: 8px;
    font-size: 18px;
}

.brand {
    text-align: center;
    font-size: 22px;
    padding-left: 0;
    line-height: 50px;
    margin-bottom: 0;
    color: rgb(54 72 114);
    background-color: rgb(248 248 248 / 91.8%);
    display: block;
}

.brand a {
    text-decoration: none;
    color: rgb(54 72 114);
}

.header-link {
    float: left;
    margin: 10px 0 0 8px;
}

.header-link i {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    margin: 0;
    font-size: 26px;
}

/* TABHOLDER */

.tabholder {
    display: flex;
    justify-content: space-evenly;
    padding: 0 0 12px;
}

/* without a log there is no file name above the tabs to keep them off the header */
.tabholder:first-child {
    padding-top: 12px;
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

/* one line; the whole name shows on hover */
.filename {
    display: block;
    overflow: hidden;
    margin: 0.5rem 1rem;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.8;
}
</style>

<style>
/* What reaches the lists of the child components (plots, presets, fields). Every rule starts with
   .nav-side-menu, so nothing leaks out of the sidebar. */

.nav-side-menu ul,
.nav-side-menu li {
    list-style: none;
    padding: 0;
    margin: 0;
    line-height: 35px;
    cursor: pointer;
}

.nav-side-menu li {
    padding-left: 0;
    transition: background-color 0.15s ease;
    border-left: 3px solid #2e353d;
    border-bottom: 1px solid #23282e;
}

.nav-side-menu li:hover {
    border-left: 3px solid #01204191;
    background-color: rgb(52 70 100 / 33.6%);
}

.nav-side-menu a.section {
    margin-left: 6px;
}

/* SCROLLBAR -- white thumb to stand out against the dark sidebar gradient.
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
    background: rgb(
        255 255 255 / 60%
    ); /* white thumb, replacing the blue gradient */
}
</style>
