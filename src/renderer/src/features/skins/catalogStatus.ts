import type { ICatalogSkin } from "@/types/SkinManager";

const STATUS_META = {
  pending: { key: "manageSkins.statusPending", tone: "text-muted-foreground" },
  rejected: { key: "manageSkins.statusRejected", tone: "text-destructive" },
  approved: { key: "manageSkins.statusApproved", tone: "text-success" },
} as const;

export function catalogStatus(status?: ICatalogSkin["status"]) {
  return STATUS_META[status ?? "approved"] ?? STATUS_META.approved;
}
