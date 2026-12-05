import { CircleHelp } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

export function HelpHint({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  return (
    <Hint content={content} variant="text">
      <button
        type="button"
        aria-label={content}
        className={cn(
          "inline-flex size-4 shrink-0 items-center justify-center rounded-full text-faint transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        <CircleHelp className="size-3.5" />
      </button>
    </Hint>
  );
}
