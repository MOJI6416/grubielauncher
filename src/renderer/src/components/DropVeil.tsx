import { Import, type IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";

export function DropVeil({
  icon: Icon = Import,
  label,
  hint,
  blocked = false,
  className,
}: {
  icon?: IconComponent;
  label: string;
  hint?: string;
  blocked?: boolean;
  className?: string;
}) {
  return (
    <div
      data-blocked={blocked || undefined}
      className={cn(
        "drop-over pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-scrim p-4 animate-in fade-in-0 duration-150",
        className,
      )}
    >
      <div className="surface-glass flex max-w-full items-center gap-3 rounded-xl px-4 py-3">
        <Icon
          className={cn(
            "size-5 shrink-0",
            blocked ? "text-warning" : "text-primary",
          )}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{label}</p>
          {hint && (
            <p className="mt-0.5 text-body text-muted-foreground">{hint}</p>
          )}
        </div>
      </div>
    </div>
  );
}
