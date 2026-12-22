import { describe, expect, it } from "vitest";
import { resolveInstanceStatuses, withModpackUpdates } from "./instanceStatus";

describe("resolveInstanceStatuses", () => {
  it("says nothing about a plain idle instance", () => {
    expect(resolveInstanceStatuses({ installed: true })).toEqual([]);
  });

  it("puts a running game before everything else", () => {
    expect(
      resolveInstanceStatuses({
        running: true,
        installed: true,
        update: "behind",
      }),
    ).toEqual(["running", "update"]);
  });

  it("reports a folder that was never installed", () => {
    expect(resolveInstanceStatuses({ installed: false })).toEqual(["broken"]);
  });

  it("ignores update states that are not behind", () => {
    expect(
      resolveInstanceStatuses({ installed: true, update: "sync" }),
    ).toEqual([]);
  });
});

describe("withModpackUpdates", () => {
  it("adds modpacks from CurseForge and Modrinth to the shared instances", () => {
    expect(withModpackUpdates({ a: "sync" }, { a: "2.0", b: "1.4" })).toEqual({
      a: "sync",
      b: "behind",
    });
  });
});
