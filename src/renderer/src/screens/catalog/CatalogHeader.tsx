import { useTranslation } from "react-i18next";
import { Package } from "@/components/icons";
import { ProjectType, Provider } from "@/types/ModManager";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { PROJECT_TYPE_ICONS } from "@renderer/features/mods/contentManagerParts";

export const CATALOG_PROVIDERS = [
  Provider.MODRINTH,
  Provider.CURSEFORGE,
] as const;
export const CATALOG_TYPES = [
  ProjectType.MOD,
  ProjectType.RESOURCEPACK,
  ProjectType.SHADER,
  ProjectType.DATAPACK,
] as const;

export function CatalogHeader({
  provider,
  projectType,
  onProviderChange,
  onProjectTypeChange,
}: {
  provider: Provider;
  projectType: ProjectType;
  onProviderChange?: (provider: Provider) => void;
  onProjectTypeChange?: (type: ProjectType) => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader
        title={t("shell.nav.catalog")}
        actions={
          <SegmentedControl<Provider>
            ariaLabel={t("modManager.source")}
            value={provider}
            onChange={(value) => onProviderChange?.(value)}
            options={CATALOG_PROVIDERS.map((item) => ({
              value: item,
              label: item === Provider.MODRINTH ? "Modrinth" : "CurseForge",
              icon: <ContentProviderIcon provider={item} className="size-4" />,
            }))}
          />
        }
      />

      <Tabs
        value={projectType}
        onValueChange={(value) => onProjectTypeChange?.(value as ProjectType)}
        className="shrink-0 gap-0 border-b border-border"
      >
        <TabsList
          variant="line"
          aria-label={t("modManager.contentType")}
          className="h-10 gap-0 p-0"
        >
          {CATALOG_TYPES.map((type) => {
            const Icon = PROJECT_TYPE_ICONS[type] ?? Package;
            return (
              <TabsTrigger key={type} value={type}>
                <Icon />
                {t(`modManager.projectTypes.${type}`)}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
    </>
  );
}
