import DeviceIDViewer from "@/features/widgets/instances/DeviceIDViewer.vue";

// bus type, bus, address and device type, as ArduPilot packs them
const id = (busType, bus, address, devtype) =>
    busType | (bus << 3) | (address << 8) | (devtype << 16);

test("each device has the name of its type, by the parameter it is in", () => {
    const viewer = {
        ...DeviceIDViewer.methods,
        state: {
            params: {
                values: {
                    COMPASS_DEV_ID: id(1, 0, 0x0c, 0x09),
                    COMPASS_DEV_ID2: id(3, 0, 125, 1),
                    COMPASS_DEV_ID3: id(6, 0, 0, 1),
                    COMPASS_DEV_ID4: 0, // none
                    INS_ACC_ID: id(2, 1, 1, 0x34),
                    BARO1_DEVID: id(2, 1, 3, 0x0b),
                    ARSPD_DEVID: id(1, 0, 0x28, 0x7f),
                    ATC_RAT_RLL_P: 0.135,
                },
            },
        },
    };
    viewer.update();
    expect(
        viewer.devices.map(({ param, deviceName, busType }) => [
            param,
            deviceName,
            busType,
        ]),
    ).toEqual([
        ["COMPASS_DEV_ID", "AK09916", "I2C"],
        // on these buses the number is not of a chip
        ["COMPASS_DEV_ID2", "UAVCAN", "UAVCAN"],
        ["COMPASS_DEV_ID3", "EAHRS", "EAHRS"],
        ["INS_ACC_ID", "INS_ICM42688", "SPI"],
        ["BARO1_DEVID", "BARO_MS5611", "SPI"],
        ["ARSPD_DEVID", "UNKNOWN", "I2C"],
    ]);
});
