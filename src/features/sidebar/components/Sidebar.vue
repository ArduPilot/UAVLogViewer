<template>
    <div class="nav-side-menu col-lg-2">
        <!-- HEADER -->
        <h1 class="brand">
            <a class="github" href="https://github.com/ardupilot/uavlogviewer">
                <img :src="githubIcon" alt="UAV Log Viewer on GitHub" />
            </a>
            <a href="/"
                ><b>UAV</b> Log Viewer<i class="fa-solid fa-plane"></i></a
            ><a
                class="github"
                href="https://ardupilot.org/copter/docs/common-uavlogviewer.html"
                ><img
                    :src="wikiIcon"
                    alt="UAV Log Viewer in the ArduPilot wiki"
            /></a>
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
                            <i class="fa-solid fa-play"></i>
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
import Dropzone from "@/features/loader/components/SideBarFileManager.vue";
import MessageMenu from "./SideBarMessageMenu.vue";
import { store } from "@/shared/stores/index.js";
import { downloadData } from "@/shared/lib/download.js";
import PlotSetup from "@/features/plot/components/PlotSetup.vue";
import Collapse from "@/shared/ui/Collapse.vue";
import githubIcon from "@/assets/images/GitHub-Mark-64px.png";
import wikiIcon from "@/assets/images/wiki.svg";

// the tool windows, by use; flag is what shows them in the store
const WIDGETS = [
    { flag: "showAttitude", name: "Attitude", icon: "fa-plane-departure" },
    { flag: "showRcInputs", name: "RC Inputs", icon: "fa-gamepad" },
    { flag: "showParams", name: "Parameters", icon: "fa-gears" },
    { flag: "showMessages", name: "Messages", icon: "fa-comment" },
    { flag: "showDeviceIDs", name: "Sensors", icon: "fa-microchip" },
    { flag: "showEkfHelper", name: "EKF Helper", icon: "fa-compass" },
    { flag: "showMagfit", name: "Mag Fit", icon: "fa-magnet" },
];

export default {
    name: "Sidebar",
    components: { PlotSetup, MessageMenu, Dropzone, Collapse },
    data() {
        return {
            githubIcon,
            wikiIcon,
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
</style>

<style>
span.buildinfo {
    font-size: 70%;
    margin-left: 1rem;
    display: block;
    opacity: 0.5;
}

a.section {
    margin-left: 6px;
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

/* UL/LI */

.nav-side-menu ul,
.nav-side-menu li {
    list-style: none;
    padding: 0;
    margin: 0;
    line-height: 35px;
    cursor: pointer;
}

.nav-side-menu ul .sub-menu li.active a,
.nav-side-menu li .sub-menu li.active a {
    color: #cc8812;
}

.nav-side-menu ul .sub-menu li,
.nav-side-menu li .sub-menu li {
    background-color: #181c20;
    border: none;
    line-height: 28px;
    border-bottom: 1px solid #23282e;
    margin-left: 0;
}

.nav-side-menu ul .sub-menu li:hover,
.nav-side-menu li .sub-menu li:hover {
    background-color: #020203;
}

.nav-side-menu ul .sub-menu li::before,
.nav-side-menu li .sub-menu li::before {
    content: "\f105";
    display: inline-block;
    padding-left: 10px;
    padding-right: 10px;
    vertical-align: middle;
}

.nav-side-menu li {
    padding-left: 0;
    transition: background-color 0.15s ease;
    border-left: 3px solid #2e353d;
    border-bottom: 1px solid #23282e;
}

.nav-side-menu li a i {
    padding-left: 0;
    width: 20px;
    padding-right: 20px;
}

.nav-side-menu li:hover {
    border-left: 3px solid #01204191;
    background-color: rgb(52 70 100 / 33.6%);
}

i {
    margin: 8px;
}

/* SHOW / HIDE */

/* as many columns as fit, two in the usual widths, aligned with the tabs */
.menu-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7.25rem, 1fr));
    gap: 0.5rem;
    margin: 0 1rem 1rem;
}

/* one column in the middle, with its icons in line */
.menu-grid.centered {
    grid-template-columns: max-content;
    justify-content: center;
}

.menu-title {
    grid-column: 1 / -1;
    margin-top: 0.5rem;
    font-size: 0.8125rem;
    opacity: 0.8;
}

/* every button of the sidebar: the icon in a square, the name beside it; see docs/ui-standard.md */
.menu-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: #fff;
    font-family: inherit;
    font-size: 0.8125rem;
    line-height: 1.2;
    text-align: start;
    text-decoration: none;
    cursor: pointer;
}

.menu-item i {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    margin: 0;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 4px;
    background: #1a1e24;
    font-size: 1.125rem;
    transition: background-color 0.15s ease;
}

.menu-item:hover {
    color: #fff;
}

.menu-item:hover i {
    background: color-mix(in srgb, #1a1e24 92%, white);
}

.menu-item:active i,
.menu-item[aria-pressed="true"] i {
    background: #252b33;
}

.menu-item[aria-pressed="true"] i {
    border-color: #a0a8b8;
}

.menu-item:focus-visible {
    outline: none;
}

.menu-item:focus-visible i {
    border-color: #d47f00;
    box-shadow: 0 0 4px 0 rgb(212 127 0 / 40%);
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

/* BRAND */

.fa-plane {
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

.github img {
    float: left;
    max-height: 30px;
    margin-left: 8px;
    margin-top: 10px;
}

a:hover {
    text-decoration: none;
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

/* LABELS */

label {
    display: block;
    padding: 6px;
}

.wingspan-text {
    width: 20%;
    border: none;
    border-radius: 3px;
    background-color: rgb(175 177 175);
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

    main {
        margin-top: 45px;
    }

    .col-lg-10 {
        max-width: 100%;
        height: 93%;
    }

    .col-md-9 {
        max-width: 100%;
    }
}

/* MIN */

@media only screen and (min-width: 991px) and (max-width: 1439px) {
    .nav-side-menu.col-lg-2 {
        width: 27%;
        max-width: 27%;
    }

    .col-lg-10 {
        max-width: 73%;
    }

    main {
        height: 100%;
    }
}

@media only screen and (min-width: 1440px) and (max-width: 2000px) {
    .nav-side-menu.col-lg-2 {
        width: 20%;
        max-width: 20%;
    }

    main {
        height: 100%;
    }

    .col-lg-10 {
        max-width: 80%;
    }
}

@media only screen and (min-width: 2000px) {
    .nav-side-menu.col-lg-2 {
        width: 15%;
        max-width: 15%;
    }

    main {
        height: 100%;
    }

    .col-lg-10 {
        max-width: 85%;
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
