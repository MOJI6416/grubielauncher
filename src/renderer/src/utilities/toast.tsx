import { useEffect, type ReactElement, type ReactNode } from "react";
import { toast as sonner } from "sonner";
import { playSound, type SoundId } from "./sound";
import {
  ToastCard,
  type ToastAction,
  type ToastTone,
} from "@renderer/components/ToastCard";

export type { ToastAction, ToastTone };

export type ToastId = string | number;

export interface ToastOptions {
  id?: ToastId;
  subject?: string;
  description?: ReactNode;
  details?: string;
  copyText?: string;
  icon?: ReactNode;
  action?: ToastAction;
  cancel?: ToastAction;
  progress?: number;
  duration?: number;
  dismissible?: boolean;
  onDismiss?: () => void;
  onAutoClose?: () => void;
  sound?: SoundId | null;
}

interface Entry {
  tone: ToastTone;
  title: string;
  options: ToastOptions;
  signature: string;
  count: number;
  expanded: boolean;
}

const BASE_MS: Record<Exclude<ToastTone, "progress">, number> = {
  success: 4000,
  info: 5000,
  warning: 8000,
  error: 10000,
};
const ACTION_MIN_MS = 8000;
const FREE_CHARS = 60;
const READ_MS_PER_CHAR = 50;
const MAX_MS = 15000;

const TONE_SOUND: Record<ToastTone, SoundId | null> = {
  success: "success",
  info: "info",
  warning: "warning",
  error: "error",
  progress: null,
};

const entries = new Map<ToastId, Entry>();

function textLength(value: ReactNode): number {
  return typeof value === "string" || typeof value === "number"
    ? String(value).length
    : 0;
}

export function toastDuration(
  tone: ToastTone,
  title: string,
  options: Pick<ToastOptions, "description" | "subject" | "action" | "details"> = {},
): number {
  if (tone === "progress") return Infinity;
  const chars =
    title.length + textLength(options.subject) + textLength(options.description);
  const base =
    options.action || options.details
      ? Math.max(BASE_MS[tone], ACTION_MIN_MS)
      : BASE_MS[tone];
  return Math.min(
    MAX_MS,
    base + Math.max(0, chars - FREE_CHARS) * READ_MS_PER_CHAR,
  );
}

function signatureOf(tone: ToastTone, title: string, options: ToastOptions) {
  return [
    tone,
    title,
    options.subject ?? "",
    textLength(options.description) ? String(options.description) : "",
  ].join("\u0000");
}

function forget(id: ToastId) {
  entries.delete(id);
}

function copyText(text: string) {
  return import("./copyFeedback").then(({ copyWithFeedback }) =>
    copyWithFeedback(text),
  );
}

function render(id: ToastId, entry: Entry) {
  const { tone, title, options, count, expanded } = entry;
  const dismissible = options.dismissible !== false;
  const copy = () => {
    void copyText(
      options.copyText ??
        [title, options.subject, textLength(options.description) ? String(options.description) : "", options.details]
          .filter(Boolean)
          .join("\n"),
    );
  };

  sonner.custom(
    () => (
      <ToastCard
        toastKey={String(id)}
        tone={tone}
        title={title}
        subject={options.subject}
        description={options.description}
        details={options.details}
        icon={options.icon}
        action={options.action}
        cancel={options.cancel}
        progress={options.progress}
        count={count}
        expanded={expanded}
        dismissible={dismissible}
        onExpand={() => expand(id)}
        onCopy={copy}
        onClose={() => dismiss(id)}
      />
    ),
    {
      id,
      duration: expanded
        ? Infinity
        : (options.duration ?? toastDuration(tone, title, options)),
      dismissible,
      onDismiss: () => {
        forget(id);
        options.onDismiss?.();
      },
      onAutoClose: () => {
        forget(id);
        options.onAutoClose?.();
      },
    },
  );
}

function expand(id: ToastId) {
  const entry = entries.get(id);
  if (!entry || entry.expanded) return;
  entry.expanded = true;
  render(id, entry);
}

function show(tone: ToastTone, title: string, options: ToastOptions = {}): ToastId {
  const signature = signatureOf(tone, title, options);
  const id = options.id ?? `toast:${signature}`;
  const previous = entries.get(id);
  const repeated = previous?.signature === signature && tone !== "progress";
  const entry: Entry = {
    tone,
    title,
    options,
    signature,
    count: repeated ? previous.count + 1 : 1,
    expanded: repeated ? previous.expanded : false,
  };
  entries.set(id, entry);
  render(id, entry);
  const sound = options.sound === undefined ? TONE_SOUND[tone] : options.sound;
  if (sound && (repeated || previous?.tone !== tone)) playSound(sound);
  return id;
}

const SENTENCE_END = /(?<=[.!?…])\s+(?=[\p{Lu}«"(])/u;

export function splitFirstSentence(text: string): {
  head: string;
  tail?: string;
} {
  const trimmed = text.trim();
  const match = SENTENCE_END.exec(trimmed);
  if (!match) return { head: trimmed.replace(/\.$/, "") };
  return {
    head: trimmed.slice(0, match.index).replace(/\.$/, ""),
    tail: trimmed.slice(match.index + match[0].length),
  };
}

export function dismiss(id?: ToastId) {
  if (id === undefined) entries.clear();
  else forget(id);
  sonner.dismiss(id);
}

function dismissFocused(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  const item = active.closest<HTMLElement>("[data-sonner-toast]");
  const card = item?.querySelector<HTMLElement>("[data-toast-key]");
  if (!item || !card || card.dataset.dismissible === "false") return;
  const key = card.dataset.toastKey;
  const id = [...entries.keys()].find((candidate) => String(candidate) === key);
  if (id === undefined) return;
  event.preventDefault();
  const next =
    item.nextElementSibling ?? item.previousElementSibling ?? null;
  dismiss(id);
  if (next instanceof HTMLElement) next.focus({ preventScroll: true });
}

export function useToastKeyboard() {
  useEffect(() => {
    document.addEventListener("keydown", dismissFocused);
    return () => document.removeEventListener("keydown", dismissFocused);
  }, []);
}

function custom(
  render: () => ReactElement,
  options: Pick<ToastOptions, "id" | "duration" | "dismissible" | "onDismiss"> & {
    id: ToastId;
  },
): ToastId {
  return sonner.custom(render, {
    id: options.id,
    duration: options.duration,
    dismissible: options.dismissible,
    onDismiss: options.onDismiss,
  });
}

type Show = (title: string, options?: ToastOptions) => ToastId;

export const toast = Object.assign(
  ((title, options) => show("info", title, options)) as Show,
  {
    success: ((title, options) => show("success", title, options)) as Show,
    info: ((title, options) => show("info", title, options)) as Show,
    warning: ((title, options) => show("warning", title, options)) as Show,
    error: ((title, options) => show("error", title, options)) as Show,
    progress: ((title, options) => show("progress", title, options)) as Show,
    loading: ((title, options) => show("progress", title, options)) as Show,
    custom,
    dismiss,
  },
);
