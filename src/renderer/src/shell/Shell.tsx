import { ReactNode, useCallback, useEffect, useState } from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import { cn } from "@/lib/utils";
import { toast } from "@renderer/utilities/toast";
import i18n from "@renderer/i18n";
import { agentBlockReason } from "@renderer/navigation/access";
import { accountAtom, settingsAtom } from "@renderer/stores/atoms";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { CommandPalette } from "./CommandPalette";
import type { RunGameParams } from "@renderer/features/launch/types";
import { openAgent } from "@renderer/features/agent/openAgent";
import { AmbientTint } from "@renderer/features/instances/AmbientTint";
import { SeasonalBackdrop } from "@renderer/features/seasonal/SeasonalDecor";
import { goBack, goForward } from "@renderer/navigation/navigate";
import { isAgentShortcut, isSidebarShortcut } from "./shortcuts";
import { toggleSidebar } from "./sidebarCollapse";
import { LayoutEditBar } from "@renderer/features/layout/LayoutEditBar";
import { describeEditTarget } from "@renderer/features/editMenu/editTarget";
import { hasOpenWindow } from "@renderer/utilities/openLayer";
import { useLatestRef } from "@renderer/utilities/useLatestRef";

export function Shell({
  runGame,
  children,
  aside,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const settings = useAtomValue(settingsAtom);
  const [paletteQuery, setPaletteQuery] = useState("");
  const isPaletteOpenRef = useLatestRef(isPaletteOpen);

  useEffect(() => {
    const isCovered = () => hasOpenWindow() && !isPaletteOpenRef.current;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isCovered()) return;

      const withModifier = event.ctrlKey || event.metaKey;

      if (withModifier && !event.shiftKey && event.code === "KeyK") {
        event.preventDefault();
        setPaletteQuery("");
        setPaletteOpen((value) => !value);
        return;
      }

      if (withModifier && event.shiftKey && event.code === "KeyP") {
        event.preventDefault();
        setPaletteQuery(">");
        setPaletteOpen(true);
        return;
      }

      if (isSidebarShortcut(event)) {
        event.preventDefault();
        toggleSidebar();
        return;
      }

      if (isAgentShortcut(event)) {
        event.preventDefault();
        setPaletteOpen(false);

        const blocked = agentBlockReason(
          getDefaultStore().get(accountAtom)?.type,
        );
        if (blocked) {
          toast.info(i18n.t("agent.blocked.toastTitle"), {
            description: i18n.t(
              blocked === "noAccount"
                ? "agent.blocked.noAccountHint"
                : "agent.blocked.offlineAccountHint",
            ),
          });
          return;
        }

        openAgent();
        return;
      }

      if (!event.altKey || hasOpenWindow()) return;
      if (describeEditTarget(event.target, "").isEditable) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goBack();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goForward();
      }
    };

    const onMouseUp = (event: MouseEvent) => {
      if (hasOpenWindow()) return;
      if (event.button === 3) goBack();
      if (event.button === 4) goForward();
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mouseup", onMouseUp);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const openPalette = useCallback(() => {
    setPaletteQuery("");
    setPaletteOpen(true);
  }, []);

  return (
    <div
      className={cn(
        "flex h-screen w-full flex-col overflow-hidden",
        settings.backgroundGrain && "app-grain",
      )}
    >
      <TopBar onOpenPalette={openPalette} />

      <div className="flex min-h-0 flex-1">
        <Sidebar runGame={runGame} />

        <main className="relative isolate min-h-0 min-w-0 flex-1 overflow-hidden px-4 py-3">
          {settings.ambientTint && <AmbientTint />}
          <SeasonalBackdrop />
          {children}
          <LayoutEditBar />
        </main>
        {aside}
      </div>

      <CommandPalette
        open={isPaletteOpen}
        onOpenChange={setPaletteOpen}
        initialQuery={paletteQuery}
        runGame={runGame}
      />
    </div>
  );
}
