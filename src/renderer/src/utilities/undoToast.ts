import i18n from "@renderer/i18n";
import { playSound } from "./sound";
import { toast, type ToastId } from "./toast";

export const UNDO_TOAST_MS = 8000;

export function showUndoToast(
  title: string,
  onUndo: () => void | Promise<void>,
  options: {
    description?: string;
    details?: string;
    subject?: string;
    id?: ToastId;
    tone?: "success" | "warning";
    actionLabel?: string;
  } = {},
): ToastId {
  const show = options.tone === "warning" ? toast.warning : toast.success;
  return show(title, {
    id: options.id,
    subject: options.subject,
    description: options.description,
    details: options.details,
    duration: UNDO_TOAST_MS,
    sound: "remove",
    action: {
      label: options.actionLabel ?? i18n.t("common.undo"),
      onClick: () => {
        playSound("undo");
        void onUndo();
      },
    },
  });
}
