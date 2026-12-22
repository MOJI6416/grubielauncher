import { useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  WifiOff,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CollapseInline } from "@/components/ui/collapse";
import { Hint } from "@renderer/components/Hint";
import {
  canGoBackAtom,
  canGoForwardAtom,
  currentRouteAtom,
} from "@renderer/navigation/store";
import { goBack, goForward } from "@renderer/navigation/navigate";
import { internetAtom, networkAtom } from "@renderer/stores/atoms";
import { getConnectivityProblems } from "@renderer/utilities/connectivity";
import { TaskCenter } from "@renderer/features/install/TaskCenter";
import { UpdatePill } from "@renderer/features/appUpdate/UpdatePill";
import { StreamerPill } from "@renderer/features/streamer/StreamerPill";
import { SeasonalPill } from "@renderer/features/seasonal/SeasonalPill";
import { openConnectivityCheck } from "@renderer/features/install/installUi";
import { openAgent } from "@renderer/features/agent/openAgent";
import { agentBlockReason, blockReasonKey } from "@renderer/navigation/access";
import { accountAtom } from "@renderer/stores/atoms";
import { AGENT_SHORTCUT_LABEL } from "./shortcuts";
import { ALT_KEY, MOD_KEY } from "@renderer/utilities/platform";
import { TITLEBAR_HEIGHT } from "@/shared/titlebar";
import { BrandMark } from "./BrandMark";
import { useZoneStyle } from "@renderer/features/theme/zoneStyle";

const api = window.api;

export function TopBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const route = useAtomValue(currentRouteAtom);
  const canBack = useAtomValue(canGoBackAtom);
  const canForward = useAtomValue(canGoForwardAtom);
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const account = useAtomValue(accountAtom);
  const { t } = useTranslation();
  const zoneStyle = useZoneStyle("topbar");

  const hasWindowControls =
    api.platform === "win32" || api.platform === "darwin";
  const problem = getConnectivityProblems({
    isInternetOnline,
    isBackendOnline,
  })[0];

  const [shift, setShift] = useState({ problem, count: 0 });
  if (shift.problem !== problem) {
    setShift({ problem, count: shift.count + 1 });
  }

  const status = problem
    ? t(`app.serviceStatus.${problem}`)
    : t("app.serviceStatus.ok");

  const agentBlocked = agentBlockReason(account?.type);
  const isAgentOpen = route.name === "agent";

  return (
    <header
      className={`grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,24rem)_minmax(0,1fr)] items-center gap-3 border-b border-border bg-background text-foreground select-none ${
        hasWindowControls ? "app-drag" : ""
      }`}
      style={{ ...zoneStyle, height: TITLEBAR_HEIGHT }}
    >
      <div
        className="flex min-w-0 items-center gap-3"
        style={{
          paddingLeft:
            "max(0.875rem, calc(env(titlebar-area-x, 0px) + 0.25rem))",
        }}
      >
        <span className="relative flex size-4 shrink-0 items-center justify-center">
          <BrandMark className="size-4 text-foreground" />
          {shift.count > 0 && (
            <span
              key={shift.count}
              aria-hidden
              data-once
              className={`link-pulse -right-1 -bottom-1 size-1.5 [--ripple-to:4] ${
                problem === "internet"
                  ? "text-destructive"
                  : problem
                    ? "text-warning"
                    : "text-success"
              }`}
            />
          )}
          <Hint content={status} side="bottom">
            <span
              aria-label={status}
              role="status"
              className={`app-no-drag absolute -right-1 -bottom-1 size-1.5 rounded-full ring-2 ring-background ${
                problem === "internet"
                  ? "bg-destructive"
                  : problem
                    ? "bg-warning"
                    : "bg-success"
              }`}
            />
          </Hint>
        </span>

        <div className="app-no-drag flex shrink-0 items-center">
          <Hint
            content={canBack ? `${t("shell.back")} · ${ALT_KEY} ←` : undefined}
            side="bottom"
          >
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={!canBack}
              onClick={() => goBack()}
              aria-label={t("shell.back")}
            >
              <ChevronLeft />
            </Button>
          </Hint>
          <Hint
            content={
              canForward ? `${t("shell.forward")} · ${ALT_KEY} →` : undefined
            }
            side="bottom"
          >
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={!canForward}
              onClick={() => goForward()}
              aria-label={t("shell.forward")}
            >
              <ChevronRight />
            </Button>
          </Hint>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenPalette}
        className="app-no-drag flex h-7 w-full min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-3 text-body whitespace-nowrap text-faint transition-colors hover:bg-surface-3 hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Search className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">
          {t("shell.searchHint")}
        </span>
        <kbd className="shrink-0 text-xs">{MOD_KEY} K</kbd>
      </button>

      <div
        className="app-no-drag flex min-w-0 items-center justify-end gap-1.5 justify-self-end pr-2"
        style={
          hasWindowControls
            ? {
                paddingRight:
                  "calc(0.5rem + 100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw))",
              }
            : undefined
        }
      >
        <CollapseInline show={Boolean(problem)}>
          {problem ? (
            <Hint content={status} variant="text" side="bottom">
              <button
                type="button"
                onClick={() => openConnectivityCheck()}
                className={`flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs whitespace-nowrap ${
                  problem === "internet"
                    ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                    : "bg-warning/15 text-warning hover:bg-warning/25"
                }`}
              >
                <WifiOff className="size-3.5" />
                {t(`shell.offline.${problem}`)}
              </button>
            </Hint>
          ) : null}
        </CollapseInline>

        <SeasonalPill />

        <StreamerPill />

        <UpdatePill />

        <TaskCenter />

        <Hint
          content={
            agentBlocked
              ? t(blockReasonKey(agentBlocked))
              : `${t("agent.title")} · ${AGENT_SHORTCUT_LABEL}`
          }
          side="bottom"
        >
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("agent.title")}
            aria-current={isAgentOpen ? "page" : undefined}
            aria-disabled={!!agentBlocked}
            onClick={() => {
              if (agentBlocked) return;
              openAgent();
            }}
            className="aria-[current=page]:bg-row-selected aria-[current=page]:text-foreground aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          >
            <Sparkles />
          </Button>
        </Hint>
      </div>
    </header>
  );
}
