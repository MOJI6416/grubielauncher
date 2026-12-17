import type { PublishFieldId, PublishMode } from "./publishPlan";

const UPDATE_FIELDS: PublishFieldId[] = [
  "name",
  "logo",
  "mods",
  "loader",
  "servers",
  "options",
  "arguments",
  "world",
  "other",
];

const NEW_FIELDS: PublishFieldId[] = [
  "mods",
  "servers",
  "options",
  "arguments",
  "world",
  "other",
];

export const PUBLISH_FIELD_LABEL_KEYS: Record<PublishFieldId, string> = {
  name: "versions.updateName",
  logo: "versions.updateLogo",
  loader: "versions.updateLoader",
  mods: "versions.shareMods",
  servers: "versions.shareServers",
  options: "versions.shareGameSettings",
  arguments: "versions.shareArguments",
  world: "versions.shareWorld",
  other: "versions.shareOtherFiles",
};

export function publishFieldIds(mode: PublishMode): PublishFieldId[] {
  return mode === "new" ? NEW_FIELDS : UPDATE_FIELDS;
}
