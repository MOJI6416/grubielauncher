import { useTranslation } from "react-i18next";
import { Check, ChevronRight, Minus } from "@/components/icons";
import type { AccountType } from "@/types/Account";
import { Hint } from "@renderer/components/Hint";
import { ProviderIcon, providerName } from "./ProviderMark";
import {
  isProviderAvailable,
  providerCapabilities,
  PROVIDER_ORDER,
} from "./providers";

const COLUMNS = [
  "onlineServers",
  "skins",
  "capes",
  "friends",
  "worksOffline",
] as const;

type Column = (typeof COLUMNS)[number];

const SKIN_SITES: Partial<Record<AccountType, string>> = {
  elyby: "ely.by",
  littleskin: "littleskin.cn",
};

const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_repeat(5,5.5rem)_1rem] items-center gap-x-2";

function FeatureCell({
  provider,
  column,
}: {
  provider: AccountType;
  column: Column;
}) {
  const { t } = useTranslation();
  const caps = providerCapabilities(provider);

  if (column === "skins" && caps.skins === "external") {
    const site = SKIN_SITES[provider] ?? t("accounts.yggdrasilSkinSite");
    return (
      <Hint content={site} variant="text" truncatedOnly>
        <span className="truncate text-center text-xs text-muted-foreground">
          {site}
        </span>
      </Hint>
    );
  }

  const available =
    column === "onlineServers"
      ? caps.onlineServers
      : column === "skins"
        ? caps.skins === "managed"
        : column === "capes"
          ? caps.capes
          : column === "friends"
            ? caps.friends
            : !caps.requiresInternet;

  return (
    <span className="flex justify-center">
      {available ? (
        <Check className="size-4 text-success" />
      ) : (
        <Minus className="size-4 text-faint" />
      )}
    </span>
  );
}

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
        className={`group ${ROW_GRID} w-full rounded-xl px-3 py-2.5 text-left transition-colors duration-[var(--dur-fast)] hover:bg-row-hover disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-foreground">
            <ProviderIcon type={provider} size={22} />
          </span>
          <span className="flex min-w-0 flex-col">
            <Hint content={name} variant="text" truncatedOnly>
              <span className="truncate text-sm font-medium">{name}</span>
            </Hint>
            <Hint content={pitch} variant="text" truncatedOnly>
              <span className="truncate text-xs text-muted-foreground">
                {pitch}
              </span>
            </Hint>
          </span>
        </span>

        {COLUMNS.map((column) => (
          <FeatureCell key={column} provider={provider} column={column} />
        ))}

        <ChevronRight className="size-4 text-faint transition-[color,transform] duration-[var(--dur-fast)] group-hover:translate-x-0.5 group-hover:text-foreground group-disabled:translate-x-0" />
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center overflow-y-auto px-6 py-5">
      <div className="grid w-full max-w-[54rem] gap-4">
        <div className="grid gap-1 text-center">
          <h2 className="text-base font-semibold">
            {t("accounts.welcomeTitle")}
          </h2>
          <p className="mx-auto max-w-xl text-body text-muted-foreground">
            {t("accounts.welcomeHint")}
          </p>
        </div>

        <div className="grid gap-1">
          <div
            className={`${ROW_GRID} px-3 pb-1 text-xs text-faint`}
            aria-hidden
          >
            <span />
            {COLUMNS.map((column) => (
              <span key={column} className="text-center text-balance">
                {t(`accounts.featureShort.${column}`)}
              </span>
            ))}
            <span />
          </div>

          <div className="grid gap-0.5">{online.map(row)}</div>

          <div className="grid border-t border-border pt-1">{row("plain")}</div>
        </div>
      </div>
    </div>
  );
}
