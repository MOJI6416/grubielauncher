import { memoryShortfall, type MemoryShortfall } from "@/shared/memoryCheck";
import {
  MEMORY_MIN_MB,
  maxMemoryMb,
} from "@renderer/features/settings/memory";

export interface LaunchMemoryShortfall extends MemoryShortfall {
  totalMb: number;
  lowFree: boolean;
  fitMb: number | null;
}

export function launchMemoryShortfall(input: {
  allocatedMb: number;
  availableBytes: number | null;
  totalMb: number;
}): LaunchMemoryShortfall | null {
  const shortfall = memoryShortfall(input);
  if (!shortfall) return null;

  const limitMb = maxMemoryMb(input.totalMb);
  return {
    ...shortfall,
    totalMb: input.totalMb,
    lowFree: shortfall.availableMb < MEMORY_MIN_MB,
    fitMb:
      input.totalMb > 0 && shortfall.allocatedMb > limitMb ? limitMb : null,
  };
}
