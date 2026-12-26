<template>
    <Teleport to="body">
        <div
            ref="dialog"
            class="modal fade"
            tabindex="-1"
            aria-hidden="true"
            :aria-label="title"
        >
            <div class="modal-dialog">
                <div class="modal-content">
                    <h2 class="title">
                        {{ title }}
                        <button
                            type="button"
                            class="remove-button"
                            title="Close"
                            aria-label="Close"
                            @click="$emit('cancel')"
                        >
                            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                        </button>
                    </h2>
                    <div class="body"><slot /></div>
                    <div class="buttons">
                        <button
                            type="button"
                            class="text-button"
                            @click="$emit('cancel')"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            class="text-button ok"
                            @click="$emit('ok')"
                        >
                            {{ okText }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </Teleport>
</template>

<script>
import BsModal from "bootstrap/js/dist/modal";
import ScrollBarHelper from "bootstrap/js/dist/util/scrollbar";

// A dialog with Cancel and another button, which emits "ok", shown while `show` is true. The
// parent decides what it does and when to close it: Cancel, the X, Escape and a click outside
// emit "cancel".
// Bootstrap's Modal shows it (backdrop, fade, focus kept inside, page scroll locked). It is
// teleported to the end of <body>, so no positioned ancestor can hide it.
export default {
    name: "Modal",
    props: {
        show: { type: Boolean, default: false },
        title: { type: String, required: true },
        // what the button does: "Save", "Delete"
        okText: { type: String, required: true },
    },
    emits: ["ok", "cancel"],
    watch: {
        show() {
            this.apply();
        },
    },
    mounted() {
        const dialog = this.$refs.dialog;
        this.modal = new BsModal(dialog);
        dialog.addEventListener("hide.bs.modal", this.onHide);
        dialog.addEventListener("shown.bs.modal", this.onShown);
        dialog.addEventListener("hidden.bs.modal", this.apply);
        this.apply();
    },
    beforeUnmount() {
        const open = this.$refs.dialog.classList.contains("show");
        this.modal.dispose();
        if (open) {
            // dispose() removes the backdrop but leaves the page scroll locked
            document.body.classList.remove("modal-open");
            new ScrollBarHelper().reset();
        }
    },
    methods: {
        // Bootstrap ignores show()/hide() while a transition runs: called again after each one
        apply() {
            const open = this.$refs.dialog.classList.contains("show");
            if (this.show && !open) {
                this.modal.show();
            } else if (!this.show && open) {
                this.modal.hide();
            }
        },
        // Escape or a click outside: let the parent decide instead of closing here
        onHide(event) {
            if (this.show) {
                event.preventDefault();
                this.$emit("cancel");
            }
        },
        // autofocus has no effect in Bootstrap modals: focus the field once the dialog is shown,
        // or the button if there is none, so Enter works
        onShown() {
            this.$refs.dialog.querySelector("[autofocus], .ok").focus();
            this.apply();
        },
    },
};
</script>

<style scoped>
/* outside the app's element, whose font it needs */
.modal {
    --bs-modal-width: 420px;

    font-family: "Nunito Sans", sans-serif;
    font-size: 0.8125rem;
}

.modal-content {
    overflow: hidden;
    border: 1px solid rgb(91 100 117 / 76%);
    border-radius: 5px;
    background: #22272f;
    color: #fff;
}

.title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 34px;
    margin: 0;
    padding: 0 0.375rem 0 0.75rem;
    border-bottom: 1px solid rgb(91 100 117 / 40%);
    background: #1a1e24;
    font-size: inherit;
    font-weight: 700;
}

.title i {
    color: #a0a8b8;
    font-size: 0.875rem;
}

.body {
    padding: 0.75rem;
    line-height: 1.5;
}

.buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    padding: 0 0.75rem 0.75rem;
}

/* what the dialog is for */
.ok {
    border-color: #a0a8b8;
    background: #252b33;
}

.ok:hover {
    background: color-mix(in srgb, #252b33 92%, white);
}
</style>
