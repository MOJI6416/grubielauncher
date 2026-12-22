import { beforeEach, describe, expect, it, vi } from "vitest";
import { atom, createStore, getDefaultStore } from "jotai";
import type { Version } from "@renderer/classes/Version";
import { selectedVersionAtom, versionsAtom } from "@renderer/stores/atoms";
import { selectedCoverAtom } from "./atoms";
import {
  announceSavedInstance,
  instanceDataRevisionAtom,
} from "./instanceRevision";

const store = getDefaultStore();

function instance(name: string, image = ""): Version {
  return {
    versionPath: `C:\\versions\\${name}`,
    version: { name, image },
  } as unknown as Version;
}

describe("announceSavedInstance", () => {
  beforeEach(() => {
    store.set(versionsAtom, []);
    store.set(selectedVersionAtom, undefined);
  });

  it("shows a cover saved into the same instance object to every list", () => {
    const pack = instance("Pack");
    const other = instance("Other");
    const coversAtom = atom((get) =>
      get(versionsAtom).map((item) => item.version.image),
    );
    const onList = vi.fn();
    store.set(versionsAtom, [pack, other]);
    const stop = store.sub(coversAtom, onList);
    expect(store.get(coversAtom)).toEqual(["", ""]);

    pack.version.image = "file:///logo.png?t=1";
    announceSavedInstance();

    expect(onList).toHaveBeenCalledTimes(1);
    expect(store.get(coversAtom)).toEqual(["file:///logo.png?t=1", ""]);
    expect(store.get(versionsAtom)[0]).toBe(pack);
    stop();
  });

  it("moves the revision that reloads files of the instance", () => {
    const before = store.get(instanceDataRevisionAtom);
    announceSavedInstance();
    expect(store.get(instanceDataRevisionAtom)).toBe(before + 1);
  });

  it("follows the cover of the selected instance through a change and a removal", () => {
    const pack = instance("Pack", "file:///logo.png?t=1");
    store.set(versionsAtom, [pack]);
    store.set(selectedVersionAtom, pack);
    const seen: string[] = [];
    const stop = store.sub(selectedCoverAtom, () =>
      seen.push(store.get(selectedCoverAtom)),
    );
    expect(store.get(selectedCoverAtom)).toBe("file:///logo.png?t=1");

    pack.version.image = "file:///logo.png?t=2";
    announceSavedInstance();
    pack.version.image = "";
    announceSavedInstance();
    announceSavedInstance();

    expect(seen).toEqual(["file:///logo.png?t=2", ""]);
    stop();
  });

  it("has no cover when nothing is selected", () => {
    expect(createStore().get(selectedCoverAtom)).toBe("");
  });
});
