import { describe, expect, it, vi } from "vitest";
import { LaunchWatch, launchStallHint } from "./launchWatch";
import type { JournalSpan } from "./journal";

function fakeSpan() {
  const calls: Array<{ kind: string; name?: string; data?: any }> = [];
  const span: JournalSpan = {
    id: "span01",
    step: (name, data) => calls.push({ kind: "step", name, data }),
    warn: (name, data) => calls.push({ kind: "warn", name, data }),
    ok: (data) => calls.push({ kind: "ok", data }),
    fail: (error, data) =>
      calls.push({ kind: "fail", name: (error as Error).message, data }),
  };
  return { span, calls };
}

describe("LaunchWatch", () => {
  it("reports a silent process and then a stall with the output tail", () => {
    const { span, calls } = fakeSpan();
    let now = 0;
    const onStall = vi.fn();
    const watch = new LaunchWatch({
      span,
      isAlive: () => true,
      onStall,
      now: () => now,
      tickMs: 0,
    });

    watch.spawned(4242);
    now = 50_000;
    watch.check();
    expect(calls.map((call) => call.name)).toContain(
      "no output from the game process yet",
    );

    watch.line("err", "[authlib-injector] [INFO] Fetching metadata");
    now = 200_000;
    watch.check();

    expect(onStall).toHaveBeenCalledTimes(1);
    expect(onStall.mock.calls[0][0]).toMatchObject({
      alive: true,
      errLines: 1,
      tail: ["[authlib-injector] [INFO] Fetching metadata"],
    });

    watch.check();
    expect(onStall).toHaveBeenCalledTimes(1);
  });

  it("does not report a stall while output keeps flowing", () => {
    const { span } = fakeSpan();
    let now = 0;
    const onStall = vi.fn();
    const watch = new LaunchWatch({
      span,
      isAlive: () => true,
      onStall,
      now: () => now,
      tickMs: 0,
    });

    watch.spawned(1);
    for (now = 1000; now <= 300_000; now += 20_000) {
      watch.line("out", "Loading mods");
      watch.check();
    }

    expect(onStall).not.toHaveBeenCalled();
  });

  it("stops watching once the game is ready and finishes cleanly", () => {
    const { span, calls } = fakeSpan();
    let now = 0;
    const onStall = vi.fn();
    const watch = new LaunchWatch({
      span,
      isAlive: () => true,
      onStall,
      now: () => now,
      tickMs: 0,
    });

    watch.spawned(1);
    watch.line("out", "Setting user: Steve");
    watch.ready("Setting user");
    now = 500_000;
    watch.check();
    watch.exited(0, null, false);

    expect(onStall).not.toHaveBeenCalled();
    expect(calls.at(-1)).toMatchObject({ kind: "ok", data: { ready: true } });
  });

  it("keeps the output tail when the game exits with code 0", () => {
    const { span, calls } = fakeSpan();
    const watch = new LaunchWatch({
      span,
      isAlive: () => false,
      now: () => 0,
      tickMs: 0,
    });

    watch.spawned(1);
    watch.line("out", "Starting up SoundSystem...");
    watch.ready("Starting up SoundSystem");
    watch.line("err", "java.io.FileNotFoundException: http://s3.amazonaws.com/MinecraftResources/");
    watch.exited(0, null, false);

    expect(calls.at(-1)).toMatchObject({
      kind: "ok",
      data: {
        tail: [
          "Starting up SoundSystem...",
          "java.io.FileNotFoundException: http://s3.amazonaws.com/MinecraftResources/",
        ],
      },
    });
  });

  it("reports the first output after a stall once", () => {
    const { span, calls } = fakeSpan();
    let now = 0;
    const onStall = vi.fn();
    const onResume = vi.fn();
    const watch = new LaunchWatch({
      span,
      isAlive: () => true,
      onStall,
      onResume,
      now: () => now,
      tickMs: 0,
    });

    watch.spawned(1);
    watch.line("out", "Loading");
    expect(onResume).not.toHaveBeenCalled();

    now = 170_000;
    watch.check();
    expect(onStall).toHaveBeenCalledTimes(1);

    now = 175_000;
    watch.line("out", "Setting user: DANIK");
    watch.line("out", "Backend library: LWJGL");
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(calls).toContainEqual(
      expect.objectContaining({
        kind: "step",
        name: "output after the stall",
        data: expect.objectContaining({ afterMs: 175_000, quietMs: 175_000 }),
      }),
    );
  });

  it("fails the span with the tail when the game exits before it is ready", () => {
    const { span, calls } = fakeSpan();
    const watch = new LaunchWatch({
      span,
      isAlive: () => false,
      now: () => 0,
      tickMs: 0,
    });

    watch.spawned(1);
    watch.line("err", "Error: could not find or load main class");
    watch.exited(1, null, false);

    const failure = calls.find((call) => call.kind === "fail");
    expect(failure?.name).toBe(
      "Game exited with code 1 before it finished starting",
    );
    expect(failure?.data.tail).toEqual([
      "Error: could not find or load main class",
    ]);
  });
});

describe("launchStallHint", () => {
  const stall = (outLines: number, tail: string[]) => ({
    afterMs: 150_000,
    alive: true,
    outLines,
    errLines: tail.length,
    quietMs: 150_000,
    tail,
  });

  it("points at sign-in when authlib-injector is the last thing the game said", () => {
    expect(
      launchStallHint(
        stall(0, [
          "[authlib-injector] [INFO] Version: 1.2.8",
          "[authlib-injector] [INFO] Authentication server: https://grubielauncher.com",
        ]),
      ),
    ).toBe("auth");
  });

  it("points at FoxLoader downloads when its last line is a loaded library", () => {
    expect(
      launchStallHint(
        stall(13, [
          "[authlib-injector] [INFO] Version: 1.2.8",
          "[16:45:16] [STDOUT ] Loaded io.github.llamalad7:mixinextras-common:0.5.5 -> C:\\Users\\Rjufhl\\AppData\\Roaming\\.grubielauncher\\minecraft\\libraries\\io\\github\\llamalad7\\mixinextras-common\\0.5.5\\mixinextras-common-0.5.5.jar",
        ]),
        { memoryShort: true },
      ),
    ).toBe("dependencies");
  });

  it("does not take other Loaded lines for a FoxLoader download", () => {
    expect(
      launchStallHint(stall(40, ["[main/INFO]: Loaded 312 recipes"])),
    ).toBeUndefined();
  });

  it("blames memory when less was free than the game got at launch", () => {
    expect(
      launchStallHint(stall(0, []), { memoryShort: true }),
    ).toBe("memory");
    expect(
      launchStallHint(stall(25, ["[Render thread/INFO]: Reloading ResourceManager"]), {
        memoryShort: true,
      }),
    ).toBe("memory");
  });

  it("keeps the sign-in hint ahead of memory", () => {
    expect(
      launchStallHint(
        stall(0, ["[authlib-injector] [INFO] Fetching metadata"]),
        { memoryShort: true },
      ),
    ).toBe("auth");
  });

  it("gives no hint once Minecraft itself has written output", () => {
    expect(
      launchStallHint(
        stall(12, ["[authlib-injector] [INFO] Version: 1.2.8"]),
      ),
    ).toBeUndefined();
    expect(launchStallHint(stall(0, []))).toBeUndefined();
  });
});
