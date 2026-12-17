import {
  AppWindow,
  Cpu,
  Download,
  HardDrive,
  Headphones,
  Palette,
  Shield,
  type IconComponent,
} from "@/components/icons";
import type { SettingsSectionId } from "@renderer/features/settings/catalog";

export const SETTINGS_SECTION_ICON: Record<SettingsSectionId, IconComponent> = {
  game: Cpu,
  downloads: Download,
  appearance: Palette,
  voice: Headphones,
  privacy: Shield,
  storage: HardDrive,
  launcher: AppWindow,
};
