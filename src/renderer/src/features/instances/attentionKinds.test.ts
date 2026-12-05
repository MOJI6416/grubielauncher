import { describe, expect, it } from "vitest";
import { attentionKinds } from "./attentionKinds";

const calm = {
  hasManifest: true,
  versionDiffence: "sync" as const,
  isDownloaded: false,
  hasModpackUpdate: false,
  hasLoaderUpdate: false,
  modUpdates: 0,
};

describe("attentionKinds", () => {
  it("is empty when nothing needs the player", () => {
    expect(attentionKinds(calm)).toEqual([]);
  });

  it("puts a broken install first", () => {
    expect(
      attentionKinds({ ...calm, hasManifest: false, modUpdates: 3 }),
    ).toEqual(["broken", "mods"]);
  });

  it("offers sync for a downloaded instance behind its author", () => {
    expect(
      attentionKinds({ ...calm, versionDiffence: "old", isDownloaded: true }),
    ).toEqual(["sync"]);
  });

  it("warns the author when the published copy is newer", () => {
    expect(attentionKinds({ ...calm, versionDiffence: "old" })).toEqual([
      "publishedAhead",
    ]);
  });

  it("lists modpack, loader and mod updates in that order", () => {
    expect(
      attentionKinds({
        ...calm,
        hasModpackUpdate: true,
        hasLoaderUpdate: true,
        modUpdates: 2,
      }),
    ).toEqual(["modpack", "loader", "mods"]);
  });
});
