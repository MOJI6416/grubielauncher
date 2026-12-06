import { toast } from "sonner";
import i18n from "@renderer/i18n";
import type { OptiFineChoice } from "@/shared/optifine";

const api = window.api;

export function optifineErrorKey(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (message.includes("optifineFileMissing")) return "optifine.errors.fileMissing";
  if (message.includes("optifinePatchFailed")) return "optifine.errors.patchFailed";
  if (message.includes("optifineInvalidFile")) return "optifine.errors.invalidFile";
  return null;
}

export async function pickOptiFineFile(
  minecraft: string,
): Promise<OptiFineChoice | null> {
  const paths = await api.other.openFileDialog(
    false,
    [{ name: "OptiFine", extensions: ["jar"] }],
    false,
  );
  const filePath = paths?.[0];
  if (!filePath) return null;

  const result = await api.optifine.import(filePath, minecraft);
  if (result.choice) return result.choice;

  toast.error(
    i18n.t(
      result.error === "wrongVersion"
        ? "optifine.toast.wrongVersion"
        : result.error === "invalid"
          ? "optifine.toast.invalidFile"
          : "optifine.toast.importFailed",
      { version: minecraft },
    ),
  );
  return null;
}
