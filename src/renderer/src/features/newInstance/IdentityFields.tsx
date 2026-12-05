import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ImagePlus, Trash2, Wand2 } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { PopoverAnchor, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { LogoPicker } from "@renderer/features/logoPicker/LogoPicker";
import { InstanceCover } from "@renderer/features/instances/InstanceCover";
import type { Loader } from "@/types/Loader";
import { instanceNameMessage, type InstanceNameCheck } from "./nameValidation";

const COVER = "relative size-14 shrink-0 rounded-xl";

export function IdentityFields({
  name,
  onNameChange,
  image,
  loader,
  canEditImage,
  onPickImage,
  onApplyImage,
  onClearImage,
  check,
  onUseSuggestion,
  onSubmit,
  isDisabled = false,
  note,
  aside,
}: {
  name: string;
  onNameChange: (value: string) => void;
  image: string;
  loader: Loader;
  canEditImage: boolean;
  onPickImage: () => void;
  onApplyImage: (blob: Blob) => void;
  onClearImage: () => void;
  check: InstanceNameCheck;
  onUseSuggestion: (value: string) => void;
  onSubmit: () => void;
  isDisabled?: boolean;
  note?: { text: string; title?: string; mono?: boolean };
  aside?: ReactNode;
}) {
  const { t } = useTranslation();
  const showIssue = check.issue !== null && check.issue !== "empty";
  const issue = showIssue ? instanceNameMessage(check, t) : null;
  const cover = (
    <InstanceCover image={image} loader={loader} className="size-full rounded-xl" />
  );

  return (
    <div className="flex shrink-0 items-end gap-3">
      {canEditImage ? (
        <LogoPicker
          hasImage={Boolean(image)}
          onApply={onApplyImage}
          onPickFile={onPickImage}
          onRemove={onClearImage}
        >
          <PopoverAnchor asChild>
            {image ? (
              <div className={cn(COVER, "group/logo overflow-hidden")}>
                {cover}
                <div className="absolute inset-0 flex items-center justify-center gap-1 bg-background/75 opacity-0 transition-opacity group-hover/logo:opacity-100 focus-within:opacity-100 has-aria-expanded:opacity-100">
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={isDisabled}
                      aria-label={t("common.editingLogo")}
                      className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
                    >
                      <ImagePlus className="size-4" />
                    </button>
                  </PopoverTrigger>
                  <button
                    type="button"
                    disabled={isDisabled}
                    aria-label={t("common.delete")}
                    onClick={onClearImage}
                    className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className={COVER}>
                <Hint content={t("newInstance.logoHint")}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={isDisabled}
                      aria-label={t("common.editingLogo")}
                      className="flex size-full items-center justify-center rounded-xl bg-surface-2 text-faint transition-colors hover:bg-surface-3 hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-expanded:bg-surface-3"
                    >
                      <ImagePlus className="size-5" />
                    </button>
                  </PopoverTrigger>
                </Hint>
              </div>
            )}
          </PopoverAnchor>
        </LogoPicker>
      ) : (
        <div className={cn(COVER, "overflow-hidden")}>{cover}</div>
      )}

      <div className="flex min-w-0 max-w-xl flex-1 flex-col gap-1.5">
        <div className="flex h-5 min-w-0 items-center gap-3">
          <label
            htmlFor="new-instance-name"
            className="shrink-0 text-xs font-medium text-muted-foreground"
          >
            {t("versions.name")}
          </label>
          {issue ? (
            <>
              <Hint content={issue} variant="text" truncatedOnly>
                <span className="min-w-0 truncate text-xs text-destructive">
                  {issue}
                </span>
              </Hint>
              {check.suggestion && (
                <button
                  type="button"
                  className="ml-auto flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-foreground transition-colors hover:bg-surface-3"
                  onClick={() => onUseSuggestion(check.suggestion)}
                >
                  <Wand2 className="size-3.5" />
                  {check.suggestion}
                </button>
              )}
            </>
          ) : (
            note && (
              <Hint
                content={note.title ?? note.text}
                variant="text"
                truncatedOnly={!note.title}
              >
                <span
                  className={cn(
                    "ml-auto min-w-0 truncate text-xs text-faint",
                    note.mono && "font-mono",
                  )}
                >
                  {note.text}
                </span>
              </Hint>
            )
          )}
        </div>

        <Input
          id="new-instance-name"
          value={name}
          disabled={isDisabled}
          aria-invalid={showIssue}
          spellCheck={false}
          autoComplete="off"
          placeholder={t("versions.namePlaceholder")}
          onChange={(event) => onNameChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            onSubmit();
          }}
        />
      </div>

      {aside}
    </div>
  );
}
