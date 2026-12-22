import { useAtom } from "jotai";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, TriangleAlert } from "@/components/icons";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Hint } from "./Hint";
import {
  accountsAtom,
  pathsAtom,
  versionsAtom,
  versionsLoadedAtom,
} from "@renderer/stores/atoms";
import { openAddAccount } from "@renderer/features/accounts/addAccountRequest";
import {
  readLauncherState,
  writeLauncherState,
} from "@renderer/utilities/launcherState";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import { useDataLocationChooser } from "@renderer/features/dataLocation/useDataLocationChooser";
import { PathRows, PathText } from "@renderer/features/dataLocation/PathRows";
import { DriveChoices } from "@renderer/features/dataLocation/DriveChoices";
import { LOW_SPACE_BYTES } from "@renderer/features/dataLocation/drives";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { Grubie } from "@renderer/features/grubie/Grubie";

type AwayStep = "account" | "version";

interface Step {
  id: string;
  done: boolean;
  optional?: boolean;
  title: string;
  description: ReactNode;
  locked: boolean;
  actionLabel: string;
  busy?: boolean;
  action: () => void;
}

export function Onboarding() {
  const [accounts] = useAtom(accountsAtom);
  const [versions] = useAtom(versionsAtom);
  const [versionsLoaded] = useAtom(versionsLoadedAtom);
  const [paths] = useAtom(pathsAtom);
  const { t } = useTranslation();
  const redact = useRedact();
  const data = useDataLocationChooser();
  const mainRef = useRef<HTMLButtonElement>(null);

  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const [away, setAway] = useState<AwayStep | null>(null);

  const hasAccount = (accounts?.length ?? 0) > 0;
  const hasVersion = versions.length > 0;
  const completed = hasAccount && hasVersion;

  useEffect(() => {
    if (!paths.launcher) return;

    let cancelled = false;
    void readLauncherState(paths.launcher).then((state) => {
      if (!cancelled) setDismissed(!!state?.onboardingDone);
    });

    return () => {
      cancelled = true;
    };
  }, [paths.launcher]);

  useEffect(() => {
    if (away === "account" && hasAccount) setAway(null);
  }, [away, hasAccount]);

  const finish = () => {
    setDismissed(true);

    const launcherPath = paths.launcher;
    if (!launcherPath) return;
    void readLauncherState(launcherPath).then((state) =>
      writeLauncherState(launcherPath, {
        ...(state || {}),
        onboardingDone: true,
      }),
    );
  };

  useEffect(() => {
    if (!versionsLoaded || dismissed !== false || !completed) return;
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completed, dismissed, versionsLoaded]);

  if (dismissed !== false || !versionsLoaded || completed || away) return null;

  const info = data.info;
  const freeBytes = info?.freeBytes ?? null;
  const lowSpace = freeBytes !== null && freeBytes < LOW_SPACE_BYTES;
  const plan = data.plan;

  const steps: Step[] = [
    {
      id: "account",
      done: hasAccount,
      title: t("onboarding.stepAccount"),
      description: t("onboarding.stepAccountDescription"),
      locked: false,
      actionLabel: t("onboarding.go"),
      action: () => {
        setAway("account");
        openAddAccount();
      },
    },
    {
      id: "data",
      done: Boolean(info && !info.isDefault),
      optional: true,
      title: t("onboarding.stepData"),
      description: (
        <span className="grid min-w-0 gap-0.5">
          <PathText
            path={info?.root ? redact.path(info.root) : "…"}
            className="text-xs text-faint"
          />
          <span className={cn(lowSpace && "text-warning")}>
            {freeBytes === null
              ? t("onboarding.stepDataDescription")
              : t(
                  lowSpace ? "onboarding.stepDataLow" : "onboarding.stepDataFree",
                  { free: data.bytes(freeBytes) },
                )}
          </span>
          {info && (
            <DriveChoices
              drives={data.drives}
              root={info.root}
              freeBytes={freeBytes}
              checking={data.checking}
              bytes={data.bytes}
              onChoose={(drive) => void data.choose({ drive })}
              className="mt-1"
            />
          )}
        </span>
      ),
      locked: !info,
      actionLabel: t("onboarding.stepDataChange"),
      busy: data.checking === "pick",
      action: () => void data.choose("pick"),
    },
    {
      id: "version",
      done: hasVersion,
      title: t("onboarding.stepVersion"),
      description: hasAccount
        ? t("onboarding.stepVersionDescription")
        : t("onboarding.stepVersionLocked"),
      locked: !hasAccount,
      actionLabel: t("onboarding.go"),
      action: () => {
        setAway("version");
        openNewInstance();
      },
    },
  ];

  const shownSteps = info?.portable
    ? steps.filter((step) => step.id !== "data")
    : steps;
  const activeIndex = shownSteps.findIndex(
    (step) => !step.done && !step.optional,
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !data.applying) setDismissed(true);
      }}
    >
      <DialogContent
        framed
        aria-describedby={undefined}
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        <Grubie
          greeting={hasAccount ? "cheer" : "land"}
          className="absolute bottom-full left-5 -mb-1"
        />
        <DialogHeader className="pr-12">
          <DialogTitle>
            {plan
              ? plan.kind === "move"
                ? t("settings.dataLocation.moveTitle")
                : t("settings.dataLocation.adoptQuestion")
              : t("onboarding.title")}
          </DialogTitle>
        </DialogHeader>

        {plan && info ? (
          <DialogBody className="grid gap-3">
            <PathRows
              className="border-0"
              rows={[
                {
                  label:
                    plan.kind === "move"
                      ? t("dataLocation.from")
                      : t("dataLocation.current"),
                  path: redact.path(info.root),
                },
                {
                  label:
                    plan.kind === "move"
                      ? t("dataLocation.to")
                      : t("dataLocation.next"),
                  path: redact.path(plan.target),
                },
              ]}
            />
            {plan.kind === "move" && (
              <>
                <p className="text-body text-muted-foreground">
                  {plan.sameVolume
                    ? t("settings.dataLocation.moveSameVolume")
                    : plan.freeBytes === null
                      ? t("settings.dataLocation.moveSizeUnknown", {
                          size: data.bytes(plan.bytes),
                        })
                      : t("settings.dataLocation.moveSize", {
                          size: data.bytes(plan.bytes),
                          free: data.bytes(plan.freeBytes),
                        })}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-destructive">
                  <TriangleAlert className="size-3.5 shrink-0" />
                  {t("onboarding.moveDanger")}
                </p>
              </>
            )}
          </DialogBody>
        ) : (
          <DialogBody>
            <ol className="flex flex-col divide-y divide-border">
              {shownSteps.map((step, index) => {
                const isActive = index === activeIndex;

                return (
                  <li
                    key={step.id}
                    className={cn(
                      "flex items-center gap-3 py-3 first:pt-0 last:pb-0",
                      step.locked && "opacity-55",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center self-start rounded-full text-body tabular-nums",
                        step.done
                          ? "bg-success/12 text-success"
                          : isActive
                            ? "bg-row-selected text-foreground"
                            : "bg-surface-3 text-muted-foreground",
                      )}
                    >
                      {step.done ? <Check className="size-4" /> : index + 1}
                    </span>

                    <div className="grid min-w-0 flex-1 gap-0.5">
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        <Hint content={step.title} variant="text" truncatedOnly>
                          <span className="truncate text-sm font-medium text-foreground">
                            {step.title}
                          </span>
                        </Hint>
                        {step.optional && (
                          <span className="shrink-0 text-xs text-faint">
                            {t("onboarding.optional")}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 text-body text-muted-foreground">
                        {step.description}
                      </span>
                    </div>

                    {(!step.done || step.optional) && (
                      <Button
                        ref={isActive ? mainRef : undefined}
                        size="sm"
                        variant={isActive ? "default" : "outline"}
                        disabled={step.locked || step.busy}
                        onClick={step.action}
                      >
                        {step.busy && <Loader2 className="animate-spin" />}
                        {step.actionLabel}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ol>
          </DialogBody>
        )}

        <DialogFooter
          className={plan ? "items-center" : "items-center sm:justify-between"}
        >
          {plan ? (
            <>
              <Button
                variant="outline"
                disabled={data.applying}
                onClick={data.cancel}
              >
                {t("common.cancel")}
              </Button>
              <Button
                ref={mainRef}
                disabled={data.applying}
                onClick={() => void data.apply()}
              >
                {data.applying && <Loader2 className="animate-spin" />}
                {data.applying
                  ? t("settings.dataLocation.restarting")
                  : plan.kind === "move"
                    ? t("settings.dataLocation.moveConfirm")
                    : t("settings.dataLocation.adoptConfirm")}
              </Button>
            </>
          ) : (
            <>
              <p className="min-w-0 text-body text-faint">
                {t("onboarding.skipHint")}
              </p>
              <Button variant="outline" onClick={finish}>
                {t("onboarding.skip")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
