import { describe, expect, it } from "vitest";
import { Provider } from "@/types/ModManager";
import {
  displayTitle,
  installedVersionLabel,
  versionChange,
  versionToken,
} from "./titles";

describe("displayTitle", () => {
  it.each([
    ["TerraBlender (NeoForge)", "TerraBlender"],
    ["Cloth Config API (Fabric/Forge/NeoForge)", "Cloth Config API"],
    ["Entity Culling Fabric/Forge", "Entity Culling"],
    ["[1.21.1] SecurityCraft", "SecurityCraft"],
    ["Jade [Fabric & NeoForge 1.21.1]", "Jade"],
    ["Balm - NeoForge", "Balm"],
    ["Sodium (1.21.x)", "Sodium"],
  ])("drops the loader tag from %s", (title, expected) => {
    expect(displayTitle(title)).toBe(expected);
  });

  it.each([
    "Just Enough Items (JEI)",
    "Kotlin for Forge",
    "Create Fabric",
    "Forgified Fabric API",
    "Fabric API",
    "Applied Energistics 2",
    "AE2 Growth Accelerators",
  ])("leaves %s alone", (title) => {
    expect(displayTitle(title)).toBe(title);
  });

  it("never blanks a title that is nothing but a tag", () => {
    expect(displayTitle("(NeoForge)")).toBe("(NeoForge)");
  });
});

describe("versionToken", () => {
  it.each([
    ["TerraBlender-neoforge-1.21.1-4.1.0.8.jar", "4.1.0.8"],
    ["ironchest-1.21-neoforge-16.0.7.jar", "16.0.7"],
    ["sodium-neoforge-0.6.0+mc1.21.1.jar", "0.6.0"],
    ["entityculling-neoforge-1.11.2-mc1.21.1.jar", "1.11.2"],
    ["[1.21.1] SecurityCraft v1.10.2.1.jar", "1.10.2.1"],
    ["AGA Neo1.21.1 2.2.0.jar", "2.2.0"],
    ["lostcitiesautoloader-1.0.1-1.21.1.jar.disabled", "1.0.1"],
    ["indium-1.0.30+mc1.20.4.jar", "1.0.30"],
    ["2.1.0-fabric+mc1.20.1", "2.1.0"],
    ["BetterEnd 21.0.11", "21.0.11"],
    ["mc1.21.1-0.11.4-fabric", "0.11.4"],
  ])("reads the mod version from %s", (fileName, expected) => {
    expect(versionToken(fileName, "1.21.1")).toBe(expected);
  });

  it("finds nothing when the name only carries the game version", () => {
    expect(versionToken("jei-1.21.1.jar", "1.21.1")).toBeNull();
    expect(versionToken("resources.zip", "1.21.1")).toBeNull();
  });
});

describe("installedVersionLabel", () => {
  const files = (filename: string) => [
    { filename, size: 1, url: "", sha1: "", isServer: true },
  ];

  it("prefers the file name and falls back to local metadata", () => {
    expect(
      installedVersionLabel(
        {
          provider: Provider.LOCAL,
          version: { id: "3.2.1", dependencies: [], files: files("mymod.jar") },
        },
        "1.21.1",
      ),
    ).toBe("3.2.1");
  });

  it("does not read a catalog file id as a version", () => {
    expect(
      installedVersionLabel(
        {
          provider: Provider.CURSEFORGE,
          version: { id: "5491156", dependencies: [], files: files("x.jar") },
        },
        "1.21.1",
      ),
    ).toBeNull();
  });
});

describe("versionChange", () => {
  const mod = (filename: string) => ({
    provider: Provider.MODRINTH,
    version: {
      id: "v1",
      dependencies: [],
      files: [{ filename, size: 1, url: "", sha1: "", isServer: true }],
    },
  });

  it("keeps only the numbers of both versions", () => {
    expect(
      versionChange(mod("appleskin-fabric-mc1.21.1-2.5.0.jar"), "2.5.2+mc1.21.1", "1.21.1"),
    ).toEqual({ from: "2.5.0", to: "2.5.2" });
    expect(
      versionChange(mod("lithium-fabric-mc1.21.1-0.11.2.jar"), "mc1.21.1-0.11.4-fabric", "1.21.1"),
    ).toEqual({ from: "0.11.2", to: "0.11.4" });
  });

  it("keeps the release tag when the numbers alone are equal", () => {
    expect(
      versionChange(mod("continuity-3.0.0-beta.3+1.21.1.jar"), "3.0.0+1.21.1", "1.21.1"),
    ).toEqual({ from: "3.0.0-beta.3", to: "3.0.0" });
  });

  it("shows the version as is when it has no numbers", () => {
    expect(versionChange(mod("mymod.jar"), "Release B", "1.21.1")).toEqual({
      from: null,
      to: "Release B",
    });
  });
});
