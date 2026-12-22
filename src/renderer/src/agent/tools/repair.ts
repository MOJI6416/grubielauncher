import { getDefaultStore } from "jotai";
import { ILocalProject, IVersion, ProjectType } from "@/types/ModManager";
import { accountAtom, settingsAtom } from "@renderer/stores/atoms";
import type { Version } from "@renderer/classes/Version";
import i18n from "@renderer/i18n";
import { AgentTool, ToolPreview } from "../types";
import { projectKey } from "../modsDelta";
import { forgetAllModFiles } from "@renderer/features/mods/modFiles";
import { entryKey, localTitle } from "@renderer/features/mods/entries";
import {
  checkModUpdates,
  findDisabledKeys,
} from "@renderer/features/mods/checkModUpdates";
import { createOrnitheVersionGuard } from "@renderer/features/mods/ornitheVersions";
import {
  applyUpdates,
  isCheckableProject,
} from "@renderer/features/mods/updates";
import { resolveUpdateChannel } from "@/shared/updateChannel";
import { splitOrnitheGeneration } from "@/shared/profileLoaders";
import { findInstance } from "./instances";
import {
  busyError,
  createPlanCache,
  modsFingerprint,
  previewList,
  refreshVersions,
  saveInstance,
  settings,
  syncMods,
} from "./shared";

const api = window.api;

const UNTOGGLEABLE = [ProjectType.WORLD, ProjectType.DATAPACK];
const MAX_PREVIEW_UPDATES = 8;

function findProject(
  mods: ILocalProject[],
  title: string,
): ILocalProject | undefined {
  const needle = String(title ?? "")
    .trim()
    .toLowerCase();
  return mods.find((mod) => localTitle(mod).toLowerCase() === needle);
}

type UpdateEntry = {
  title: string;
  from: string | null;
  to: string;
  fromLabel: string | null;
  toLabel: string;
};

type UpdatePlan = {
  candidates: number;
  next: ILocalProject[];
  updated: UpdateEntry[];
  pinned: string[];
  unchecked: string[];
};

const updatePlans = createPlanCache<UpdatePlan>();

function updateKey(version: Version, titles: unknown): string {
  return [
    version.versionPath,
    JSON.stringify(Array.isArray(titles) ? titles : null),
    modsFingerprint(version.version.loader.mods),
  ].join("\n");
}

function versionLabel(latest: IVersion): string {
  return (
    latest.versionNumber ||
    latest.name ||
    latest.files[0]?.filename ||
    latest.id
  );
}

async function planUpdates(
  version: Version,
  titles: unknown,
): Promise<UpdatePlan> {
  const conf = version.version;
  const wanted = Array.isArray(titles)
    ? new Set(titles.map((title) => String(title).toLowerCase()))
    : null;
  const mods = [...conf.loader.mods];
  const candidates = mods.filter(
    (mod) =>
      isCheckableProject(mod) &&
      (!wanted || wanted.has(localTitle(mod).toLowerCase())),
  );

  const guard =
    conf.loader.name === "ornithe"
      ? createOrnitheVersionGuard({
          minecraftVersion: conf.version.id,
          instanceGeneration: splitOrnitheGeneration(
            conf.loader.version?.id ?? "",
          ).generation,
          probe: api.modManager.ornitheGeneration,
        })
      : undefined;
  const states = await checkModUpdates({
    mods: candidates,
    gameVersion: conf.version.id,
    loader: conf.loader.name,
    channel: resolveUpdateChannel({
      instance: conf.updateChannel,
      global: settings().modUpdateChannel,
      gameVersionType: conf.version.type,
    }),
    keepsUpdate: guard?.keepsGeneration,
  });

  const updates = new Map<string, IVersion>();
  const updated: UpdateEntry[] = [];
  const pinned: string[] = [];
  const unchecked: string[] = [];

  for (const mod of candidates) {
    const key = entryKey(mod.provider, mod.id);
    const state = states.get(key);

    if (!state || state.status === "unknown") {
      unchecked.push(localTitle(mod));
      continue;
    }
    if (state.status !== "update" || !state.latest) continue;
    if (mod.pinned) {
      pinned.push(localTitle(mod));
      continue;
    }

    updates.set(key, state.latest);
    updated.push({
      title: mod.title,
      from: mod.version?.id ?? null,
      to: state.latest.id,
      fromLabel: mod.version?.files?.[0]?.filename ?? null,
      toLabel: versionLabel(state.latest),
    });
  }

  forgetAllModFiles(version.versionPath);
  const disabledKeys = await findDisabledKeys(
    version.versionPath,
    candidates.filter((mod) => updates.has(entryKey(mod.provider, mod.id))),
  );

  return {
    candidates: candidates.length,
    next: applyUpdates(mods, updates, disabledKeys).mods,
    updated,
    pinned,
    unchecked,
  };
}

export const toggleMods: AgentTool = {
  name: "toggle_mods",
  risk: "write",
  description:
    "Enable or disable installed mods without removing them, by renaming their file to .disabled. This is the safe way to test whether a mod causes a crash: disable it, launch, and enable it again if it was innocent. Worlds and datapacks cannot be toggled.",
  parameters: {
    type: "object",
    properties: {
      instance: { type: "string", description: "Exact instance name" },
      titles: {
        type: "array",
        items: { type: "string" },
        description: "Titles exactly as get_instance returned them",
      },
      enabled: {
        type: "boolean",
        description: "true to enable, false to disable",
      },
    },
    required: ["instance", "titles", "enabled"],
  },
  summarize: (input) => ({
    key: input?.enabled ? "agent.tools.enableMods" : "agent.tools.disableMods",
    params: {
      count: Array.isArray(input?.titles) ? input.titles.length : 0,
      name: input?.instance,
    },
  }),
  preview: async (input): Promise<ToolPreview | null> => {
    const version = findInstance(input?.instance);
    if (!version) return null;

    const titles: unknown[] = Array.isArray(input?.titles) ? input.titles : [];
    const found = titles
      .map((title) => findProject(version.version.loader.mods, String(title)))
      .filter((mod): mod is ILocalProject => Boolean(mod));
    const toggleable = found.filter(
      (mod) => !UNTOGGLEABLE.includes(mod.projectType),
    );
    const missing = titles.filter(
      (title) => !findProject(version.version.loader.mods, String(title)),
    );
    const enabled = input?.enabled === true;

    return {
      rows: [
        { key: "instance", value: version.version.name },
        ...(toggleable.length
          ? [
              {
                key: enabled ? "enable" : "disable",
                value: previewList(toggleable.map((mod) => mod.title)),
              },
            ]
          : []),
        ...(missing.length
          ? [{ key: "notInstalled", value: previewList(missing.map(String)) }]
          : []),
      ],
    };
  },
  run: async (input) => {
    const version = findInstance(input?.instance);
    if (!version) {
      return { ok: false, error: `No instance named "${input?.instance}"` };
    }

    const busy = busyError(version.versionPath);
    if (busy) return { ok: false, error: busy };

    const enabled = input?.enabled === true;
    const titles = Array.isArray(input?.titles) ? input.titles : [];
    const changed: string[] = [];
    const skipped: { title: string; reason: string }[] = [];

    for (const rawTitle of titles) {
      const mod = findProject(version.version.loader.mods, rawTitle);
      if (!mod) {
        skipped.push({ title: String(rawTitle), reason: "not installed" });
        continue;
      }

      if (UNTOGGLEABLE.includes(mod.projectType)) {
        skipped.push({
          title: mod.title,
          reason: `${mod.projectType} cannot be toggled`,
        });
        continue;
      }

      const filename = mod.version?.files?.[0]?.filename;
      if (!filename) {
        skipped.push({ title: mod.title, reason: "no file on disk" });
        continue;
      }

      const folder = await api.modManager.ptToFolder(mod.projectType);
      const folderPath = await api.path.join(version.versionPath, folder);
      const enabledPath = await api.path.join(folderPath, filename);
      const disabledPath = await api.path.join(
        folderPath,
        `${filename}.disabled`,
      );

      const from = enabled ? disabledPath : enabledPath;
      const to = enabled ? enabledPath : disabledPath;

      if (!(await api.fs.pathExists(from))) {
        skipped.push({
          title: mod.title,
          reason: enabled ? "already enabled" : "already disabled",
        });
        continue;
      }

      if (!(await api.fs.rename(from, to))) {
        skipped.push({
          title: mod.title,
          reason:
            "the launcher could not rename the file on disk, so it stayed as it was",
        });
        continue;
      }

      changed.push(mod.title);
    }

    if (changed.length > 0) forgetAllModFiles(version.versionPath);

    if (changed.length === 0) {
      return {
        ok: false,
        error: `Nothing changed. ${skipped
          .map((entry) => `${entry.title}: ${entry.reason}`)
          .join("; ")}`,
      };
    }

    return {
      ok: true,
      data: { enabled, changed, skipped },
      undo: {
        op: "toggle",
        instance: version.version.name,
        titles: changed,
        enabled: !enabled,
      },
    };
  },
};

export const updateMods: AgentTool = {
  name: "update_mods",
  risk: "write",
  description:
    "Update installed projects of an instance to their newest build compatible with its Minecraft version and loader, on the update channel the user chose. Pass titles to update only those, or omit them to update everything that has a newer build. Locally added files and mods the user pinned are left alone: tell the user which pinned mods were skipped, and which could not be checked.",
  parameters: {
    type: "object",
    properties: {
      instance: { type: "string", description: "Exact instance name" },
      titles: {
        type: "array",
        items: { type: "string" },
        description: "Optional subset; omit to update everything",
      },
    },
    required: ["instance"],
  },
  summarize: (input) => ({
    key: "agent.tools.updateMods",
    params: { name: input?.instance },
  }),
  preview: async (input): Promise<ToolPreview | null> => {
    const version = findInstance(input?.instance);
    if (!version) return null;

    const plan = await planUpdates(version, input?.titles);
    updatePlans.remember(updateKey(version, input?.titles), plan);

    if (plan.updated.length === 0) {
      return {
        rows: [
          { key: "instance", value: version.version.name },
          {
            key: "updates",
            value: i18n.t(
              plan.candidates === 0
                ? "agent.preview.nothingToCheck"
                : plan.unchecked.length > 0
                  ? "agent.preview.updatesUnchecked"
                  : "agent.preview.allCurrent",
              { count: plan.unchecked.length },
            ),
          },
        ],
      };
    }

    const shown = plan.updated.slice(0, MAX_PREVIEW_UPDATES);
    const more = plan.updated.length - shown.length;

    return {
      rows: [
        { key: "instance", value: version.version.name },
        ...shown.map((entry, index) => ({
          key: `update-${index}`,
          label: entry.title,
          ...(entry.fromLabel ? { from: entry.fromLabel } : {}),
          value: entry.toLabel,
        })),
        ...(more > 0
          ? [
              {
                key: "updatesMore",
                label: "",
                value: i18n.t("agent.moreItems", { count: more }),
              },
            ]
          : []),
      ],
    };
  },
  run: async (input) => {
    const version = findInstance(input?.instance);
    if (!version) {
      return { ok: false, error: `No instance named "${input?.instance}"` };
    }

    const busy = busyError(version.versionPath);
    if (busy) return { ok: false, error: busy };

    const conf = version.version;
    const before = [...conf.loader.mods];
    const plan =
      updatePlans.take(updateKey(version, input?.titles)) ??
      (await planUpdates(version, input?.titles));

    if (plan.candidates === 0) {
      return { ok: false, error: "Nothing to update in this instance" };
    }

    const next = plan.next;
    const updated = plan.updated.map(({ title, from, to }) => ({
      title,
      from,
      to,
    }));

    const skipped = {
      ...(plan.pinned.length ? { pinnedByUser: plan.pinned } : {}),
      ...(plan.unchecked.length ? { notChecked: plan.unchecked } : {}),
    };

    if (updated.length === 0) {
      if (plan.unchecked.length === plan.candidates) {
        return {
          ok: false,
          error: "The update service did not answer, nothing was checked",
        };
      }
      return {
        ok: true,
        data: {
          updated: [],
          ...skipped,
          ...(Object.keys(skipped).length === 0
            ? { note: "Everything is current" }
            : {}),
        },
      };
    }

    conf.loader.mods = next;

    const syncError = await syncMods(version, before);
    if (syncError) {
      conf.loader.mods = before;
      return { ok: false, error: syncError };
    }

    const saveError = await saveInstance(version);
    if (saveError) {
      conf.loader.mods = before;
      return { ok: false, error: saveError };
    }

    refreshVersions();

    const nextVersions = new Map(
      next.map((mod) => [projectKey(mod), mod.version?.id]),
    );
    const replaced = before.filter(
      (mod) =>
        nextVersions.has(projectKey(mod)) &&
        nextVersions.get(projectKey(mod)) !== mod.version?.id,
    );

    return {
      ok: true,
      data: { updated, ...skipped },
      undo: {
        op: "mods",
        instance: conf.name,
        put: replaced,
        drop: [],
      },
    };
  },
};

export const checkIntegrity: AgentTool = {
  name: "check_integrity",
  risk: "write",
  description:
    "Verify an instance and re-download anything missing or corrupted: game files, libraries, assets and mods. Use it when the game fails to start with no clear cause, or after a download was interrupted. It does not remove anything the user added.",
  parameters: {
    type: "object",
    properties: {
      instance: { type: "string", description: "Exact instance name" },
    },
    required: ["instance"],
  },
  summarize: (input) => ({
    key: "agent.tools.checkIntegrity",
    params: { name: input?.instance },
  }),
  run: async (input) => {
    const version = findInstance(input?.instance);
    if (!version) {
      return { ok: false, error: `No instance named "${input?.instance}"` };
    }

    const account = getDefaultStore().get(accountAtom);
    if (!account) return { ok: false, error: "No account is selected" };

    const busy = busyError();
    if (busy) return { ok: false, error: busy };

    const result = await api.version.install(
      account,
      getDefaultStore().get(settingsAtom),
      version.version,
      [],
      { operation: "integrity" },
    );

    if (!result) return { ok: false, error: "The launcher did not answer" };
    if (result.cancelled)
      return { ok: false, error: "The check was cancelled" };
    if (!result.success) {
      return { ok: false, error: result.error || "The integrity check failed" };
    }

    refreshVersions();

    return {
      ok: true,
      data: {
        instance: version.version.name,
        failedDownloads: result.failures?.length ?? 0,
      },
    };
  },
};
