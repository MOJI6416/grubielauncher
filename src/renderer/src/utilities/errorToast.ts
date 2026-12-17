import { getDefaultStore } from "jotai";
import { errorLogAtom } from "../stores/atoms";
import { uiJournal } from "./journal";
import { toast, type ToastAction, type ToastId } from "./toast";
import { isStreamerActive } from "@renderer/features/streamer/streamerMode";
import { redactText } from "@renderer/features/streamer/redact";

const ERROR_LOG_LIMIT = 50;

export function recordError(
  title: string,
  details?: string,
  crashKey?: string,
) {
  uiJournal.warn("error-shown", title, {
    details: details?.slice(0, 4000),
    crashKey,
  });
  const store = getDefaultStore();
  store.set(errorLogAtom, (prev) =>
    [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        time: Date.now(),
        title,
        details,
        crashKey,
      },
      ...prev,
    ].slice(0, ERROR_LOG_LIMIT),
  );
}

export interface ErrorToastOptions {
  id?: ToastId;
  subject?: string;
  description?: string;
  details?: string;
  technical?: string;
  action?: ToastAction;
}

export function showErrorToast(title: string, options: ErrorToastOptions = {}) {
  const { id, subject, description, details, technical, action } = options;
  const visible = [description, details].filter(Boolean).join("\n");
  const logged = [visible, technical].filter(Boolean).join("\n\n");
  recordError(subject ? `${title}: ${subject}` : title, logged || undefined);

  const redact = (value: string | undefined) =>
    value && isStreamerActive() ? redactText(value) : value;

  toast.error(title, {
    id,
    subject,
    description: redact(description),
    details: redact(details),
    copyText: [title, subject, logged].filter(Boolean).join("\n"),
    action,
  });
}
