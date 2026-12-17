import type { LaunchStalledPayload } from "@/types/Journal";

export interface LaunchStallToast {
  descriptionKey: string;
  detailsKey?: string;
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
      return {
        descriptionKey: "launchStall.memory",
        detailsKey: "launchStall.memoryDetails",
        report: false,
      };
    case "dependencies":
      return {
        descriptionKey: "launchStall.dependencies",
        detailsKey: "launchStall.dependenciesDetails",
        report: true,
      };
    case "auth":
      return {
        descriptionKey: "launchStall.auth",
        detailsKey: "launchStall.authDetails",
        report: true,
      };
    default:
      return {
        descriptionKey:
          payload.outLines > 0 ? "launchStall.quiet" : "launchStall.silent",
        report: true,
      };
  }
}
