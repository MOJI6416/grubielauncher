import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  AccountHead,
  type HeadFace,
} from "@renderer/features/accounts/AccountHead";
import { cn } from "@/lib/utils";
import type { MentionCandidate } from "./chatMentions";

export const MENTION_LIST_ID = "chat-mentions";

export function mentionOptionId(id: string): string {
  return `${MENTION_LIST_ID}-${id}`;
}

export function ChatMentionList({
  options,
  activeIndex,
  resolveSender,
  onActivate,
  onPick,
}: {
  options: MentionCandidate[];
  activeIndex: number;
  resolveSender: (senderId: string) => HeadFace;
  onActivate: (index: number) => void;
  onPick: (option: MentionCandidate) => void;
}) {
  const { t } = useTranslation();
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, options]);

  return (
    <div
      id={MENTION_LIST_ID}
      role="listbox"
      aria-label={t("friends.mentionList")}
      className="absolute bottom-full left-0 z-20 mb-2 flex max-h-60 w-64 max-w-full flex-col overflow-y-auto rounded-xl p-1 surface-glass"
      onMouseDown={(event) => event.preventDefault()}
    >
      {options.map((option, index) => (
        <button
          key={option.id}
          ref={index === activeIndex ? activeRef : undefined}
          id={mentionOptionId(option.id)}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={index === activeIndex}
          className={cn(
            "flex h-8 w-full min-w-0 shrink-0 items-center gap-2 rounded-lg px-2 text-left text-xs",
            index === activeIndex && "bg-row-selected",
          )}
          onMouseMove={() => {
            if (index !== activeIndex) onActivate(index);
          }}
          onClick={() => onPick(option)}
        >
          <AccountHead account={resolveSender(option.id)} size={20} />
          <span className="min-w-0 truncate">{option.nickname}</span>
        </button>
      ))}
    </div>
  );
}
