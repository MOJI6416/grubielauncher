import { getDefaultStore } from "jotai";
import { describe, expect, it } from "vitest";
import { modpackActivityAtom, runModpackActivity } from "./modpackActivity";

const activity = () => getDefaultStore().get(modpackActivityAtom).pack;

describe("runModpackActivity", () => {
  it("does not start the same update twice", async () => {
    let finish = () => {};
    const first = runModpackActivity(
      "pack",
      "applying",
      () => new Promise<string>((resolve) => (finish = () => resolve("done"))),
    );
    expect(activity()).toBe("applying");

    const second = await runModpackActivity(
      "pack",
      "applying",
      async () => "twice",
    );
    expect(second).toBeNull();

    finish();
    expect(await first).toBe("done");
    expect(activity()).toBeUndefined();
  });

  it("frees the instance after a failure", async () => {
    await expect(
      runModpackActivity("pack", "rollingBack", async () => {
        throw new Error("failed");
      }),
    ).rejects.toThrow("failed");
    expect(activity()).toBeUndefined();
  });
});
