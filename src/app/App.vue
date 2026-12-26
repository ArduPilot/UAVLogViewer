<!-- mounted into index.html's #app -->
<template>
    <router-view />
</template>

<script>
export default {
    name: "App",
};
</script>

<style>
@import url("https://fonts.googleapis.com/css?family=Nunito+Sans&display=swap");

#app {
    height: 100%;
    font-family: "Nunito Sans", sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
}

html,
body {
    overscroll-behavior-y: contain;
}

/* errors next to what failed, see docs/ui-standard.md. The letters are centered on their own: the
   icon hangs at their left, and the third column balances it */
.error-text {
    display: grid;
    grid-template-columns: minmax(1.5rem, 1fr) auto minmax(1.5rem, 1fr);
    padding: 0.25rem 0;
    color: #f28b82;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.25rem;
    text-align: center;
}

.error-text i {
    justify-self: end;
    margin: 0 0.5rem 0 0;
    font-size: 1rem;
    line-height: inherit;
}
</style>
