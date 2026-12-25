# Widgets

The floating tool windows share one shell, one set of handles, one content
wrapper and one set of controls. This is the guide to add or change one. Sizes,
colors, radii and timings of the controls are in [`ui-standard.md`](ui-standard.md).

## Where things are

```plain
src/
├── app/
│   └── Layout.vue               mounts every widget and listens to its close event
└── features/widgets/
    ├── core/
    │   ├── useWidget.js         move, resize and close
    │   └── widget.css           shell, handles, content, modifiers and controls
    └── instances/
        ├── AttitudeWidget.vue
        ├── DeviceIDViewer.vue
        ├── EkfHelperTool.vue
        ├── MagFitTool.vue
        ├── MessageViewer.vue
        ├── ParamViewer.vue
        └── TxInputsViewer.vue
```

A component that calls `useWidget()` goes in `instances/`; any other goes
elsewhere. The 3D settings, for example, are a panel of the 3D view:
`features/scene/components/CesiumSettingsPanel.vue`.

## Add a widget

1. Create `src/features/widgets/instances/<Name>Viewer.vue` from the template and
   script below.
2. Give `useWidget()` a name no other widget has: the window's id is
   `pane<name>`, and `useWidget()` finds the window by it.
3. Add only the CSS that the shell does not have. The controls already have their
   style; don't set their size, radius or colors again.
4. Mount it in `Layout.vue`, with its flag in `shared/stores/index.js`:

    ```vue
    <ParamViewer
        v-if="state.showParams"
        @close="state.showParams = false"
    ></ParamViewer>
    ```

    Without `@close` the close button does nothing, and there is no error. Add
    the widget to `test/unit/specs/layoutWidgets.spec.js`, which checks this.

5. If it can't be resized, declare
   `props: { ...widgetProps, resizeable: { type: Boolean, default: false } }` and
   add `uav-widget--no-resize` to the outer `<div>`.

### Template

```vue
<template>
    <div
        :id="getDivName()"
        class="uav-widget"
        :style="{
            width: width + 'px',
            height: height + 'px',
            top: top + 'px',
            left: left + 'px',
        }"
    >
        <span class="uav-widget__move"></span>
        <span class="uav-widget__resize"></span>
        <span class="uav-widget__close" @click="close()"></span>
        <div class="uav-widget__content">
            <!-- widget content -->
        </div>
    </div>
</template>
```

### Script

```js
import { useWidget, widgetProps } from "@/features/widgets/core/useWidget.js";

export default {
    name: "<Name>Viewer",
    props: widgetProps,
    emits: ["close"],
    setup(props, { emit }) {
        return useWidget(props, emit, {
            name: "<Name>Viewer", // the window's id is pane<Name>Viewer
            width: 300,
            height: 215,
            left: 12, // from the right edge of the sidebar
            top: 0,
        });
    },
};
```

## How moving and resizing work

`useWidget()` listens on the outer `<div>` and looks at where the press starts: the
top-left corner moves the window and the bottom-right corner resizes it. The
move handle works wherever it is, so the instruments have it inside. Each corner is 1.5 times
`--uav-handle-size` (20 px in `widget.css`), so 30 px, and follows that variable.

## Classes

All in `widget.css`, except `--radio`.

| Class                         | Use                                                                   |
| ----------------------------- | --------------------------------------------------------------------- |
| `.uav-widget`                 | The window                                                            |
| `.uav-widget__move`           | Handle in the top-left corner                                         |
| `.uav-widget__resize`         | Handle in the bottom-right corner                                     |
| `.uav-widget__close`          | Close button in the top-right corner                                  |
| `.uav-widget__content`        | Content: scrolls down, wraps long words, ends above the resize handle |
| `.uav-widget__value`          | Value on the right of a list item                                     |
| `.uav-widget--no-resize`      | Hides the resize handle (Attitude, MagFit, TxInputs)                  |
| `.uav-widget--auto`           | The content sets the size (MagFit)                                    |
| `.uav-widget__content--fixed` | The content fills the window and does not scroll (Attitude, TxInputs) |
| `.uav-widget__content--dense` | Less padding at the sides (MagFit)                                    |
| `.uav-widget--radio`          | Green window with 20 px corners, in `TxInputsViewer.vue`              |
| `.uav-widget--instrument`     | Attitude and RC inputs: no window around them, handles inside         |

## Common problems

| Symptom                                                | Cause                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| The close button does nothing                          | `@close` is missing in `Layout.vue`.                                               |
| The window does not move, with an error in the console | The outer `<div>` lacks `:id="getDivName()"`.                                      |
| The content starts lower or more to the right          | The padding is on a child, such as a `<ul>`. It belongs to `.uav-widget__content`. |
| A control looks different from the others              | The widget's own `<style>` sets its size or colors again. Remove it.               |
| A handle in a very rounded corner is cut off           | The shell hides what overflows. See how `.uav-widget--radio` shapes its handles.   |
