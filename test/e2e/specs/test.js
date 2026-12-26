// For authoring Nightwatch tests, see
// http://nightwatchjs.org/guide#usage

export default {
    "default e2e tests": function (browser) {
        // automatically uses dev Server port from /config.index.js
        // default: http://localhost:8080
        // see nightwatch.conf.js
        const devServer = browser.globals.devServerURL;

        browser
            .url(devServer)
            .waitForElementVisible("#drop_zone", 5000)
            .assert.elementPresent(".fa-file-waveform")
            .end();
    },
};
