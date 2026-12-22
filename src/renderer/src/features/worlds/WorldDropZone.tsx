import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Import } from "@/components/icons";
import { isFileDrag } from "@renderer/features/mods/contentDrag";
import { toast } from "@renderer/utilities/toast";

const api = window.api;

export function WorldDropZone({
  blockedReason,
  onArchives,
  children,
}: {
  blockedReason?: string;
  onArchives: (paths: string[]) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [isActive, setIsActive] = useState(false);

  const drop = (files: File[]) => {
    if (blockedReason) {
      toast.warning(blockedReason);
      return;
    }

    const archives = files.filter((file) =>
      file.name.toLowerCase().endsWith(".zip"),
    );
    if (!archives.length) {
      toast.warning(t("worlds.dropUnsupported"));
      return;
    }

    const paths = archives
      .map((file) => api.other.getPathForFile(file))
      .filter(Boolean);
    if (paths.length) onArchives(paths);
    else {
      toast.warning(t("addVersion.dropNoPath"), {
        description: t("addVersion.dropNoPathHint"),
      });
    }
  };

  return (
    <div
      data-file-drop-zone=""
      className="relative h-full min-h-0 min-w-0"
      onDragEnter={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setIsActive(true);
      }}
      onDragOver={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = blockedReason ? "none" : "copy";
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node)) return;
        setIsActive(false);
      }}
      onDrop={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setIsActive(false);
        drop([...event.dataTransfer.files]);
      }}
    >
      {isActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-xl bg-primary-veil text-sm font-medium text-foreground ring-2 ring-primary">
          <Import className="size-4" />
          {blockedReason ?? t("worlds.dropHint")}
        </div>
      )}
      {children}
    </div>
  );
}
