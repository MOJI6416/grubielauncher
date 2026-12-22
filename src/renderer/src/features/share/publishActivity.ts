import { atom, getDefaultStore } from "jotai";
import type { PublishErrorCode, PublishStage } from "./publishPlan";

export interface SharePublishProgress {
  stage: PublishStage;
  percent: number;
  loaded?: number;
  total?: number;
  errorCode?: PublishErrorCode;
  errorDetail?: string;
  statusCode?: number;
  failedStage?: PublishStage;
}

export interface PublishActivity {
  running: boolean;
  progress: SharePublishProgress | null;
}

export const publishActivityAtom = atom<
  Partial<Record<string, PublishActivity>>
>({});

function patch(versionPath: string, next: PublishActivity | null): void {
  getDefaultStore().set(publishActivityAtom, (current) => {
    const rest = { ...current };
    delete rest[versionPath];
    return next ? { ...rest, [versionPath]: next } : rest;
  });
}

function read(versionPath: string): PublishActivity | undefined {
  return getDefaultStore().get(publishActivityAtom)[versionPath];
}

export function startPublishActivity(versionPath: string): boolean {
  if (read(versionPath)?.running) return false;
  patch(versionPath, { running: true, progress: null });
  return true;
}

export function setPublishActivityProgress(
  versionPath: string,
  update: (current: SharePublishProgress | null) => SharePublishProgress | null,
): void {
  const current = read(versionPath);
  if (!current?.running) return;
  patch(versionPath, { ...current, progress: update(current.progress) });
}

export function finishPublishActivity(versionPath: string): void {
  const progress = read(versionPath)?.progress ?? null;
  patch(
    versionPath,
    progress?.stage === "error" ? { running: false, progress } : null,
  );
}

export function dismissPublishActivity(versionPath: string): void {
  if (read(versionPath)?.running === false) patch(versionPath, null);
}
