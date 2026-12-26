import AttitudeWidget from "@/features/widgets/instances/AttitudeWidget.vue";
import EkfHelperTool from "@/features/widgets/instances/EkfHelperTool.vue";
import MessageViewer from "@/features/widgets/instances/MessageViewer.vue";
import { resetLogState, store } from "@/shared/stores/index.js";

// The windows open at the current moment of the flight: the events only tell the changes

const ATT = {
    time_boot_ms: [100, 200, 300],
    Roll: [1, 2, 3],
    Pitch: [4, 5, 6],
    Yaw: [90, 180, 270],
};

function openAttitude(messages) {
    const vm = {
        ...AttitudeWidget.data(),
        state: { messages, cursorTime: store.cursorTime },
        $eventHub: { $on() {} },
        setTime: AttitudeWidget.methods.setTime,
    };
    AttitudeWidget.mounted.call(vm);
    return [vm.roll, vm.pitch, vm.yaw];
}

afterEach(resetLogState);

test("the attitude opens where the flight is, or at the first sample", () => {
    expect(openAttitude({ ATT })).toEqual([-1, 4, 90]);
    store.cursorTime = 200;
    expect(openAttitude({ ATT })).toEqual([-2, 5, 180]);
    expect(openAttitude({})).toEqual([0, 0, 0]);
});

test("the EKF window opens where the flight is", () => {
    expect(EkfHelperTool.data().cursorTime).toBe(0);
    store.cursorTime = 200;
    expect(EkfHelperTool.data().cursorTime).toBe(200);
});

test("all the messages show until the flight leaves its start", () => {
    expect(MessageViewer.data().cursorTime).toBeNull();
    store.currentTrajectory = [[0, 0, 0, 150]];
    store.cursorTime = 150;
    expect(MessageViewer.data().cursorTime).toBeNull();
    store.cursorTime = 200;
    expect(MessageViewer.data().cursorTime).toBe(200);
});

test("another log starts without a cursor time", () => {
    store.cursorTime = 200;
    resetLogState();
    expect(store.cursorTime).toBeNull();
});
