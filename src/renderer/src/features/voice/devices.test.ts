import { describe, expect, it } from "vitest";
import {
  cleanDeviceLabel,
  deviceChangeAction,
  deviceOptions,
  outputSinkId,
  resolveDeviceSelection,
} from "./devices";

function device(deviceId: string, label = ""): MediaDeviceInfo {
  return {
    deviceId,
    label,
    kind: "audioinput",
    groupId: "g",
    toJSON: () => ({}),
  } as MediaDeviceInfo;
}

describe("cleanDeviceLabel", () => {
  it("strips the usb vendor id suffix", () => {
    expect(cleanDeviceLabel("Microphone (Realtek) (0d8c:0014)")).toBe(
      "Microphone (Realtek)",
    );
    expect(cleanDeviceLabel("  Headset   Mic ")).toBe("Headset Mic");
  });
});

describe("deviceOptions", () => {
  it("drops empty ids, dedupes and names unlabelled devices", () => {
    const options = deviceOptions(
      [
        device(""),
        device("default", "Default - Headset"),
        device("abc", ""),
        device("abc", "duplicate"),
      ],
      "Микрофон",
    );

    expect(options).toEqual([
      { deviceId: "default", label: "Default - Headset", isSystem: true },
      { deviceId: "abc", label: "Микрофон 3", isSystem: false },
    ]);
  });
});

describe("resolveDeviceSelection", () => {
  const options = deviceOptions([device("a", "A"), device("b", "B")], "Mic");

  it("keeps a saved device that still exists", () => {
    expect(resolveDeviceSelection("b", options)).toEqual({
      deviceId: "b",
      isMissing: false,
    });
  });

  it("falls back to the first device and reports the loss", () => {
    expect(resolveDeviceSelection("gone", options)).toEqual({
      deviceId: "a",
      isMissing: true,
    });
  });

  it("does not report a loss when nothing was saved", () => {
    expect(resolveDeviceSelection("", options)).toEqual({
      deviceId: "a",
      isMissing: false,
    });
  });

  it("survives an empty device list", () => {
    expect(resolveDeviceSelection("gone", [])).toEqual({
      deviceId: "",
      isMissing: false,
    });
  });
});

describe("outputSinkId", () => {
  it("lets the system pick the speakers unless one is chosen", () => {
    expect(outputSinkId("")).toBe("");
    expect(outputSinkId("default")).toBe("");
    expect(outputSinkId("headset")).toBe("headset");
  });
});

describe("deviceChangeAction", () => {
  const change = (
    savedId: string,
    availableIds: string[],
    isFallback = false,
  ) => deviceChangeAction({ savedId, availableIds, isFallback });

  it("falls back once when the chosen device is unplugged", () => {
    expect(change("headset", ["default", "speakers"])).toBe("fallback");
    expect(change("headset", ["default", "speakers"], true)).toBe("none");
    expect(change("headset", [])).toBe("fallback");
  });

  it("returns to the chosen device when it is plugged back in", () => {
    expect(change("headset", ["default", "headset"], true)).toBe("restore");
    expect(change("headset", ["default", "headset"])).toBe("none");
  });

  it("does nothing while the system device is chosen", () => {
    expect(change("", ["default", "speakers"])).toBe("none");
    expect(change("default", ["speakers"], true)).toBe("none");
  });
});
