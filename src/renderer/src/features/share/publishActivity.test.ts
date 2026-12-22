import { getDefaultStore } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import {
  dismissPublishActivity,
  finishPublishActivity,
  publishActivityAtom,
  setPublishActivityProgress,
  startPublishActivity,
} from "./publishActivity";

const store = getDefaultStore();
const activity = () => store.get(publishActivityAtom).pack;

describe("publish activity", () => {
  beforeEach(() => store.set(publishActivityAtom, {}));

  it("lets one publication of an instance run at a time", () => {
    expect(startPublishActivity("pack")).toBe(true);
    expect(startPublishActivity("pack")).toBe(false);
    expect(startPublishActivity("other")).toBe(true);
  });

  it("keeps the progress while the window is closed", () => {
    startPublishActivity("pack");
    setPublishActivityProgress("pack", () => ({
      stage: "uploadingMods",
      percent: 10,
    }));
    dismissPublishActivity("pack");
    expect(activity()?.progress?.stage).toBe("uploadingMods");
  });

  it("leaves nothing after a success and keeps a failure until it is seen", () => {
    startPublishActivity("pack");
    setPublishActivityProgress("pack", () => ({
      stage: "completed",
      percent: 100,
    }));
    finishPublishActivity("pack");
    expect(activity()).toBeUndefined();

    startPublishActivity("pack");
    setPublishActivityProgress("pack", () => ({
      stage: "error",
      percent: 100,
    }));
    finishPublishActivity("pack");
    expect(activity()?.running).toBe(false);
    expect(startPublishActivity("pack")).toBe(true);
    setPublishActivityProgress("pack", () => ({
      stage: "error",
      percent: 100,
    }));
    finishPublishActivity("pack");
    dismissPublishActivity("pack");
    expect(activity()).toBeUndefined();
  });
});
