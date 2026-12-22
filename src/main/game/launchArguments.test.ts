import { describe, expect, it } from "vitest";
import { fillLaunchArgument } from "./launchArguments";

describe("fillLaunchArgument", () => {
  it("keeps dollar signs of an instance name in the path", () => {
    const folder = "C:\\Games\\versions\\Cash $$ & $& $1 $' $`";

    expect(
      fillLaunchArgument("-Djava.library.path=${natives_directory}", {
        natives_directory: folder,
      }),
    ).toBe(`-Djava.library.path=${folder}`);
  });

  it("fills every placeholder, repeated ones too", () => {
    expect(
      fillLaunchArgument("${a}${separator}${b}${separator}${a}", {
        a: "one",
        b: "two",
        separator: ";",
      }),
    ).toBe("one;two;one");
  });

  it("does not fill placeholders that came from a value", () => {
    expect(
      fillLaunchArgument("${game_directory}", {
        game_directory: "/games/${version_name}",
        version_name: "1.21",
      }),
    ).toBe("/games/${version_name}");
  });

  it("leaves unknown placeholders and plain text alone", () => {
    expect(
      fillLaunchArgument("--path ${quickPlayPath} ${constructor}", {}),
    ).toBe("--path ${quickPlayPath} ${constructor}");
  });
});
