import { useTranslation } from "react-i18next";
import { ChevronRight } from "@/components/icons";
import type { AccountType } from "@/types/Account";
import { Hint } from "@renderer/components/Hint";
import { ProviderIcon, providerName } from "./ProviderMark";
import { isProviderAvailable, PROVIDER_ORDER } from "./providers";

export function AccountsWelcome({
  connectivity,
  onPick,
}: {
  connectivity: { isInternetOnline: boolean; isBackendOnline: boolean };
  onPick: (provider: AccountType) => void;
}) {
  const { t } = useTranslation();
  const online = PROVIDER_ORDER.filter((provider) => provider !== "plain");

  const row = (provider: AccountType) => {
    const available = isProviderAvailable(provider, connectivity);
    const name = providerName(provider, t);
    const pitch = available
      ? t(`accounts.providerPitch.${provider}`)
      : t(
          connectivity.isInternetOnline
            ? "app.backendUnavailable"
            : "app.internetUnavailable",
        );

    return (
      <button
        key={provider}
        type="button"
        disabled={!available}
        onClick={() => onPick(provider)}
        className="group flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-[var(--dur-fast)] hover:bg-row-hover disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-foreground">
          <ProviderIcon type={provider} size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <Hint content={name} variant="text" truncatedOnly>
            <span className="truncate text-sm font-medium">{name}</span>
          </Hint>
          <Hint content={pitch} variant="text" truncatedOnly>
            <span className="line-clamp-2 text-xs text-muted-foreground">
              {pitch}
            </span>
          </Hint>
        </span>
        <ChevronRight className="size-4 shrink-0 text-faint transition-[color,transform] duration-[var(--dur-fast)] group-hover:translate-x-0.5 group-hover:text-foreground group-disabled:translate-x-0" />
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center overflow-y-auto px-6 py-5">
      <div className="grid w-full max-w-md gap-4">
        <div className="grid gap-1 text-center">
          <h2 className="text-base font-semibold">
            {t("accounts.welcomeTitle")}
          </h2>
          <p className="mx-auto max-w-xl text-body text-balance text-muted-foreground">
            {t("accounts.welcomeHint")}
          </p>
        </div>

        <div className="grid gap-1">
          <div className="grid gap-0.5">{online.map(row)}</div>
          <div className="grid border-t border-border pt-1">{row("plain")}</div>
        </div>
      </div>
    </div>
  );
}
