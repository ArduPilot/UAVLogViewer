import { createRouter, createWebHashHistory } from "vue-router";
import Layout from "@/app/Layout.vue";

// hash URLs (/#/, /#/plot) as with Vue Router 3's default mode
export default createRouter({
    history: createWebHashHistory(),
    routes: [
        {
            path: "/",
            name: "Home",
            component: Layout,
        },
        {
            path: "/plot",
            name: "Plot",
            // only the detached plot windows need it
            component: () =>
                import("@/features/plot/components/PlotlyPopup.vue"),
        },
        {
            path: "/v/:id",
            name: "View",
            component: Layout,
        },
    ],
});
