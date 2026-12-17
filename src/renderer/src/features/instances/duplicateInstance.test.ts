import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultStore } from "jotai";
import type { ILocalAccount } from "@/types/Account";

const saved: Record<string, unknown>[] = [];
const navigations: unknown[] = [];

vi.mock("@renderer/i18n", () => ({
  default: { t: (key: string) => key },
}));

vi.mock("@renderer/utilities/toast", () => ({
  toast: { progress: () => "toast", success: () => undefined },
}));

vi.mock("@renderer/utilities/failures", () => ({
  reportIpcFailure: () => false,
  showFailureToast: () => undefined,
}));

vi.mock("@renderer/features/usage/usage", () => ({
  countFeature: () => undefined,
}));

vi.mock("@renderer/navigation/navigate", () => ({
  navigate: (target: unknown) => navigations.push(target),
}));

vi.mock("@renderer/classes/Version", () => ({
  Version: class {
    version: Record<string, unknown>;
    versionPath: string;
    constructor(conf: Record<string, unknown>) {
      this.version = conf;
      this.versionPath = `C:\\versions\\${String(conf.name)}`;
    }
    init = () => Promise.resolve();
    async save() {
      saved.push({ ...this.version });
    }
  },
}));

const ACCOUNT: ILocalAccount = {
  nickname: "killua",
  type: "microsoft",
  image: "",
  friends: [],
};

async function loadDuplicate() {
  vi.resetModules();
  vi.stubGlobal("window", {
    api: {
      version: {
        duplicate: async (_source: string, target: string) => ({
          name: target,
        }),
      },
    },
  });

  const atoms = await import("@renderer/stores/atoms");
  const module = await import("./duplicateInstance");
  return { atoms, duplicateInstance: module.duplicateInstance };
}

function foreignSource() {
  return {
    versionPath: "C:\\versions\\Fabric 1.21.11",
    version: {
      name: "Fabric 1.21.11",
      owner: "ely_someone",
      ownerId: "foreign-id",
    },
  };
}

beforeEach(() => {
  saved.length = 0;
  navigations.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("duplicateInstance", () => {
  it("makes the current account the owner of the copy right away", async () => {
    const { atoms, duplicateInstance } = await loadDuplicate();
    const store = getDefaultStore();
    store.set(atoms.accountAtom, ACCOUNT);
    store.set(atoms.versionsAtom, []);

    await duplicateInstance(foreignSource() as never);

    const [copy] = store.get(atoms.versionsAtom);
    expect(copy.version.owner).toBe("microsoft_killua");
    expect(saved).toEqual([
      expect.objectContaining({ owner: "microsoft_killua" }),
    ]);
    expect(navigations).toHaveLength(1);
  });

  it("leaves the copy unowned when no account is selected", async () => {
    const { atoms, duplicateInstance } = await loadDuplicate();
    const store = getDefaultStore();
    store.set(atoms.accountAtom, undefined);
    store.set(atoms.versionsAtom, []);

    await duplicateInstance(foreignSource() as never);

    const [copy] = store.get(atoms.versionsAtom);
    expect(copy.version.owner).toBeUndefined();
    expect(saved).toEqual([]);
  });
});
