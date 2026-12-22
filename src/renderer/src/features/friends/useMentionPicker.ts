import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  findMentionQuery,
  insertMention,
  matchMentions,
  type MentionCandidate,
} from "./chatMentions";

const NO_CANDIDATES: MentionCandidate[] = [];

export function useMentionPicker({
  text,
  candidates = NO_CANDIDATES,
  limit,
  inputRef,
  onChange,
}: {
  text: string;
  candidates?: MentionCandidate[];
  limit: number;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (text: string) => void;
}) {
  const [caret, setCaret] = useState<number | null>(null);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [active, setActive] = useState(0);

  const mention = useMemo(
    () => (candidates.length > 0 ? findMentionQuery(text, caret) : null),
    [candidates, caret, text],
  );
  const start = mention?.start ?? null;
  const query = mention?.query ?? "";

  const options = useMemo(
    () =>
      start === null || start === dismissedAt
        ? NO_CANDIDATES
        : matchMentions(candidates, query),
    [candidates, dismissedAt, query, start],
  );
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));

  useEffect(() => setActive(0), [query, start]);
  useEffect(() => {
    if (start === null) setDismissedAt(null);
  }, [start]);

  const trackCaret = useCallback(() => {
    const node = inputRef.current;
    if (!node) return;
    setCaret(
      node.selectionStart === node.selectionEnd ? node.selectionStart : null,
    );
  }, [inputRef]);

  const dismiss = useCallback(() => setCaret(null), []);

  const pick = useCallback(
    (option: MentionCandidate) => {
      if (!mention) return;
      const next = insertMention(text, mention, option.nickname, limit);
      if (!next) return;

      onChange(next.value);
      setCaret(next.caret);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(next.caret, next.caret);
      });
    },
    [inputRef, limit, mention, onChange, text],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
      if (options.length === 0 || event.nativeEvent.isComposing) return false;

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : options.length - 1;
        event.preventDefault();
        setActive((activeIndex + step) % options.length);
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setDismissedAt(start);
        return true;
      }
      if (event.key === "Tab" || event.key === "Enter") {
        if (event.shiftKey) return false;
        event.preventDefault();
        pick(options[activeIndex]);
        return true;
      }
      return false;
    },
    [activeIndex, options, pick, start],
  );

  return {
    options,
    activeIndex,
    setActive,
    pick,
    dismiss,
    trackCaret,
    handleKeyDown,
  };
}
