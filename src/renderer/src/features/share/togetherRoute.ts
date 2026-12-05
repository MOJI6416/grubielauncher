import { navigate } from "@renderer/navigation/navigate";

export function openPlayTogether() {
  navigate({ name: "people", section: "together" });
}
