import type { LaunchStalledPayload } from "@/types/Journal";

export interface LaunchStallToast {
  descriptionKey: string;
  report: boolean;
}

export function launchStallToastId(
  versionName: string,
  instance: number,
): string {
  return `launch-stall-${versionName}-${instance}`;
}

export function launchStallToast(
  payload: Pick<LaunchStalledPayload, "hint" | "outLines">,
): LaunchStallToast {
  switch (payload.hint) {
    case "memory":
      return { descriptionKey: "launchStall.memory", report: false };
    case "dependencies":
      return { descriptionKey: "launchStall.dependencies", report: true };
    case "auth":
      return { descriptionKey: "launchStall.auth", report: true };
    default:
      return {
        descriptionKey:
          payload.outLines > 0 ? "launchStall.quiet" : "launchStall.silent",
        report: true,
      };
  }
}
