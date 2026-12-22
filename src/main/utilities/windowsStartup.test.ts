import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const system = vi.hoisted(() => ({
  execFile: vi.fn(),
  launchItems: [] as { name: string; path: string; args: string[] }[],
}));

vi.mock("electron", () => ({
  app: {
    isPackaged: true,
    getVersion: () => "2.0.6",
    getLoginItemSettings: () => ({ launchItems: system.launchItems }),
    setLoginItemSettings: vi.fn(),
  },
}));

vi.mock("child_process", () => ({ execFile: system.execFile }));

vi.mock("./portable", () => ({ isPortable: () => false }));

import {
  isRegistryPathOf,
  recoverWindowsStartup,
  registeredExecutables,
  sameWindowsExecutable,
  selectInstalledLauncher,
} from "./windowsStartup";
import { UpdateAttempt } from "./updateLoopGuard";

const now = 1_800_000_000_000;
const unpacked = {
  exe: "C:\\Projects\\launcher\\dist\\win-unpacked\\Grubie Launcher.exe",
  version: "2.0.5",
};
const installed = {
  exe: "C:\\Users\\Player\\AppData\\Local\\Programs\\grubie-launcher\\Grubie Launcher.exe",
  version: "2.0.6.0",
};
const attempt: UpdateAttempt = {
  from: unpacked.version,
  target: "2.0.6",
  exe: unpacked.exe,
  at: now - 60_000,
};

describe("installed launcher recovery", () => {
  it("redirects the old unpacked autostart copy to the installed update", () => {
    expect(
      selectInstalledLauncher([installed], unpacked, true, attempt, now),
    ).toEqual(installed);
  });

  it("migrates a hidden start even when the installed version is equal", () => {
    expect(
      selectInstalledLauncher(
        [installed],
        { ...unpacked, version: "2.0.6" },
        true,
        null,
        now,
      ),
    ).toEqual(installed);
  });

  it("preserves a manually opened equal-version development package", () => {
    expect(
      selectInstalledLauncher(
        [installed],
        { ...unpacked, version: "2.0.6" },
        false,
        null,
        now,
      ),
    ).toBeUndefined();
  });

  it("finds the installed update for a manual launch caught in a loop", () => {
    expect(
      selectInstalledLauncher([installed], unpacked, false, attempt, now),
    ).toEqual(installed);
  });

  it("never downgrades or forwards a loop to another old copy", () => {
    expect(
      selectInstalledLauncher(
        [{ ...installed, version: "2.0.4" }],
        unpacked,
        true,
        null,
        now,
      ),
    ).toBeUndefined();
    expect(
      selectInstalledLauncher(
        [{ ...installed, version: "2.0.5" }],
        unpacked,
        true,
        attempt,
        now,
      ),
    ).toBeUndefined();
  });

  it("selects the newest valid registered copy and ignores unrelated paths", () => {
    expect(
      selectInstalledLauncher(
        [
          { ...installed, version: "2.0.10.0" },
          installed,
          { exe: "C:\\malformed\\other.exe", version: "9.0.0" },
          { ...installed, exe: "Grubie Launcher.exe", version: "9.0.0" },
          { ...installed, version: "unknown" },
        ],
        unpacked,
        true,
        null,
        now,
      )?.version,
    ).toBe("2.0.10.0");
  });

  it("does not relaunch the same file with different path casing or separators", () => {
    expect(
      sameWindowsExecutable(
        installed.exe.toUpperCase().replaceAll("\\", "/"),
        installed.exe,
      ),
    ).toBe(true);
    expect(
      selectInstalledLauncher(
        [installed],
        { ...installed, exe: installed.exe.toUpperCase() },
        true,
        attempt,
        now,
      ),
    ).toBeUndefined();
  });
});

function registryAnswer(exe: string): string {
  const folder = exe.slice(0, exe.lastIndexOf("\\"));
  return [
    "",
    "HKEY_CURRENT_USER\\Software\\Uninstall\\0411e992",
    `    UninstallString    REG_SZ    "${folder}\\Uninstall Grubie Launcher.exe" /currentuser`,
    `    DisplayIcon    REG_SZ    ${exe},0`,
    "",
    "End of search: 2 match(es) found.",
    "",
  ].join("\r\n");
}

describe("registry lookup", () => {
  it("reads only the launcher's own executable", () => {
    expect(registeredExecutables(registryAnswer(installed.exe))).toEqual([
      installed.exe,
    ]);
    expect(registeredExecutables("\r\nEnd of search: 0 match(es) found.")).toEqual(
      [],
    );
  });

  it("matches a folder whose letters the console code page garbled", () => {
    const exe = "C:\\Users\\Іван (1)\\Programs\\Grubie Launcher.exe";

    expect(
      isRegistryPathOf(
        "C:\\Users\\?¢ ­ (1)\\Programs\\grubie launcher.exe",
        exe,
      ),
    ).toBe(true);
    expect(
      isRegistryPathOf("C:\\Users\\a\\b (1)\\Programs\\Grubie Launcher.exe", exe),
    ).toBe(false);
    expect(isRegistryPathOf("D:\\Games\\Grubie Launcher.exe", exe)).toBe(false);
  });
});

describe("start of an installed launcher", () => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const execPath = process.execPath;
  const programs = () =>
    system.execFile.mock.calls.map(([file]) => String(file).split("\\").at(-1));

  function answerWith(registry: string[]) {
    system.execFile.mockImplementation((file, args, _options, done) => {
      if (!String(file).endsWith("reg.exe")) {
        done(new Error("powershell is not available"), "", "");
        return;
      }
      const output = registry[system.execFile.mock.calls.length - 1] ?? "";
      expect(args[0]).toBe("query");
      if (output) done(null, output, "");
      else done(Object.assign(new Error("none"), { code: 1 }), "", "");
    });
  }

  beforeEach(() => {
    Object.defineProperty(process, "platform", { value: "win32" });
    process.execPath = installed.exe;
    system.launchItems = [];
    system.execFile.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    Object.defineProperty(process, "platform", platform);
    process.execPath = execPath;
    vi.restoreAllMocks();
  });

  const start = () => recoverWindowsStartup({ hidden: false, attempt: null });

  it("does not start PowerShell when only this copy is installed", async () => {
    system.launchItems = [
      { name: "com.grubielauncher", path: installed.exe, args: ["--hidden"] },
    ];
    answerWith([registryAnswer(installed.exe)]);

    await expect(start()).resolves.toBe(false);
    expect(programs()).toEqual(["reg.exe", "reg.exe", "reg.exe"]);
  });

  it("looks closer when another copy is registered", async () => {
    answerWith([
      registryAnswer(installed.exe),
      registryAnswer("D:\\Games\\Grubie Launcher.exe"),
    ]);

    await start();
    expect(programs()).toContain("powershell.exe");
  });

  it("looks closer when the login item starts another file", async () => {
    system.launchItems = [
      { name: "com.grubielauncher", path: unpacked.exe, args: ["--hidden"] },
    ];
    answerWith([registryAnswer(installed.exe)]);

    await start();
    expect(programs()).toEqual(["powershell.exe"]);
  });

  it("looks closer when the registry cannot be read", async () => {
    system.execFile.mockImplementation((_file, _args, _options, done) =>
      done(Object.assign(new Error("denied"), { code: 1 }), "", "denied"),
    );

    await start();
    expect(programs()).toContain("powershell.exe");
  });
});
