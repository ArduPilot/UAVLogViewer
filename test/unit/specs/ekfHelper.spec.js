import EkfHelperTool from "@/features/widgets/instances/EkfHelperTool.vue";

const { solution, flags, summary, groups, advancedGroups, advancedProblems } =
    EkfHelperTool.computed;

// the computed values for one solution status
const view = (value) => {
    const vm = { solution: value };
    vm.flags = flags.call(vm);
    vm.advancedGroups = advancedGroups.call(vm);
    vm.advancedProblems = advancedProblems.call(vm);
    return { ...vm, summary: summary.call(vm), groups: groups.call(vm) };
};
const light = ({ flags: list }, name) => {
    const { status, label } = list.find((flag) => flag.name === name);
    return [status, label];
};

test("a light says what each flag means, not whether it is true", () => {
    // attitude (bit 0), takeoff (bit 11) and gpsGlitching (bit 14)
    const shown = view(1 + 2 ** 11 + 2 ** 14);
    expect(light(shown, "attitude")).toEqual(["good", "Attitude"]);
    expect(light(shown, "horizVel")).toEqual(["bad", "Horizontal speed"]);
    expect(light(shown, "gpsGlitching")).toEqual(["bad", "GPS glitching"]);
    expect(light(shown, "usingGps")).toEqual(["bad", "GPS not in use"]);
    expect(light(shown, "deadReckoning")).toEqual([
        "good",
        "No dead reckoning",
    ]);
    expect(light(shown, "takeoff")).toEqual(["on", "Takeoff"]);
    expect(light(shown, "touchdown")).toEqual(["off", "Touchdown"]);
});

test("the summary counts the problems", () => {
    const flying = 107327; // a healthy flight
    expect(view(flying).summary.status).toBe("good");
    expect(view(flying + 2 ** 14).summary.text).toBe("1 problem");
    expect(view(0).summary).toEqual({ status: "bad", text: "11 problems" });
    // what is closed under "Advanced" also counts there
    expect(view(0).advancedProblems).toBe(4);
    expect(view(flying).advancedProblems).toBe(0);
});

test("every flag is in one group", () => {
    const shown = view(0);
    const names = [...shown.groups, ...shown.advancedGroups].flatMap(
        ({ lights }) => lights.map(({ name }) => name),
    );
    expect(names.toSorted()).toEqual(
        shown.flags.map(({ name }) => name).toSorted(),
    );
});

test("a log without EKF status has no lights", () => {
    expect(solution.call({ state: { messages: {} } })).toBeUndefined();
    expect(view(undefined).groups).toEqual([]);
    expect(view(undefined).advancedGroups).toEqual([]);
    expect(view(undefined).summary.status).toBe("off");
});

test("the status is the last one before the cursor, also at the end of the log", () => {
    const messages = {
        "XKF4[0]": { time_boot_ms: [10, 20, 30], SS: [1, 2, 3] },
    };
    const at = (cursorTime) =>
        solution.call({ state: { messages }, cursorTime });
    expect([0, 10, 25, 30, 99].map(at)).toEqual([1, 1, 2, 3, 3]);
});
