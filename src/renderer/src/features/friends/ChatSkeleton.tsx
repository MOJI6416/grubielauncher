import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const MESSAGES = [
  { name: "w-16", bubble: "w-44" },
  { name: "w-20", bubble: "w-64" },
  { name: "w-14", bubble: "w-32" },
  { name: "w-16", bubble: "w-56" },
  { name: "w-20", bubble: "w-40" },
];

function IconSlot({ className }: { className?: string }) {
  return (
    <div className={cn("flex shrink-0 items-center justify-center", className)}>
      <Skeleton className="size-4 rounded" />
    </div>
  );
}

export function ChatMessagesSkeleton() {
  return (
    <div
      aria-busy
      className="flex h-full min-h-0 flex-col justify-end gap-3 overflow-hidden pr-3 pb-1"
    >
      {MESSAGES.map((message, index) => (
        <div key={index} className="flex min-w-0 shrink-0 items-start gap-2">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex h-4 items-center gap-2 px-1">
              <Skeleton className={cn("h-2.5 rounded", message.name)} />
              <Skeleton className="h-2 w-8 rounded" />
            </div>
            <Skeleton
              className={cn("h-9.5 max-w-full rounded-lg", message.bubble)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChatSkeleton({
  variant = "friend",
}: {
  variant?: "friend" | "group";
}) {
  return (
    <section
      aria-busy
      className="surface-lit flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2"
    >
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-3">
        <Skeleton className="size-9 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-3 w-28 rounded" />
          <Skeleton className="h-2.5 w-20 rounded" />
        </div>
        {variant === "group" ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <IconSlot className="size-8" />
            <IconSlot className="size-8" />
            <IconSlot className="size-8" />
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <IconSlot className="size-8" />
            <IconSlot className="size-8" />
            <IconSlot className="size-8" />
            <IconSlot className="size-8" />
          </div>
        )}
      </div>

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden px-4 py-3">
          <ChatMessagesSkeleton />
        </div>

        <div className="relative flex shrink-0 flex-col gap-2 border-t border-border bg-surface-1 px-3 py-2.5">
          <div className="flex items-end gap-2">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <Skeleton className="h-9 min-w-0 flex-1 rounded-lg" />
            <IconSlot className="size-9" />
            <Skeleton className="size-9 shrink-0 rounded-lg" />
          </div>
        </div>
      </div>
    </section>
  );
}
