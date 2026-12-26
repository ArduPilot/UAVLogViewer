import RcInputsViewer from "@/features/widgets/instances/RcInputsViewer.vue";

// channels: roll, pitch, throttle, yaw, from 0 to 100
const sticks = (radioMode, channels) =>
    RcInputsViewer.computed.sticks.call({
        state: { radioMode },
        channels,
        rollMap: 0,
        pitchMap: 1,
        throttleMap: 2,
        yawMap: 3,
        travel: RcInputsViewer.methods.travel,
    });

test("mode 2: throttle and yaw on the left, pitch and roll on the right", () => {
    const [left, right] = sticks("2", [100, 50, 0, 50]);
    // throttle down, roll to the right
    expect(left).toMatchObject({ vertical: "Throttle", horizontal: "Yaw" });
    expect([left.x, left.y]).toEqual([0, 35]);
    expect(right).toMatchObject({ vertical: "Pitch", horizontal: "Roll" });
    expect([right.x, right.y]).toEqual([35, 0]);
});

test("mode 1: throttle on the right", () => {
    const [left, right] = sticks("1", [50, 50, 100, 50]);
    expect([left.vertical, right.vertical]).toEqual(["Pitch", "Throttle"]);
    expect([right.x, right.y]).toEqual([0, -35]);
});

test("the sticks stay inside the gate", () => {
    const [left, right] = sticks("2", [130, -20, 140, -30]);
    expect([left.x, left.y, right.x, right.y]).toEqual([-35, -35, 35, 35]);
});

test("the throttle goes from its minimum to its maximum, the others around their trim", () => {
    const params = {
        RC1_TRIM: 1510,
        RC3_MIN: 1050,
        RC3_MAX: 1950,
        RC3_TRIM: 1050,
    };
    const position = (value, channel) =>
        RcInputsViewer.methods.position.call(
            {
                throttleMap: 2,
                state: { params: { get: (name) => params[name] } },
            },
            value,
            channel,
        );
    expect([1050, 1500, 1950].map((value) => position(value, 2))).toEqual([
        0, 50, 100,
    ]);
    expect(position(1510, 0)).toBe(50);
    // without parameters
    expect(position(1600, 1)).toBe(60);
    params.RC3_REV = -1;
    expect(position(1950, 2)).toBe(0);
});

describe("the sticks' data", () => {
    const open = async (messageTypes, messages) => {
        const asked = [];
        const heard = [];
        const widget = {
            state: { messageTypes, messages },
            $eventHub: {
                $emit: (event, type) => asked.push(type),
                $on: (event) => heard.push(event),
            },
            setTime() {},
            load: RcInputsViewer.methods.load,
        };
        await RcInputsViewer.methods.init.call(widget);
        return { asked, heard, at: (time) => widget.interpolated?.at(time) };
    };
    test("asks only for the message the log has and follows the time and the cursor", async () => {
        const RCIN = {
            time_boot_ms: [0, 10],
            C1: [1000, 1000],
            C2: [1100, 1100],
            C3: [1200, 1200],
            C4: [1300, 1300],
        };
        const { asked, heard, at } = await open({ RCIN: {} }, { RCIN });
        expect(asked).toEqual(["RCIN"]);
        expect(heard).toEqual(["cesium-time-changed", "hoveredTime"]);
        expect(at(5)).toEqual([1000, 1100, 1200, 1300]);
    });

    test("asks for nothing when the log has neither", async () => {
        const { asked, heard } = await open({ ATT: {} }, {});
        expect([asked, heard]).toEqual([[], []]);
    });
});
