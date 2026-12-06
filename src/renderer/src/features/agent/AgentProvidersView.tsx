import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "@/components/icons";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  VirtualizedSelect,
  VirtualizedSelectOption,
} from "@/components/ui/virtualized-select";
import { cn } from "@/lib/utils";
import {
  AGENT_DEFAULT_BASE_URL,
  AiModelInfo,
  AiProviderProfile,
  AiProvidersState,
} from "@/types/Agent";
import { Hint } from "@renderer/components/Hint";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { Panel } from "@renderer/components/layout/Panel";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { classifyAgentError } from "./providerErrors";
import { showFailureToast } from "@renderer/utilities/failures";
import { onRadioKeyDown, radioFocusIndex } from "@renderer/utilities/radioKeys";
import { countFeature } from "@renderer/features/usage/usage";
import { useAgentProviders } from "./useAgentProviders";

const api = window.api;

type FormState = {
  id?: string;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  hasStoredKey: boolean;
  keyHint: string;
};

function emptyForm(): FormState {
  return {
    label: "",
    baseUrl: AGENT_DEFAULT_BASE_URL,
    model: "",
    apiKey: "",
    hasStoredKey: false,
    keyHint: "",
  };
}

function formFromProfile(profile: AiProviderProfile): FormState {
  return {
    id: profile.id,
    label: profile.label,
    baseUrl: profile.baseUrl,
    model: profile.model,
    apiKey: "",
    hasStoredKey: profile.hasKey,
    keyHint: profile.keyHint,
  };
}

function hostOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

function ProviderRow({
  provider,
  isActive,
  tabIndex,
  onSelect,
  onEdit,
  onAskDelete,
}: {
  provider: AiProviderProfile;
  isActive: boolean;
  tabIndex: number;
  onSelect: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        "flex h-14 min-w-0 items-center gap-2 rounded-xl px-3 transition-colors",
        isActive ? "bg-row-selected" : "hover:bg-row-hover",
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={isActive}
        tabIndex={tabIndex}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={onSelect}
      >
        <span
          className={cn(
            "flex size-4 shrink-0 items-center justify-center rounded-full border",
            isActive ? "border-primary" : "border-input",
          )}
        >
          {isActive && <span className="size-2 rounded-full bg-primary" />}
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Hint content={provider.label} variant="text" truncatedOnly>
            <span className="min-w-0 truncate text-sm font-medium text-foreground">
              {provider.label}
            </span>
          </Hint>

          {provider.builtin ? (
            <Hint
              content={t("agent.providers.builtinHint")}
              variant="text"
              truncatedOnly
            >
              <span className="min-w-0 truncate text-xs text-faint">
                {t("agent.providers.builtinHint")}
              </span>
            </Hint>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-faint">
              <Hint content={provider.model} variant="text" truncatedOnly>
                <span className="min-w-0 truncate font-mono">
                  {provider.model}
                </span>
              </Hint>
              <span aria-hidden className="shrink-0">
                ·
              </span>
              {provider.hasKey ? (
                <span className="shrink-0 font-mono">{provider.keyHint}</span>
              ) : (
                <span className="shrink-0 text-warning">
                  {t("agent.providers.keyMissing")}
                </span>
              )}
              <span aria-hidden className="shrink-0">
                ·
              </span>
              <span className="shrink-0">{hostOf(provider.baseUrl)}</span>
            </span>
          )}
        </span>
      </button>

      {!provider.builtin && (
        <>
          <Hint content={t("agent.providers.edit")}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t("agent.providers.edit")} — ${provider.label}`}
              onClick={onEdit}
            >
              <Pencil />
            </Button>
          </Hint>
          <Hint content={t("agent.providers.delete")}>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-faint hover:text-destructive"
              aria-label={`${t("agent.providers.delete")} — ${provider.label}`}
              onClick={onAskDelete}
            >
              <Trash2 />
            </Button>
          </Hint>
        </>
      )}
    </div>
  );
}

function FieldHint({ children }: { children: string }) {
  return <p className="text-xs leading-4 text-faint">{children}</p>;
}

export function AgentProvidersView({
  onBack,
  onChange,
}: {
  onBack: () => void;
  onChange: (state: AiProvidersState) => void;
}) {
  const { t } = useTranslation();
  const providers = useAgentProviders();
  const { state, setState, loadFailed, load } = providers;
  const [form, setForm] = useState<FormState | null>(null);
  const [models, setModels] = useState<AiModelInfo[]>([]);
  const [manualModel, setManualModel] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testOk, setTestOk] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AiProviderProfile | null>(
    null,
  );

  useEffect(() => {
    countFeature("agent.providers");
  }, []);

  useEffect(() => {
    if (state) onChange(state);
  }, [state, onChange]);

  const modelOptions = useMemo<VirtualizedSelectOption[]>(
    () =>
      models.map((model) => ({
        value: model.id,
        label: model.label,
        badge: model.supportsTools
          ? undefined
          : {
              label: t("agent.providers.noTools"),
              className: "bg-destructive/15 text-destructive",
            },
      })),
    [models, t],
  );

  const selectedModelInfo = form
    ? models.find((model) => model.id === form.model)
    : undefined;

  const report = useMemo(
    () => (testError ? classifyAgentError({ message: testError }) : null),
    [testError],
  );

  function openForm(profile?: AiProviderProfile) {
    setForm(profile ? formFromProfile(profile) : emptyForm());
    setModels([]);
    setManualModel(!profile);
    setTestError(null);
    setTestOk(false);
  }

  function closeForm() {
    setForm(null);
    setModels([]);
    setTestError(null);
    setTestOk(false);
  }

  async function handleTest() {
    if (!form) return;

    setTesting(true);
    setTestError(null);
    setTestOk(false);

    try {
      const result = await api.agent.providers.test({
        id: form.id,
        baseUrl: form.baseUrl,
        apiKey: form.apiKey || undefined,
      });

      if (!result) {
        showFailureToast(t("agent.providers.testFailed"), undefined, {
          channels: ["agent:"],
        });
        return;
      }

      if (result.ok) {
        setModels(result.models);
        setManualModel(result.models.length === 0);
        setTestOk(true);
        return;
      }

      setTestError(result.message);
    } catch (error) {
      showFailureToast(t("agent.providers.testFailed"), error, {
        channels: ["agent:"],
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSave() {
    if (!form) return;
    countFeature("agent.provider");

    setSaving(true);
    try {
      const next = await api.agent.providers.save({
        id: form.id,
        label: form.label.trim(),
        baseUrl: form.baseUrl.trim(),
        model: form.model.trim(),
        apiKey: form.apiKey || undefined,
      });

      if (!next?.providers.length) {
        showFailureToast(t("agent.providers.saveFailed"), undefined, {
          channels: ["agent:"],
        });
        return;
      }

      setState(next);
      closeForm();
    } catch (error) {
      showFailureToast(t("agent.providers.saveFailed"), error, {
        channels: ["agent:"],
      });
    } finally {
      setSaving(false);
    }
  }

  const providerIds = state?.providers.map((provider) => provider.id) ?? [];
  const providerFocus = radioFocusIndex(providerIds, state?.selectedId);

  const canSave =
    Boolean(form?.label.trim()) &&
    Boolean(form?.baseUrl.trim()) &&
    Boolean(form?.model.trim()) &&
    Boolean(form?.apiKey || form?.hasStoredKey);

  const saveBlockedReason = !form
    ? undefined
    : !form.label.trim()
      ? t("agent.providers.blocked.label")
      : !form.baseUrl.trim()
        ? t("agent.providers.blocked.baseUrl")
        : !(form.apiKey || form.hasStoredKey)
          ? t("agent.providers.blocked.apiKey")
          : !form.model.trim()
            ? t("agent.providers.blocked.model")
            : undefined;

  const title = form
    ? form.id
      ? t("agent.providers.editTitle")
      : t("agent.providers.addTitle")
    : t("agent.providers.title");

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <PageHeader
        title={title}
        onBack={form ? closeForm : onBack}
        actions={
          !form && state && state.providers.length > 0 ? (
            <Button variant="outline" size="sm" onClick={() => openForm()}>
              <Plus />
              {t("agent.providers.add")}
            </Button>
          ) : undefined
        }
      />

      <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="flex w-full max-w-2xl min-w-0 flex-col gap-3">
          {!state ? (
            loadFailed ? (
              <Empty className="surface-lit rounded-xl bg-surface-2">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <TriangleAlert />
                  </EmptyMedia>
                  <EmptyTitle>{t("agent.providers.loadFailed")}</EmptyTitle>
                  <EmptyDescription>
                    {t("agent.providers.loadFailedHint")}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={() => void load()}>
                    <RefreshCw />
                    {t("common.retry")}
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <Panel bodyClassName="flex flex-col gap-1 p-2">
                <Skeleton className="h-14 w-full rounded-xl" />
                <Skeleton className="h-14 w-full rounded-xl" />
              </Panel>
            )
          ) : form ? (
            <>
              <Panel bodyClassName="flex min-w-0 flex-col gap-4 p-4">
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="agent-provider-label">
                    {t("agent.providers.label")}
                  </Label>
                  <Input
                    id="agent-provider-label"
                    autoFocus
                    value={form.label}
                    placeholder={t("agent.providers.labelPlaceholder")}
                    onChange={(event) =>
                      setForm({ ...form, label: event.target.value })
                    }
                  />
                </div>

                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="agent-provider-base-url">
                    {t("agent.providers.baseUrl")}
                  </Label>
                  <Input
                    id="agent-provider-base-url"
                    value={form.baseUrl}
                    spellCheck={false}
                    onChange={(event) =>
                      setForm({ ...form, baseUrl: event.target.value })
                    }
                  />
                  <FieldHint>{t("agent.providers.baseUrlHint")}</FieldHint>
                </div>

                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="agent-provider-key">
                    {t("agent.providers.apiKey")}
                  </Label>
                  <Input
                    id="agent-provider-key"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.apiKey}
                    className="font-mono placeholder:font-sans"
                    placeholder={
                      form.hasStoredKey
                        ? t("agent.providers.apiKeyStored", {
                            hint: form.keyHint,
                          })
                        : t("agent.providers.apiKeyPlaceholder")
                    }
                    onChange={(event) =>
                      setForm({ ...form, apiKey: event.target.value })
                    }
                  />
                  <p className="flex items-start gap-1.5 text-xs leading-4 text-muted-foreground">
                    <ShieldCheck className="size-3.5 shrink-0 text-success" />
                    {t("agent.providers.keyPrivacy", {
                      host: hostOf(form.baseUrl),
                    })}
                  </p>
                </div>

                <div className="grid min-w-0 gap-1.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={testing || !form.baseUrl.trim()}
                      onClick={handleTest}
                    >
                      {testing ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <PlugZap />
                      )}
                      {testing
                        ? t("agent.providers.testing")
                        : t("agent.providers.test")}
                    </Button>
                    {testOk && (
                      <span className="flex min-w-0 items-center gap-1 text-xs text-success">
                        <Check className="size-3.5 shrink-0" />
                        <Hint
                          content={t("agent.providers.testOk", {
                            count: models.length,
                          })}
                          variant="text"
                          truncatedOnly
                        >
                          <span className="truncate">
                            {t("agent.providers.testOk", {
                              count: models.length,
                            })}
                          </span>
                        </Hint>
                      </span>
                    )}
                  </div>

                  {!testOk && !report && (
                    <FieldHint>{t("agent.providers.testHint")}</FieldHint>
                  )}

                  {report && (
                    <div className="grid min-w-0 gap-1 rounded-lg bg-surface-3 px-3 py-2">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                        <TriangleAlert className="size-3.5 shrink-0" />
                        {t(report.titleKey)}
                      </span>
                      <span className="text-xs leading-4 text-muted-foreground">
                        {t(report.hintKey)}
                      </span>
                      {report.detail && (
                        <Hint content={report.detail} variant="text" truncatedOnly>
                          <span className="line-clamp-2 text-xs leading-4 break-all text-faint">
                            {report.detail}
                          </span>
                        </Hint>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid min-w-0 gap-1.5">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <Label htmlFor="agent-provider-model">
                      {t("agent.providers.defaultModel")}
                    </Label>
                    {modelOptions.length > 0 && (
                      <Button
                        variant="link"
                        size="xs"
                        className="h-auto px-0 text-muted-foreground"
                        onClick={() => setManualModel((value) => !value)}
                      >
                        {manualModel
                          ? t("agent.providers.modelFromList")
                          : t("agent.providers.modelManual")}
                      </Button>
                    )}
                  </div>
                  {manualModel || modelOptions.length === 0 ? (
                    <Input
                      id="agent-provider-model"
                      value={form.model}
                      spellCheck={false}
                      className="font-mono placeholder:font-sans"
                      placeholder={t("agent.providers.modelPlaceholder")}
                      onChange={(event) =>
                        setForm({ ...form, model: event.target.value })
                      }
                    />
                  ) : (
                    <VirtualizedSelect
                      value={form.model}
                      onValueChange={(value) =>
                        setForm({ ...form, model: value })
                      }
                      options={modelOptions}
                      placeholder={t("agent.providers.modelPlaceholder")}
                      searchPlaceholder={t("agent.providers.modelSearch")}
                      emptyText={t("agent.providers.modelEmpty")}
                      aria-label={t("agent.providers.model")}
                    />
                  )}

                  {selectedModelInfo && !selectedModelInfo.supportsTools ? (
                    <p className="flex items-start gap-1.5 text-xs leading-4 text-warning">
                      <TriangleAlert className="size-3.5 shrink-0" />
                      {t("agent.providers.noToolsWarning")}
                    </p>
                  ) : (
                    <FieldHint>{t("agent.providers.defaultModelHint")}</FieldHint>
                  )}
                </div>
              </Panel>

              <div className="flex min-w-0 items-center justify-end gap-2">
                {saveBlockedReason && (
                  <span className="mr-auto min-w-0 text-xs text-faint">
                    {saveBlockedReason}
                  </span>
                )}
                <Button variant="outline" onClick={closeForm}>
                  {t("agent.providers.cancel")}
                </Button>
                <Button disabled={!canSave || saving} onClick={handleSave}>
                  {saving && <Loader2 className="animate-spin" />}
                  {t("agent.providers.save")}
                </Button>
              </div>
            </>
          ) : state.providers.length === 0 ? (
            <Empty className="surface-lit rounded-xl bg-surface-2">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <KeyRound />
                </EmptyMedia>
                <EmptyTitle>{t("agent.providers.empty")}</EmptyTitle>
                <EmptyDescription>{t("agent.providers.emptyHint")}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button size="sm" onClick={() => openForm()}>
                  <Plus />
                  {t("agent.providers.add")}
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <Panel bodyClassName="p-2">
                <div
                  role="radiogroup"
                  aria-label={t("agent.providers.title")}
                  className="flex min-w-0 flex-col gap-1"
                  onKeyDown={(event) =>
                    onRadioKeyDown(
                      event,
                      providerIds,
                      state.selectedId,
                      (id) => void providers.select(id),
                    )
                  }
                >
                  {state.providers.map((provider, index) => (
                    <ProviderRow
                      key={provider.id}
                      provider={provider}
                      isActive={provider.id === state.selectedId}
                      tabIndex={index === providerFocus ? 0 : -1}
                      onSelect={() => void providers.select(provider.id)}
                      onEdit={() => openForm(provider)}
                      onAskDelete={() => setPendingDelete(provider)}
                    />
                  ))}
                </div>
                <div className="px-2 pt-2 pb-1">
                  <FieldHint>{t("agent.providers.selectHint")}</FieldHint>
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>

      {pendingDelete && (
        <Confirmation
          title={t("agent.providers.deleteConfirm", {
            name: pendingDelete.label,
          })}
          onClose={() => setPendingDelete(null)}
          reversible={false}
          content={[{ text: t("agent.providers.deleteHint") }]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingDelete(null),
            },
            {
              text: t("common.delete"),
              color: "danger",
              onClick: async () => {
                const target = pendingDelete;
                await providers.remove(target.id);
                setPendingDelete(null);
              },
            },
          ]}
        />
      )}
    </div>
  );
}
