import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps custom font sizes next to text colors", () => {
    expect(cn("text-body", "text-warning")).toBe("text-body text-warning");
    expect(cn("text-2xs text-muted-foreground", "text-faint")).toBe("text-2xs text-faint");
  });

  it("lets a later font size replace a custom one", () => {
    expect(cn("text-body", "text-xs")).toBe("text-xs");
    expect(cn("text-sm", "text-3xs")).toBe("text-3xs");
  });
});
