import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Import, Lock } from "@/components/icons";
import { DropVeil } from "@renderer/components/DropVeil";
import { toast } from "@renderer/utilities/toast";
import { useFileDrop } from "@renderer/utilities/useDropZone";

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

  const drop = (files: File[]) => {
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

  const { isOver, zone } = useFileDrop({
    blocked: Boolean(blockedReason),
    onFiles: drop,
  });

  return (
    <div className="relative h-full min-h-0 min-w-0" {...zone}>
      {isOver && (
        <DropVeil
          icon={blockedReason ? Lock : Import}
          label={blockedReason ?? t("worlds.dropHint")}
          blocked={Boolean(blockedReason)}
        />
      )}
      {children}
    </div>
  );
}
