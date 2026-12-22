export type InstanceStatusKind = "running" | "broken" | "update";

export interface InstanceStatusInput {
  running?: boolean;
  installed?: boolean;
  update?: string;
}

export function withModpackUpdates<T extends string>(
  updates: Record<string, T>,
  modpackUpdates: Record<string, string>,
): Record<string, T | "behind"> {
  const behind = Object.keys(modpackUpdates).map(
    (key) => [key, "behind"] as const,
  );
  return { ...Object.fromEntries(behind), ...updates };
}

export function resolveInstanceStatuses(
  input: InstanceStatusInput,
): InstanceStatusKind[] {
  const statuses: InstanceStatusKind[] = [];

  if (input.running) statuses.push("running");
  if (input.installed === false) statuses.push("broken");
  if (input.update === "behind") statuses.push("update");

  return statuses;
}
