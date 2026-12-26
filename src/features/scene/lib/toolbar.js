import { knockout } from "cesium";

import {
    CONTOUR_LINES_ICON,
    FOLLOW_CAMERA_ICON,
    FREE_CAMERA_ICON,
} from "@/features/scene/lib/toolbarIcons.js";

const fontAwesome = (name) =>
    `<i class="fa-solid fa-${name}" style="font-style: unset;"></i>`;

// A button on Cesium's toolbar (top right), styled like Cesium's own; icon is its HTML
function addButton(viewer, { id, title, icon, onClick, className = "" }) {
    const toolbar = viewer.container.querySelector(".cesium-viewer-toolbar");
    const wrapper = document.createElement("span");
    wrapper.classList.add("cesium-navigationHelpButton-wrapper");
    const button = document.createElement("button");
    button.type = "button";
    button.id = id;
    button.className =
        `cesium-button cesium-toolbar-button ${className}`.trim();
    button.title = title;
    button.innerHTML = icon;
    button.addEventListener("click", onClick);
    wrapper.append(button);
    toolbar.append(wrapper);
}

// Adds the app's buttons to Cesium's toolbar. The actions are functions without arguments:
// drawBathymetry, toggleFollow, fitFlight, toggleSettings, closeSettings and close.
export function addToolbar(viewer, actions) {
    const help = viewer.navigationHelpButton.viewModel;
    help.tooltip = "How to move the camera";
    Object.assign(viewer.sceneModePicker.viewModel, {
        tooltip3D: "3D globe",
        tooltip2D: "2D map",
        tooltipColumbusView: "Flat map in perspective",
    });

    // the help, the imagery and the settings open in the same place, one at a time
    const imagery = viewer.baseLayerPicker?.viewModel; // only online
    const closeSettings = (open) => {
        if (open) {
            actions.closeSettings();
        }
    };
    knockout.getObservable(help, "showInstructions").subscribe(closeSettings);
    if (imagery) {
        knockout
            .getObservable(imagery, "dropDownVisible")
            .subscribe(closeSettings);
    }

    addButton(viewer, {
        id: "cesium-bathymetry-button",
        title: "Draw the bottom measured by the rangefinder",
        icon: CONTOUR_LINES_ICON,
        onClick: actions.drawBathymetry,
    });
    addButton(viewer, {
        id: "cesium-follow-button",
        // showFollowing() sets both
        title: "",
        icon: "",
        onClick: actions.toggleFollow,
    });
    addButton(viewer, {
        id: "cesium-fit-button",
        title: "Fit the whole flight in the view",
        icon: fontAwesome("route"),
        onClick: actions.fitFlight,
    });
    addButton(viewer, {
        id: "cesium-settings-button",
        title: "3D view settings",
        icon: fontAwesome("gear"),
        onClick: () => {
            actions.toggleSettings();
            help.showInstructions = false;
            if (imagery) {
                imagery.dropDownVisible = false;
            }
        },
    });
    addButton(viewer, {
        id: "cesium-close-button",
        title: "Hide the 3D view",
        className: "cesium-close-button",
        icon:
            '<svg viewbox="0 0 40 40">' +
            '<path class="close-x" d="M 10,10 L 30,30 M 30,10 L 10,30" />' +
            "</svg>",
        onClick: actions.close,
    });
}

// The follow button's icon shows the camera's mode, its tooltip what a click does
export function showFollowing(following) {
    const button = document.getElementById("cesium-follow-button");
    if (!button) {
        return;
    }
    button.innerHTML = following ? FOLLOW_CAMERA_ICON : FREE_CAMERA_ICON;
    button.title = following
        ? "The camera follows the vehicle: click to free it"
        : "The camera is free: click to follow the vehicle";
    button.setAttribute("aria-label", "Follow the vehicle");
    button.setAttribute("aria-pressed", String(following));
}
