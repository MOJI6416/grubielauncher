import {
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Search, X } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

type SearchFieldSize = "sm" | "md" | "lg";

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
  lg: {
    input: "h-9 pl-9",
    icon: "left-3 size-4",
    side: "pr-9",
    clear: "right-1.5 size-6",
  },
};

const TRAILING = {
  one: "pr-9",
  both: "pr-16",
  clear: "right-8.5 size-6",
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
  trailing?: ReactNode;
};

export function SearchField({
  value,
  onValueChange,
  size = "md",
  loading = false,
  clearLabel,
  className,
  inputClassName,
  trailing,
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
  const hasSide = canClear || loading;
  const sidePadding = trailing
    ? hasSide
      ? TRAILING.both
      : TRAILING.one
    : hasSide && sizes.side;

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
        className={cn(sizes.input, sidePadding, inputClassName)}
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
            trailing
              ? "right-9.5 size-4"
              : size === "sm"
                ? "right-2 size-3.5"
                : "right-2.5 size-4",
          )}
        />
      ) : (
        canClear && (
          <ClearSearchButton
            onClear={clear}
            label={clearLabel}
            className={cn(
              "absolute top-1/2 -translate-y-1/2",
              trailing ? TRAILING.clear : sizes.clear,
            )}
          />
        )
      )}
      {trailing && (
        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
          {trailing}
        </div>
      )}
    </div>
  );
}
