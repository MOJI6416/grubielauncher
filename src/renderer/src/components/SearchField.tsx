import {
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Search, X } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

type SearchFieldSize = "sm" | "md";

const SIZES: Record<
  SearchFieldSize,
  { input: string; icon: string; side: string; clear: string }
> = {
  sm: {
    input: "h-7 pl-7 text-xs",
    icon: "left-2 size-3.5",
    side: "pr-7",
    clear: "right-1 size-5",
  },
  md: {
    input: "h-8 pl-8",
    icon: "left-2.5 size-4",
    side: "pr-8",
    clear: "right-1.5 size-6",
  },
};

export function ClearSearchButton({
  onClear,
  label,
  className,
}: {
  onClear: () => void;
  label?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const text = label ?? t("common.clearSearch");
  return (
    <Hint content={text}>
      <button
        type="button"
        aria-label={text}
        onClick={onClear}
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        <X className="size-3.5" />
      </button>
    </Hint>
  );
}

export function clearsOnEscape(
  event: KeyboardEvent<HTMLInputElement>,
  value: string,
  clear: () => void,
): void {
  if (event.defaultPrevented || event.key !== "Escape" || !value) return;
  event.preventDefault();
  event.stopPropagation();
  clear();
}

function assignRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

type SearchFieldProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "size" | "type"
> & {
  value: string;
  onValueChange: (value: string) => void;
  size?: SearchFieldSize;
  loading?: boolean;
  clearLabel?: string;
  inputClassName?: string;
};

export function SearchField({
  value,
  onValueChange,
  size = "md",
  loading = false,
  clearLabel,
  className,
  inputClassName,
  onKeyDown,
  disabled,
  ref,
  ...inputProps
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const attachRef = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    assignRef(ref, node);
  };
  const sizes = SIZES[size];
  const canClear = Boolean(value) && !disabled;

  const clear = () => {
    onValueChange("");
    inputRef.current?.focus();
  };

  return (
    <div className={cn("relative min-w-0", className)}>
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-faint",
          sizes.icon,
        )}
      />
      <Input
        {...inputProps}
        ref={attachRef}
        value={value}
        disabled={disabled}
        className={cn(
          sizes.input,
          (canClear || loading) && sizes.side,
          inputClassName,
        )}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          clearsOnEscape(event, value, () => onValueChange(""));
        }}
      />
      {loading ? (
        <Loader2
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 animate-spin text-faint",
            size === "sm" ? "right-2 size-3.5" : "right-2.5 size-4",
          )}
        />
      ) : (
        canClear && (
          <ClearSearchButton
            onClear={clear}
            label={clearLabel}
            className={cn("absolute top-1/2 -translate-y-1/2", sizes.clear)}
          />
        )
      )}
    </div>
  );
}
