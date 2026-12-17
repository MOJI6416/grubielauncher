import { describe, expect, it } from "vitest";
import {
  BUILT_IN_CRASH_RULES,
  crashPatternKey,
  crashRuleCulpritPattern,
  crashRulePatterns,
  DEFAULT_CRASH_RULE_PRIORITY,
  describeUnsafePattern,
  extractCrashSignature,
  matchCrashRules,
  sanitizeCrashRules,
  selectCrashRule,
} from "./crashRules";

const MAX_PATTERN_LENGTH = 500;

describe("running the patterns somewhere else", () => {
  const rules = [
    {
      id: "one",
      priority: 10,
      pattern: "boom",
      culpritPattern: "Mod '([^']+)'",
      messages: { en: "e", ru: "r", uk: "u" },
    },
    {
      id: "two",
      priority: 20,
      allPatterns: ["boom", "crash"],
      flags: "",
      messages: { en: "e", ru: "r", uk: "u" },
    },
    {
      id: "three",
      priority: 30,
      exitCodes: [-1073741819],
      messages: { en: "e", ru: "r", uk: "u" },
    },
  ];

  it("hands out every pattern once, with the flags it runs under", () => {
    expect(crashRulePatterns(rules)).toEqual([
      { pattern: "boom", flags: "i" },
      { pattern: "boom", flags: "" },
      { pattern: "crash", flags: "" },
    ]);
  });

  it("keeps the culprit pattern apart, with its own flags", () => {
    expect(crashRuleCulpritPattern(rules[0])).toEqual({
      pattern: "Mod '([^']+)'",
      flags: "gi",
    });
    expect(crashRuleCulpritPattern(rules[1])).toBeNull();
  });

  it("picks the same rule from verdicts as it does from the text", () => {
    const verdicts = new Map([
      [crashPatternKey("boom", "i"), true],
      [crashPatternKey("boom", ""), true],
      [crashPatternKey("crash", ""), false],
    ]);

    const chosen = selectCrashRule(rules, (pattern, flags) =>
      verdicts.get(crashPatternKey(pattern, flags)) === true,
    );
    expect(chosen?.id).toBe("one");
    expect(matchCrashRules("boom", rules)?.ruleId).toBe("one");
  });

  it("still answers on the exit code when no pattern ran", () => {
    const chosen = selectCrashRule(rules, () => false, -1073741819);
    expect(chosen?.id).toBe("three");
  });
});

describe("matchCrashRules", () => {
  it("detects out of memory", () => {
    const match = matchCrashRules(
      "Caused by: java.lang.OutOfMemoryError: Java heap space",
    );
    expect(match?.ruleId).toBe("out_of_memory");
  });

  it("detects a missing fabric dependency with the culprit mod", () => {
    const match = matchCrashRules(
      "Mod 'Sodium Extra' (sodium-extra) 0.5.4 requires any version of sodium, which is missing!",
    );
    expect(match?.ruleId).toBe("fabric_missing_dep");
    expect(match?.culprits).toContain("Sodium Extra");
  });

  it("detects a corrupted jar and names the broken file", () => {
    const match = matchCrashRules(
      "Error: Invalid or corrupt jarfile C:\\Users\\me\\.grubielauncher\\mods\\sodium-fabric-0.5.8.jar",
    );
    expect(match?.ruleId).toBe("corrupted_files");
    expect(match?.culprits).toContain("sodium-fabric-0.5.8.jar");
  });

  it("calls a missing game library class corrupted files, not a missing mod class", () => {
    expect(
      matchCrashRules("java.lang.NoClassDefFoundError: org/lwjgl/opengl/GL11")
        ?.ruleId,
    ).toBe("corrupted_files");
    expect(
      matchCrashRules("java.lang.NoClassDefFoundError: net/foo/Bar"),
    ).toBeNull();
  });

  it("detects incompatible mods with the culprit mod", () => {
    const match = matchCrashRules(
      "net.fabricmc.loader.impl.discovery.ModResolutionException: Mod 'Some Mod' (somemod) is incompatible with mod 'Other'",
    );
    expect(match?.ruleId).toBe("mod_resolution");
    expect(match?.culprits).toContain("Some Mod");
  });

  it("detects mixin failures with the culprit mod", () => {
    const match = matchCrashRules(
      "org.spongepowered.asm.mixin.throwables.MixinApplyError: Mixin [iris.mixins.json] from mod iris failed",
    );
    expect(match?.ruleId).toBe("mixin_error");
    expect(match?.culprits).toContain("iris");
  });

  it("detects graphics driver problems", () => {
    const match = matchCrashRules(
      "GLFW error 65542: WGL: The driver does not appear to support OpenGL",
    );
    expect(match?.ruleId).toBe("gl_error");
  });

  it("detects ticking entity crashes with the entity type", () => {
    const match = matchCrashRules(
      "Description: Ticking entity\n...\nEntity Type: alexsmobs:grizzly_bear (net.alexsmobs.GrizzlyBear)",
    );
    expect(match?.ruleId).toBe("ticking_entity");
    expect(match?.culprits).toContain("alexsmobs:grizzly_bear");
  });

  it("prefers the OptiFine rule over the generic mixin rule", () => {
    const match = matchCrashRules(
      "Loaded mods: OptiFine_1.20.1_HD_U\norg.spongepowered.asm.mixin.throwables.MixinApplyError: Mixin apply for mod sodium failed",
    );
    expect(match?.ruleId).toBe("optifine_conflict");
  });

  it("detects stack overflow loops", () => {
    expect(matchCrashRules("java.lang.StackOverflowError: null")?.ruleId).toBe(
      "stack_overflow",
    );
  });

  it("detects expired sessions", () => {
    expect(
      matchCrashRules("Disconnected: Invalid session (Try restarting)")?.ruleId,
    ).toBe("auth_invalid_session");
  });

  it("points LWJGL 2 display-mode crashes on Linux to xrandr", () => {
    const match = matchCrashRules(
      [
        "java.lang.ExceptionInInitializerError",
        "Caused by: java.lang.ArrayIndexOutOfBoundsException: 0",
        "\tat org.lwjgl.opengl.LinuxDisplay.getAvailableDisplayModes(LinuxDisplay.java:951)",
        "\tOpenGL: ~~ERROR~~ RuntimeException: No OpenGL context found in the current thread.",
      ].join("\n"),
    );
    expect(match?.ruleId).toBe("linux_xrandr_missing");
  });

  it("matches native crashes by exit code when there is no report text", () => {
    const match = matchCrashRules("", undefined, -1073740791);
    expect(match?.ruleId).toBe("native_crash");
  });

  it("returns null for unknown crashes", () => {
    expect(matchCrashRules("some perfectly normal log output")).toBeNull();
    expect(matchCrashRules("", undefined, 1)).toBeNull();
  });

  it("prefers earlier (more specific) rules", () => {
    const match = matchCrashRules(
      "java.lang.OutOfMemoryError while loading class java.lang.ClassNotFoundException",
    );
    expect(match?.ruleId).toBe("out_of_memory");
  });

  it("prefers the specific duplicate rule over the generic mixin rule", () => {
    const match = matchCrashRules(
      "MixinApplyError: Mixin apply for mod jei failed\nFound duplicate mods:\n\tMod ID: 'jei'",
    );
    expect(match?.ruleId).toBe("duplicate_mods");
  });

  it("does not let a generic remote rule shadow a specific built-in one", () => {
    const remote = sanitizeCrashRules([
      {
        id: "remote_generic",
        pattern: "Exception",
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    const match = matchCrashRules(
      "DuplicateModsFoundException: Found duplicate mods",
      [...remote, ...BUILT_IN_CRASH_RULES],
    );
    expect(match?.ruleId).toBe("duplicate_mods");
  });

  it("lets a remote rule win when it declares a higher priority", () => {
    const remote = sanitizeCrashRules([
      {
        id: "remote_specific",
        pattern: "Found duplicate mods",
        priority: 500,
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    const match = matchCrashRules(
      "DuplicateModsFoundException: Found duplicate mods",
      [...remote, ...BUILT_IN_CRASH_RULES],
    );
    expect(match?.ruleId).toBe("remote_specific");
  });

  it("keeps the first rule when priorities tie", () => {
    const rules = [
      { id: "first", pattern: "boom", messages: { en: "e", ru: "r", uk: "u" } },
      { id: "second", pattern: "boom", messages: { en: "e", ru: "r", uk: "u" } },
    ];
    expect(matchCrashRules("boom", rules)?.ruleId).toBe("first");
  });
});

describe("extractCrashSignature", () => {
  it("captures the crash description and exception line", () => {
    const signature = extractCrashSignature(
      "Time: 2026-06-17\nDescription: Exception in server tick loop\n\njava.lang.NullPointerException: Cannot invoke method\n\tat net.foo.Bar.tick(Bar.java:42)",
    );
    expect(signature).toContain("Exception in server tick loop");
    expect(signature).toContain("java.lang.NullPointerException");
  });

  it("strips file paths and the OS username", () => {
    const signature = extractCrashSignature(
      "Error: Invalid or corrupt jarfile C:\\Users\\John\\.grubielauncher\\mods\\sodium.jar",
    );
    expect(signature).not.toContain("John");
    expect(signature).not.toContain("Users");
    expect(signature).toContain("sodium.jar");
  });

  it("ignores the ERROR level tag and non-fatal lines, keeping the real exception", () => {
    const log = [
      `[20.06.2026 22:26:46.917] [Render thread/ERROR] [net.minecraftforge.client.gui.overlay.ForgeGui/]: Error rendering overlay 'create:goggle_info'`,
      `[20.06.2026 15:27:07.183] [pool-4-thread-1/WARN] [org.sinytra.connector.transformer.RefmapRemapper/]: Refmap remapper could not find refmap file aaa_particles-fabric-refmap.json`,
      `[20.06.2026 14:10:02.231] [main/ERROR] [mixin/]: Mixin config gamemenuremovegfarb-common.mixins.json does not specify "minVersion" property`,
      `[20.06.2026 15:32:09.206] [Render thread/ERROR]: Reported exception thrown! java.lang.NullPointerException: tick`,
    ].join("\n");
    const signature = extractCrashSignature(log);
    expect(signature).toContain("java.lang.NullPointerException");
    expect(signature).not.toContain("Error rendering overlay");
    expect(signature).not.toContain("minVersion");
    expect(signature).not.toContain("refmap");
  });

  it("falls back to the exit code when the tail has only non-fatal warnings", () => {
    const log = `[14:10:02] [main/ERROR] [mixin/]: Mixin config foo.mixins.json does not specify "minVersion" property`;
    expect(extractCrashSignature(log, 1)).toBe("exit code 1");
  });

  it("falls back to the exit code when there is no log text", () => {
    expect(extractCrashSignature("", 134)).toBe("exit code 134");
  });

  it("returns an empty string when there is nothing to fingerprint", () => {
    expect(extractCrashSignature("")).toBe("");
  });
});

describe("sanitizeCrashRules", () => {
  it("drops malformed rules and broken regexes", () => {
    const rules = sanitizeCrashRules([
      { id: "ok", pattern: "abc", messages: { en: "e", ru: "r", uk: "u" } },
      { id: "broken-regex", pattern: "([", messages: { en: "e", ru: "r", uk: "u" } },
      { id: "no-messages", pattern: "abc" },
      "garbage",
    ]);

    expect(rules.map((rule) => rule.id)).toEqual(["ok"]);
  });

  it("returns empty array for non-arrays", () => {
    expect(sanitizeCrashRules({ not: "array" })).toEqual([]);
  });

  it("clamps a broken remote priority to a usable number", () => {
    const [defaulted, huge, negative] = sanitizeCrashRules([
      { id: "a", pattern: "a", messages: { en: "e", ru: "r", uk: "u" } },
      {
        id: "b",
        pattern: "b",
        priority: Number.POSITIVE_INFINITY,
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "c",
        pattern: "c",
        priority: -50,
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    expect(defaulted.priority).toBe(DEFAULT_CRASH_RULE_PRIORITY);
    expect(huge.priority).toBe(DEFAULT_CRASH_RULE_PRIORITY);
    expect(negative.priority).toBe(0);
  });

  it("validates every regex of a multi-pattern rule", () => {
    const rules = sanitizeCrashRules([
      {
        id: "ok",
        allPatterns: ["abc", "def"],
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "broken",
        allPatterns: ["abc", "(["],
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "not-strings",
        allPatterns: [1],
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    expect(rules.map((rule) => rule.id)).toEqual(["ok"]);
  });
});

describe("describeUnsafePattern", () => {
  it("accepts every pattern the shipped rules carry", () => {
    const shipped = BUILT_IN_CRASH_RULES.flatMap((rule) => [
      ...(rule.pattern ? [rule.pattern] : []),
      ...(rule.allPatterns ?? []),
      ...(rule.culpritPattern ? [rule.culpritPattern] : []),
    ]);

    expect(shipped.length).toBeGreaterThanOrEqual(25);
    for (const pattern of shipped) {
      expect([pattern, describeUnsafePattern(pattern)]).toEqual([
        pattern,
        null,
      ]);
    }
  });

  it("accepts the rules an admin can already save on the dashboard", () => {
    expect(describeUnsafePattern("(\\w+) +at ")).toBeNull();
    expect(describeUnsafePattern("(\\S+) *\\|")).toBeNull();
  });

  it("accepts the shapes real crash rules use", () => {
    expect(describeUnsafePattern("java\\.lang\\.OutOfMemoryError")).toBeNull();
    expect(describeUnsafePattern("Failed to load mod: [\\w.-]+")).toBeNull();
    expect(describeUnsafePattern("(?:Caused by|at)\\s+\\S+")).toBeNull();
    expect(
      describeUnsafePattern("mixin\\.injection\\.\\w+\\s*\\{\\d+\\}"),
    ).toBeNull();
  });

  it("refuses a nested quantifier", () => {
    expect(describeUnsafePattern("(a+)+")).toMatch(/nested/);
    expect(describeUnsafePattern("(\\d*)*b")).toMatch(/nested/);
    expect(describeUnsafePattern("([a-z]+){2,}")).toMatch(/nested/);
  });

  it("refuses the forms a bracket-blind scan lets through", () => {
    expect(describeUnsafePattern("((a+))+")).toMatch(/nested/);
    expect(describeUnsafePattern("(a|a)*b")).toMatch(/alternation/);
  });

  it("does not mistake a group modifier for a quantifier", () => {
    expect(describeUnsafePattern("(?:(?:abc))+")).toBeNull();
    expect(describeUnsafePattern("(?<name>abc)+")).toBeNull();
  });

  it("ignores quantifier characters inside a character class", () => {
    expect(describeUnsafePattern("([*+?])+")).toBeNull();
  });

  it("refuses a pattern longer than the cap", () => {
    expect(describeUnsafePattern("a".repeat(MAX_PATTERN_LENGTH))).toBeNull();
    expect(describeUnsafePattern("a".repeat(MAX_PATTERN_LENGTH + 1))).toMatch(
      /longer than/,
    );
  });

  it("reads a fixed count as that many adjacent copies", () => {
    expect(describeUnsafePattern("(a+){8}b")).toMatch(/chains more than/);
    expect(describeUnsafePattern("(a+){12}b")).toMatch(/chains more than/);
    expect(describeUnsafePattern("(a+){3}")).toMatch(/chains more than/);
    expect(describeUnsafePattern("(.*){3}END")).toMatch(/chains more than/);
    expect(describeUnsafePattern("(a+){2}b")).toMatch(/nothing that has to/);
    expect(describeUnsafePattern("=(a+){2}b")).toBeNull();
    expect(describeUnsafePattern("(\\d{1,3}\\.){3}\\d{1,3}")).toBeNull();
    expect(describeUnsafePattern("(ab){3}c")).toBeNull();
  });

  it("finds a repeated alternation through a bracket and a `{1}`", () => {
    for (const pattern of [
      "((a|aa)){20}x",
      "((a|aa){1}){20}x",
      "(x((a|aa){1})){20}y",
      "((.*|x)){3}END",
      "((?:.*|x){1}){3}END",
    ]) {
      expect([pattern, describeUnsafePattern(pattern)]).toEqual([
        pattern,
        expect.stringMatching(/same text|nested inside a repeated group/),
      ]);
    }

    expect(describeUnsafePattern("(a+|b){3}c")).toMatch(/nested inside/);
    expect(describeUnsafePattern("(a+|b){8}c")).toMatch(/nested inside/);
    expect(describeUnsafePattern("((a+|b)){3}c")).toMatch(/nested inside/);
    expect(describeUnsafePattern("((a+|b){1}){3}c")).toMatch(/nested inside/);
    expect(describeUnsafePattern("(a+|b){3,}c")).toMatch(/nested inside/);

    expect(describeUnsafePattern("((a|b)){50}x")).toBeNull();
    expect(describeUnsafePattern("((?:Caused by|at)){2}\\s+\\S+")).toBeNull();
    expect(describeUnsafePattern("((Exception|Error))")).toBeNull();
    expect(describeUnsafePattern("(forge|fabric|quilt)")).toBeNull();
  });

  it("does not let `{1}` launder a repetition out of the chain", () => {
    expect(describeUnsafePattern("((.*){1}){3}END")).toMatch(/chains more than/);
    expect(describeUnsafePattern("(?:(?:.*){1}){3}END")).toMatch(
      /chains more than/,
    );
    expect(describeUnsafePattern("((\\w*){1}){3}QQQ")).toMatch(
      /chains more than/,
    );
    expect(describeUnsafePattern("((a+){1}){2}b")).toMatch(
      /nothing that has to/,
    );
    expect(describeUnsafePattern("((a+){01}){2}b")).toMatch(
      /nothing that has to/,
    );
    expect(describeUnsafePattern("((.*){1})((.*){1})((.*){1})END")).toMatch(
      /chains more than/,
    );
    expect(describeUnsafePattern("(a+){1}")).toBeNull();
    expect(describeUnsafePattern("(?:x){1}y")).toBeNull();
    expect(describeUnsafePattern("(ab){1}c")).toBeNull();
    expect(describeUnsafePattern("((mod )?){1}[\\w-]+")).toBeNull();
  });

  it("refuses a pattern whose expansion hits the ceiling", () => {
    expect(
      describeUnsafePattern("((((((x?){3}){3}){3}){3}){3}){3}(a+){3}b"),
    ).toMatch(/chains more than/);
    expect(
      describeUnsafePattern("(((((((x?){3}){3}){3}){3}){3}){3}){3}(a+){3}b"),
    ).toMatch(/deeper than the check can expand/);
    expect(
      describeUnsafePattern("((((((((?!q)){3}){3}){3}){3}){3}){3}){3}(a+){3}b"),
    ).toMatch(/deeper than the check can expand/);
    expect(
      describeUnsafePattern("(((((((x?){3}){3}){3}){3}){3}){3}){3}"),
    ).toMatch(/deeper than the check can expand/);
    expect(describeUnsafePattern("((((a){9}){9}){9}){9}")).toBeNull();
    expect(describeUnsafePattern("(((((a){9}){9}){9}){9}){9}")).toBeNull();
  });

  it("refuses a repeated alternation whose branches overlap", () => {
    expect(describeUnsafePattern("(a|aa){50}x")).toMatch(/same text/);
    expect(describeUnsafePattern("(?:a|aa){30}x")).toMatch(/same text/);
    expect(describeUnsafePattern("(\\w|\\w\\w){40}X")).toMatch(/same text/);
    expect(describeUnsafePattern("(a|){5}x")).toMatch(/same text/);
    expect(describeUnsafePattern("(a|b){50}x")).toBeNull();
    expect(describeUnsafePattern("(?:Caused by|at){2}\\s+\\S+")).toBeNull();
    expect(describeUnsafePattern("(a|aa)*x")).toMatch(/alternation/);
  });

  it("counts a repetition with a large upper bound as unbounded", () => {
    expect(describeUnsafePattern("\\w{1,128}\\w{1,128}X")).toMatch(
      /nothing that has to/,
    );
    expect(describeUnsafePattern("\\w{1,400}\\w{1,400}X")).toMatch(
      /nothing that has to/,
    );
    expect(describeUnsafePattern("a{1,10000}a{1,10000}b")).toMatch(
      /nothing that has to/,
    );
    expect(describeUnsafePattern("[\\s\\S]{1,10000}x{1,10000}END")).toMatch(
      /nothing that has to/,
    );
    expect(describeUnsafePattern("\\w{1,1000}\\w{1,1000}\\w{1,1000}X")).toMatch(
      /chains more than/,
    );
    expect(describeUnsafePattern("\\w{1,127}\\w{1,127}X")).toBeNull();
    expect(describeUnsafePattern("a{1,3}a{1,3}b")).toBeNull();
    expect(describeUnsafePattern("\\w{1,200}X")).toBeNull();
    expect(describeUnsafePattern("=\\w{1,200}\\w{1,200}X")).toBeNull();
  });

  it("refuses a chain of bounded repetitions by the product of their bounds", () => {
    expect(describeUnsafePattern("\\w{1,127}\\w{1,127}\\w{1,127}X")).toMatch(
      /multiply past/,
    );
    expect(
      describeUnsafePattern("\\w{1,127}\\w{1,127}\\w{1,127}\\w{1,127}X"),
    ).toMatch(/multiply past/);
    expect(describeUnsafePattern(`${"\\w{1,60}".repeat(4)}X`)).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern(`${"\\w{1,20}".repeat(6)}X`)).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern(`${"\\w{1,10}".repeat(10)}X`)).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern(`${"\\w{1,5}".repeat(20)}X`)).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern(`${"\\w{1,3}".repeat(30)}X`)).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern("(\\w{1,100}){9}X")).toMatch(/multiply past/);
    expect(describeUnsafePattern(`a${"\\w{1,20}".repeat(6)}X`)).toMatch(
      /multiply past/,
    );
  });

  it("cuts the product at the largest one the shipped shapes need", () => {
    expect(describeUnsafePattern("\\w{1,3}\\w{1,43}\\w{1,127}X")).toBeNull();
    expect(describeUnsafePattern("\\w{1,4}\\w{1,64}\\w{1,64}X")).toBeNull();
    expect(describeUnsafePattern("\\w{1,5}\\w{1,29}\\w{1,113}X")).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern("\\w{1,64}\\w{1,64}\\w{1,5}X")).toMatch(
      /multiply past/,
    );
    expect(describeUnsafePattern("\\w{1,127}\\w{1,127}X")).toBeNull();
    expect(describeUnsafePattern("=\\w*\\w*END")).toBeNull();
    expect(describeUnsafePattern("\\s+\\S*?([^\\s/\\\\:]+\\.jar)")).toBeNull();
    expect(describeUnsafePattern("(mod )?[\\w-]+")).toBeNull();
    expect(describeUnsafePattern(`=${"\\w{0,1}".repeat(30)}\\w+END`)).toBeNull();
    expect(describeUnsafePattern(`=${"\\w{5}".repeat(30)}\\w+END`)).toBeNull();
    expect(describeUnsafePattern("(\\d{1,3}\\.){3}\\d{1,3}")).toBeNull();
  });

  it("answers both spellings of one chain identically", () => {
    const written = describeUnsafePattern("\\w{1,100}\\w{1,100}\\w{1,100}X");
    expect(written).toMatch(/multiply past/);
    expect(describeUnsafePattern("(\\w{1,100}){3}X")).toBe(written);
    expect(describeUnsafePattern("((\\w{1,100}){1}){3}X")).toBe(written);
    expect(describeUnsafePattern("(?:\\w{1,100}){3}X")).toBe(written);
  });

  it("refuses a pair over a set that runs past the newline, gate or no gate", () => {
    expect(describeUnsafePattern("^[\\s\\S]*[\\s\\S]*END")).toMatch(
      /past the newline with another/,
    );
    expect(describeUnsafePattern("=[\\s\\S]*[\\s\\S]*END")).toMatch(
      /past the newline with another/,
    );
    expect(describeUnsafePattern("END[\\w\\W]*[\\w\\W]*x")).toMatch(
      /past the newline with another/,
    );
    expect(describeUnsafePattern("^[\\s\\S]*END")).toBeNull();
    expect(describeUnsafePattern("END[\\w\\W]*")).toBeNull();
    expect(describeUnsafePattern("Mod '([^']+)'")).toBeNull();
    expect(describeUnsafePattern("^.*.*END")).toBeNull();
  });

  it("does not let a nested count cost more than the pattern", () => {
    const nested = `${"(".repeat(7)}a+${"){9}".repeat(7)}b`;
    expect(nested.length).toBeLessThan(MAX_PATTERN_LENGTH);
    const started = Date.now();
    expect(describeUnsafePattern(nested)).not.toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("refuses a chain of adjacent quantifiers", () => {
    expect(describeUnsafePattern("a*a*a*a*a*a*a*a*b")).toMatch(/chains/);
    expect(describeUnsafePattern(`${"a*".repeat(12)}b`)).toMatch(/chains/);
    expect(describeUnsafePattern(`${".*".repeat(10)}END`)).toMatch(/chains/);
    expect(describeUnsafePattern(`${"\\w*".repeat(10)};`)).toMatch(/chains/);
    expect(describeUnsafePattern(`${"[a-z]*".repeat(8)};`)).toMatch(/chains/);
    expect(describeUnsafePattern(`${"\\s*".repeat(10)}X`)).toMatch(/chains/);
  });

  it("sees through groups that only wrap a chain", () => {
    expect(describeUnsafePattern(`${"(a)*".repeat(8)}b`)).toMatch(/chains/);
    expect(describeUnsafePattern("(a*)(a*)(a*)b")).toMatch(/chains/);
  });

  it("counts a chain across backreferences and plain atoms", () => {
    expect(describeUnsafePattern(`${"(a)\\1*".repeat(10)}b`)).toMatch(/chains/);
    expect(describeUnsafePattern("a\\1*a\\1*a\\1*b")).toMatch(/chains/);
  });

  it("does not count quantifiers whose characters cannot overlap", () => {
    expect(describeUnsafePattern("Mod ID: '?([\\w-]+)'?")).toBeNull();
    expect(describeUnsafePattern("\\s+\\S*?([^\\s/\\\\:]+\\.jar)")).toBeNull();
    expect(describeUnsafePattern("\\d+\\.\\d+\\.\\d+")).toBeNull();
    expect(describeUnsafePattern("a*b*c*d")).toBeNull();
  });

  it("does not count a bounded quantifier towards the run", () => {
    expect(describeUnsafePattern("(mod )?[\\w-]+")).toBeNull();
    expect(describeUnsafePattern("Mod ID: '?([\\w-]+)'?")).toBeNull();
    expect(describeUnsafePattern("=\\w{0,1}\\w+END")).toBeNull();
    expect(describeUnsafePattern("a{1,3}a{1,3}b")).toBeNull();
    expect(describeUnsafePattern("a{2,}a{2,}b")).toMatch(/chains/);
  });

  it("allows the two adjacent quantifiers real rules use", () => {
    expect(describeUnsafePattern("=a*a*b")).toBeNull();
    expect(describeUnsafePattern("=a*a*a*b")).toMatch(/chains/);
  });

  it("refuses two adjacent quantifiers over sets that match almost anything", () => {
    expect(describeUnsafePattern(".*.*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[\\w\\W]*[\\w\\W]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[\\s\\S]*[\\s\\S]*END")).toMatch(/chains/);
    expect(describeUnsafePattern(".*[\\w\\W]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[^a]*[^a]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("(.)*(.)*END")).toMatch(/chains/);
  });

  it("leaves a single wide quantifier alone", () => {
    expect(describeUnsafePattern(".*END")).toBeNull();
    expect(describeUnsafePattern("\\S*END")).toBeNull();
    expect(describeUnsafePattern("RegionFile .* corrupt")).toBeNull();
    expect(
      describeUnsafePattern(
        "\\[(\\d{2}):(\\d{2}):(\\d{2})\\] \\[([^\\]]+)\\]: (.*)",
      ),
    ).toBeNull();
  });

  it("refuses a lone repetition that nothing stops", () => {
    expect(describeUnsafePattern("[\\w\\W]*END")).toMatch(/past the newline/);
    expect(describeUnsafePattern("[\\s\\S]*END")).toMatch(/past the newline/);
    expect(describeUnsafePattern("[^a]*END")).toMatch(/past the newline/);
    expect(describeUnsafePattern("\\W*END")).toMatch(/past the newline/);
    expect(describeUnsafePattern("[\\w\\s]*END")).toMatch(/past the newline/);
    expect(describeUnsafePattern("[\\x00-\\uffff]*END")).toMatch(
      /past the newline/,
    );
  });

  it("allows a repetition nothing stops behind a gate", () => {
    expect(describeUnsafePattern("Mod '([^']+)'")).toBeNull();
    expect(describeUnsafePattern("\\[([^\\]]+)\\]")).toBeNull();
    expect(describeUnsafePattern("END[\\w\\W]*")).toBeNull();
    expect(describeUnsafePattern("^[\\w\\W]*END")).toBeNull();
  });

  it("does not call a quantifier wide when it stops at whitespace", () => {
    expect(
      describeUnsafePattern(
        "(?:corrupt jarfile|opening zip file)\\s+\\S*?([^\\s/\\\\:]+\\.jar)",
      ),
    ).toBeNull();
    expect(
      describeUnsafePattern(
        "which is missing|Unmet dependency listing|requires (any )?version .* of (mod )?[\\w-]+",
      ),
    ).toBeNull();
    expect(describeUnsafePattern("(\\d{1,3}\\.){3}\\d{1,3}")).toBeNull();
  });

  it("breaks a chain at an alternation instead of guessing a branch", () => {
    expect(describeUnsafePattern("(?:Caused by|at)\\s+\\S+")).toBeNull();
  });

  it("refuses an alternation nested deeper than the repeated group", () => {
    expect(describeUnsafePattern("((a|a))*b")).toMatch(/alternation/);
    expect(describeUnsafePattern("(?:(a|a))*b")).toMatch(/alternation/);
    expect(describeUnsafePattern("((?:a|a))*b")).toMatch(/alternation/);
    expect(describeUnsafePattern("(((a|a)))*b")).toMatch(/alternation/);
    expect(describeUnsafePattern("((a|a))+b")).toMatch(/alternation/);
    expect(describeUnsafePattern("((a|a)){2,}b")).toMatch(/alternation/);
    expect(describeUnsafePattern("((a|.))*b")).toMatch(/alternation/);
    expect(describeUnsafePattern("((\\d|\\w))*!")).toMatch(/alternation/);
    expect(describeUnsafePattern("((a|a)|(a))*b")).toMatch(/alternation/);
  });

  it("refuses a wide pair written as a positive set or a range", () => {
    expect(describeUnsafePattern("[ -~]*[ -~]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[\\w\\s]*[\\w\\s]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[\\x00-\\uffff]*[\\x00-\\uffff]*END")).toMatch(
      /chains/,
    );
  });

  it("refuses a token-wide pair that can start on any character", () => {
    expect(describeUnsafePattern("\\S*\\S*END")).toMatch(/chains/);
    expect(describeUnsafePattern("(\\w)*(\\w)*b")).toMatch(/chains/);
    expect(describeUnsafePattern(".*\\S*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\w*\\w*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[\\w-]*[\\w-]*END")).toMatch(/chains/);
  });

  it("allows a token-wide pair behind a gate that must match", () => {
    expect(
      describeUnsafePattern(
        "(?:corrupt jarfile|opening zip file)\\s+\\S*?([^\\s/\\\\:]+\\.jar)",
      ),
    ).toBeNull();
    expect(describeUnsafePattern("\\s+\\S*?([^\\s/\\\\:]+\\.jar)")).toBeNull();
    expect(describeUnsafePattern("=\\w*\\w*END")).toBeNull();
    expect(describeUnsafePattern("=?\\w*\\w*END")).toMatch(/chains/);
    expect(describeUnsafePattern("(=)*\\w*\\w*END")).toMatch(/chains/);
  });

  it("refuses a pair separated by a repetition that may match nothing", () => {
    expect(describeUnsafePattern("\\w*\\s*\\w*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\S*\\s*\\S*END")).toMatch(/chains/);
    expect(describeUnsafePattern(".*\\n*.*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\w*\\s*\\w*\\s*\\w*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\s+\\S*?([^\\s/\\\\:]+\\.jar)")).toBeNull();
    expect(describeUnsafePattern("(\\w+) +at ")).toBeNull();
    expect(describeUnsafePattern("a*b*c*d")).toBeNull();
    expect(
      describeUnsafePattern("mixin\\.injection\\.\\w+\\s*\\{\\d+\\}"),
    ).toBeNull();
  });

  it("reads a unicode property escape as one atom", () => {
    expect(describeUnsafePattern("\\p{L}*\\p{L}*END")).toMatch(
      /chains|newline/,
    );
    expect(describeUnsafePattern("\\P{L}*\\P{L}*END")).toMatch(
      /chains|newline/,
    );
    expect(describeUnsafePattern("\\p{L}*END")).toMatch(/newline/);
    expect(describeUnsafePattern("Mod \\p{L}+")).toBeNull();
  });

  it("refuses a narrow repetition parked next to a wide one", () => {
    expect(describeUnsafePattern(".*\\d*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\w*\\d*END")).toMatch(/chains/);
    expect(describeUnsafePattern(".*(\\d)*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\S*x*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\S*[a-z]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\w*[a-z]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("[\\w-]*[a-z]*END")).toMatch(/chains/);
    expect(describeUnsafePattern("\\d*.*END")).toMatch(/chains/);
    expect(describeUnsafePattern("x*\\S*END")).toMatch(/chains/);
  });

  it("leaves a pair with no shared character alone", () => {
    expect(describeUnsafePattern("a*b*c*d")).toBeNull();
    expect(describeUnsafePattern("\\d+\\.\\d+\\.\\d+")).toBeNull();
    expect(describeUnsafePattern("(\\w+) +at ")).toBeNull();
    expect(describeUnsafePattern("(\\S+) *\\|")).toBeNull();
  });

  it("accepts the stack-trace shapes an admin writes", () => {
    expect(
      describeUnsafePattern("net\\.minecraftforge\\..*\\..*Exception"),
    ).toBeNull();
    expect(describeUnsafePattern("at .*\\..*\\(")).toBeNull();
    expect(describeUnsafePattern("\\s*at .*\\(.*\\.java:\\d+\\)")).toBeNull();
    expect(describeUnsafePattern("Caused by: .*: .*")).toBeNull();
    expect(describeUnsafePattern("\\S*(Exception|Error)\\S*")).toBeNull();
    expect(describeUnsafePattern("^\\S*\\S*END")).toBeNull();
    expect(describeUnsafePattern(".*\\..*END")).toMatch(/chains/);
  });

  it("ends a run at a separator the run cannot match", () => {
    expect(describeUnsafePattern("=.*\\.java:\\d+ at .*")).toBeNull();
    expect(describeUnsafePattern("=.*a.*a.*END")).toMatch(/chains more than/);
  });

  it("carries every unicode space of the whitespace shorthand", () => {
    for (const space of [
      " ",
      "\t",
      "\n",
      "\r",
      "\f",
      "\v",
      "\u00a0",
      "\u1680",
      "\u2028",
      "\u2029",
      "\ufeff",
    ]) {
      expect([space, describeUnsafePattern(`[${space}]+\\S*\\S*X`)]).toEqual([
        space,
        null,
      ]);
    }

    expect(describeUnsafePattern("[a]+\\S*\\S*X")).toMatch(/chains/);
  });
});

describe("sanitizeCrashRules pattern safety", () => {
  it("keeps a rule the dashboard and the API both accept", () => {
    const rules = sanitizeCrashRules([
      {
        id: "spaced",
        pattern: "(\\w+) +at ",
        culpritPattern: "(\\S+) *\\|",
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    expect(rules.map((rule) => rule.id)).toEqual(["spaced"]);
  });

  it("drops a rule whose flags the safety check does not model", () => {
    const rules = sanitizeCrashRules([
      { id: "s", pattern: "^.*.*END", flags: "si", messages: { en: "e", ru: "r", uk: "u" } },
      { id: "u", pattern: "ok", flags: "u", messages: { en: "e", ru: "r", uk: "u" } },
      { id: "g", pattern: "ok", flags: "gi", messages: { en: "e", ru: "r", uk: "u" } },
      {
        id: "culprit-without-g",
        pattern: "ok",
        culpritPattern: "Mod '([^']+)'",
        culpritFlags: "i",
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "kept",
        pattern: "ok",
        flags: "im",
        culpritPattern: "Mod '([^']+)'",
        culpritFlags: "gi",
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    expect(rules.map((rule) => rule.id)).toEqual(["kept"]);
  });

  it("drops a rule that would hang the log parse on the player's machine", () => {
    const rules = sanitizeCrashRules([
      {
        id: "nested",
        pattern: "((a+))+",
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "chained",
        pattern: "a*a*a*b",
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "wide",
        allPatterns: ["ok", ".*.*END"],
        messages: { en: "e", ru: "r", uk: "u" },
      },
      {
        id: "culprit",
        pattern: "ok",
        culpritPattern: "(a|a)*b",
        messages: { en: "e", ru: "r", uk: "u" },
      },
    ]);

    expect(rules).toEqual([]);
  });
});

describe("multi-pattern crash rules", () => {
  const rule = {
    id: "optifine_conflict",
    allPatterns: ["OptiFine", "MixinApplyError|InvalidMixinException"],
    messages: { en: "e", ru: "r", uk: "u" },
  };

  it("requires every pattern to be present", () => {
    expect(matchCrashRules("OptiFine loaded", [rule])?.ruleId).toBeUndefined();
    expect(matchCrashRules("MixinApplyError", [rule])?.ruleId).toBeUndefined();
    expect(
      matchCrashRules("OptiFine loaded\nMixinApplyError here", [rule])?.ruleId,
    ).toBe("optifine_conflict");
  });

  it("matches regardless of the order the patterns appear in", () => {
    expect(
      matchCrashRules("InvalidMixinException\n...\nOptiFine", [rule])?.ruleId,
    ).toBe("optifine_conflict");
  });
});

describe("native crash exit codes", () => {
  it("recognises both signed and unsigned Windows access violations", () => {
    const nativeRule = BUILT_IN_CRASH_RULES.find(
      (rule) => rule.id === "native_crash",
    );

    expect(matchCrashRules("", BUILT_IN_CRASH_RULES, 3221225477)?.ruleId).toBe(
      "native_crash",
    );
    expect(matchCrashRules("", BUILT_IN_CRASH_RULES, -1073741819)?.ruleId).toBe(
      "native_crash",
    );
    expect(nativeRule?.exitCodes).not.toContain(1073740791);
  });
});

describe("rules from the November 2026 support reports", () => {
  const NEOFORGE_LOADING_REPORT = [
    "Description: Mod loading failures have occurred; consult the issue messages for more details",
    "",
    "net.neoforged.neoforge.logging.CrashReportExtender$ModLoadingCrashException: Mod loading has failed",
    "",
    "-- Mod loading issue for: lrtactical --",
    "Details:",
    "\tMod file: /C:/Users/player/AppData/Roaming/.grubielauncher/minecraft/versions/NeoForge 1.21.1/mods/lrtactical-neoforge-1.21.1-0.4.4.jar",
    "\tFailure message: Mod lrtactical requires tacz 1.2.0-hotfix or above, and below 1.3",
    "\t\tCurrently, tacz is 1.2.0",
    "\tMod version: 0.4.4",
    "\tException message: <No associated exception found>",
  ].join("\n");

  it("names the NeoForge mod whose dependency has the wrong version", () => {
    const match = matchCrashRules(NEOFORGE_LOADING_REPORT);
    expect(match?.ruleId).toBe("neoforge_dep_version");
    expect(match?.culprits).toEqual(["lrtactical"]);
  });

  it("gives the same answer from the log, where the sorter also complains", () => {
    const log = [
      "[19лист.2026 02:02:17.596] [main/ERROR] [net.neoforged.fml.loading.ModSorter/LOADING]: Missing or unsupported mandatory dependencies:",
      "\tMod ID: 'tacz', Requested by: 'villagerguardgunners', Expected range: '[1.2.0,1.2.0]', Actual version: '1.2.0-hotfix'",
      "[19лист.2026 02:03:02.840] [Render thread/FATAL] [net.neoforged.fml.ModLoader/CORE]: Error during pre-loading phase: Mod villagerguardgunners requires tacz 1.2.0",
    ].join("\n");
    const match = matchCrashRules(log);
    expect(match?.ruleId).toBe("neoforge_dep_version");
    expect(match?.culprits).toEqual(["villagerguardgunners"]);
  });

  it("does not call mixin's optional-class warnings corrupted files", () => {
    const log = [
      "[04нояб.2026 18:26:56.268] [main/WARN] [mixin/]: Error loading class: tschipp/carryon/common/config/ListHandler (java.lang.ClassNotFoundException: tschipp.carryon.common.config.ListHandler)",
      "[04нояб.2026 18:26:58.767] [main/WARN] [mixin/]: Error loading class: mekanism/client/render/entity/RenderFlame (java.lang.ClassNotFoundException: mekanism.client.render.entity.RenderFlame)",
    ].join("\n");
    expect(matchCrashRules(log)).toBeNull();
  });

  // In the labelled crash corpus a mod class missing at the start of an
  // exception was a missing dependency or a mod for another game version, and
  // "Check integrity" fixes neither; only LWJGL classes point at broken files.
  it("takes only a missing LWJGL class at the start of an exception for corrupted files", () => {
    expect(
      matchCrashRules(
        "java.lang.RuntimeException: boom\nCaused by: java.lang.ClassNotFoundException: org.lwjgl.glfw.GLFW",
      )?.ruleId,
    ).toBe("corrupted_files");
    expect(
      matchCrashRules(
        'Exception in thread "main" java.lang.NoClassDefFoundError: net/foo/Bar',
      ),
    ).toBeNull();
  });

  it("explains the Windows not-responding exit code in both spellings", () => {
    const warnings =
      "[04нояб.2026 18:26:56.268] [main/WARN] [mixin/]: Error loading class: tschipp/carryon/common/carry/PickupHandler (java.lang.ClassNotFoundException: tschipp.carryon.common.carry.PickupHandler)";
    expect(matchCrashRules(warnings, undefined, 3489660927)?.ruleId).toBe(
      "game_not_responding",
    );
    expect(matchCrashRules("", undefined, -805306369)?.ruleId).toBe(
      "game_not_responding",
    );
  });

  it("ranks the not-responding exit between corrupted files and memory", () => {
    expect(
      matchCrashRules(
        "Caused by: java.lang.NoClassDefFoundError: net/foo/Bar",
        undefined,
        3489660927,
      )?.ruleId,
    ).toBe("game_not_responding");
    expect(
      matchCrashRules(
        "java.lang.OutOfMemoryError: Java heap space",
        undefined,
        3489660927,
      )?.ruleId,
    ).toBe("out_of_memory");
  });

  // ModernFix's watchdog only logs a thread dump and lets the game go on; in
  // the crash corpus the game then ended for another reason or not at all.
  it("leaves ModernFix's watchdog warning to the rules for the real failure", () => {
    expect(
      matchCrashRules(
        "[13:25:19] [ModernFix integrated server watchdog/ERROR] [or.em.mo.wo.IntegratedWatchdog/]: A single server tick has taken 125233, more than 40000 milliseconds",
      ),
    ).toBeNull();
    expect(
      matchCrashRules(
        "[Server Watchdog/FATAL]: A single server tick took 60.00 seconds (should be max 0.05)",
      )?.ruleId,
    ).toBe("watchdog");
  });

  it("blames the login server when authlib-injector cannot fetch its metadata", () => {
    const output = [
      "[authlib-injector] [INFO] Authentication server: https://ely.by",
      "[authlib-injector] [ERROR] Failed to fetch metadata: java.net.SocketException: Попытка установить соединение была безуспешной",
    ].join("\n");
    expect(matchCrashRules(output, undefined, 1)?.ruleId).toBe(
      "auth_server_unreachable",
    );
  });

  // GRB-YCRF-0VPP: FoxLoader's own first-start download timed out.
  it("says FoxLoader could not download its files", () => {
    const output = [
      'Exception in thread "main" [16:25:07] [STDERR ] java.lang.RuntimeException: Cannot download net.fabricmc:sponge-mixin:0.17.5+mixin.0.8.7',
      "[16:25:07] [STDERR ] \tat com.fox2code.foxloader.dependencies.DependencyHelper.loadDependencyImpl(DependencyHelper.java:353)",
      "[16:25:07] [STDERR ] \tat com.fox2code.foxloader.launcher.ClientMain.main(ClientMain.java:32)",
      "[16:25:07] [STDERR ] Caused by: java.net.SocketTimeoutException: Read timed out",
    ].join("\n");
    expect(matchCrashRules(output, undefined, 1)?.ruleId).toBe(
      "loader_download_failed",
    );
  });

  it("says Fabric API is missing when every missing id belongs to it", () => {
    const log = [
      "\t - Mod 'Emotecraft' (emotecraft) 3.5.0-b.build.179 requires any version of fabric-command-api-v2, which is missing!",
      "\t - Mod 'Emotecraft' (emotecraft) 3.5.0-b.build.179 requires version 12.5.1+fbe231d52c or later of fabric-rendering-v1, which is missing!",
      "\t - Mod 'Plasmo Voice' (plasmovoice) 2.1.17 requires any version of fabric-api, which is missing!",
    ].join("\n");
    const match = matchCrashRules(log);
    expect(match?.ruleId).toBe("fabric_api_missing");
    expect(match?.messages.ru).toContain("Fabric API");
    expect(match?.culprits).toEqual([]);
  });

  it("keeps the generic dependency answer when another mod is missing too", () => {
    const log = [
      "\t - Mod 'Online PatPat' (online-patpat) 1.3.2+26.3 requires version 0.2.4 or later of proxlib, which is missing!",
      "\t - Mod 'Plasmo Voice' (plasmovoice) 2.1.17 requires any version of fabric-api, which is missing!",
    ].join("\n");
    expect(matchCrashRules(log)?.ruleId).toBe("fabric_missing_dep");
  });

  const PLAYER_TICK_REPORT = [
    "Description: Ticking entity",
    "",
    "java.util.ConcurrentModificationException: null",
    "\tat java.base/java.util.HashMap$KeySpliterator.forEachRemaining(Unknown Source) ~[?:?] {}",
    "\tat TRANSFORMER/aether_ii@1.0-alpha.4.1/com.aetherteam.aetherii.client.AetherIIClientProxy.stopOtherMusicPlayerSound(AetherIIClientProxy.java:56) ~[aether_ii-26.1.2-alpha.4.1-neoforge-fixed.jar:?] {}",
    "\tat net.neoforged.bus.EventBus.post(EventBus.java:360) ~[bus-8.0.5.jar:?] {}",
    "\tat TRANSFORMER/neoforge@26.1.2.126/net.neoforged.neoforge.event.EventHooks.fireEntityTickPost(EventHooks.java:972) ~[neoforge-26.1.2.126-universal.jar:?] {}",
    "\tat TRANSFORMER/minecraft@26.1.2/net.minecraft.client.multiplayer.ClientLevel.tickNonPassenger(ClientLevel.java:366) ~[minecraft-client-patched-26.1.2.126.jar:?] {neoforge:mixin[APP:lithium.mixins.json:collections.entity_ticking.EntityTickListMixin from mod lithium]}",
    "-- Entity being ticked --",
    "Details:",
    "\tEntity Type: minecraft:player (net.minecraft.client.player.LocalPlayer)",
  ].join("\n");

  it("blames the mod in the stack, not the world, when the player is the ticking entity", () => {
    const match = matchCrashRules(PLAYER_TICK_REPORT);
    expect(match?.ruleId).toBe("ticking_player_mod");
    expect(match?.culprits).toEqual(["aether_ii"]);
    expect(match?.messages.ru).not.toContain("бэкап");
  });

  it("skips mod frames printed before the crash report in the log", () => {
    const log = [
      "[21:58:39] [Immersive Optimization Worker/INFO] [STDERR/]: [net.conczin.immersive_optimization.TickScheduler$Worker:run:73]: \tat TRANSFORMER/immersive_optimization@0.2.0/net.conczin.immersive_optimization.TickScheduler$Worker.run(TickScheduler.java:73)",
      PLAYER_TICK_REPORT,
    ].join("\n");
    expect(matchCrashRules(log)?.culprits).toEqual(["aether_ii"]);
  });

  const NEWER_CLASS =
    "java.lang.UnsupportedClassVersionError: net/minecraft/class_2272 has been compiled by a more recent version of the Java Runtime (class file version 69.0), this version of the Java Runtime only recognizes class file versions up to 65.0";

  it("blames a mod when the game already runs on the Java it needs", () => {
    const match = matchCrashRules(NEWER_CLASS, undefined, 1, {
      requiredJavaMajor: 21,
    });
    expect(match?.ruleId).toBe("mod_newer_java");
    expect(match?.culprits).toEqual([]);
  });

  it("names the mod whose mixin plugin was built for the newer Java", () => {
    const log = [
      "[18:43:03] [main/ERROR]: Error loading companion plugin class [com.moigferdsrte.kaleidoscopehodgepodge.mixin.plugin.KHMixinPlugin] for mixin config [kaleidoscope_hodgepodge.compat.mixins.json]. The plugin may be out of date: UnsupportedClassVersionError:com/moigferdsrte/kaleidoscopehodgepodge/mixin/plugin/KHMixinPlugin has been compiled by a more recent version of the Java Runtime (class file version 69.0), this version of the Java Runtime only recognizes class file versions up to 65.0",
      "java.lang.UnsupportedClassVersionError: com/moigferdsrte/kaleidoscopehodgepodge/mixin/plugin/KHMixinPlugin has been compiled by a more recent version of the Java Runtime (class file version 69.0), this version of the Java Runtime only recognizes class file versions up to 65.0",
    ].join("\n");
    const match = matchCrashRules(log, undefined, 1, { requiredJavaMajor: 21 });
    expect(match?.ruleId).toBe("mod_newer_java");
    expect(match?.culprits).toEqual(["kaleidoscope_hodgepodge"]);
  });

  it("keeps asking for another Java when the game runs on an older one than it needs", () => {
    expect(
      matchCrashRules(NEWER_CLASS, undefined, 1, { requiredJavaMajor: 25 })
        ?.ruleId,
    ).toBe("unsupported_java");
    expect(matchCrashRules(NEWER_CLASS)?.ruleId).toBe("unsupported_java");
  });
});

// Shapes taken from public logs in the crash corpus (GitHub issues, HMCL and
// aternos codex test logs), cut to the lines the rules read.
describe("rules checked against the crash corpus", () => {
  const rule = (text: string, exitCode?: number) =>
    matchCrashRules(text, undefined, exitCode)?.ruleId ?? null;

  it("calls a missing loader main class damaged files", () => {
    expect(
      rule(
        [
          "Error: Could not find or load main class net.fabricmc.loader.impl.launch.knot.KnotClient",
          "Caused by: java.lang.ClassNotFoundException: net.fabricmc.loader.impl.launch.knot.KnotClient",
        ].join("\n"),
        1,
      ),
    ).toBe("corrupted_files");
  });

  it("leaves the OutOfMemoryErrors a larger heap does not fix to other rules", () => {
    expect(rule("java.lang.OutOfMemoryError: Java heap space")).toBe(
      "out_of_memory",
    );
    expect(rule("java.lang.OutOfMemoryError: GC overhead limit exceeded")).toBe(
      "out_of_memory",
    );
    for (const kind of [
      "Metaspace",
      "Requested array size exceeds VM limit",
      "unable to create native thread: possibly out of memory",
    ]) {
      expect(rule(`java.lang.OutOfMemoryError: ${kind}`)).not.toBe(
        "out_of_memory",
      );
    }
  });

  it("says the heap could not be reserved before the game started", () => {
    expect(
      rule(
        "Error occurred during initialization of VM\nCould not reserve enough space for 4194304KB object heap",
        1,
      ),
    ).toBe("jvm_heap_reserve");
  });

  it("says the computer itself ran out of memory", () => {
    expect(
      rule(
        "# There is insufficient memory for the Java Runtime Environment to continue.\n# Native memory allocation (mmap) failed to map 65536 bytes for committing reserved memory.",
        1,
      ),
    ).toBe("native_memory_exhausted");
  });

  it("blames the graphics driver for a crash in its frame", () => {
    expect(
      rule(
        [
          "# EXCEPTION_ACCESS_VIOLATION (0xc0000005) at pc=0x00007ffb1c2a3b40, pid=1234, tid=5678",
          "# Problematic frame:",
          "# C  [atio6axx.dll+0x1a3b40]",
        ].join("\n"),
        -1073741819,
      ),
    ).toBe("gpu_driver_crash");
  });

  it("names a crash inside macOS's own libraries", () => {
    expect(
      rule(
        [
          "# A fatal error has been detected by the Java Runtime Environment:",
          "#  SIGSEGV (0xb) at pc=0x00007fff6c4a4e9d, pid=812, tid=775",
          "# Problematic frame:",
          "# C  [libobjc.A.dylib+0x6e9d]  objc_msgSend+0x1d",
        ].join("\n"),
        134,
      ),
    ).toBe("macos_native_crash");
  });

  it("reads the JVM's fatal error banner as a native crash on any system", () => {
    expect(
      rule(
        "# A fatal error has been detected by the Java Runtime Environment:\n#  SIGSEGV (0xb) at pc=0x00007f3a, pid=1, tid=2",
        134,
      ),
    ).toBe("native_crash");
  });

  it("says a held F3+C is not a crash", () => {
    expect(rule("Description: Manually triggered debug crash")).toBe(
      "manual_debug_crash",
    );
  });

  it("asks for UniMixins when a 1.7.10 mod needs Mixin", () => {
    expect(
      rule(
        "java.lang.ClassNotFoundException: org.spongepowered.asm.launch.MixinTweaker",
      ),
    ).toBe("mixin_bootstrap_missing");
  });

  it("names a file of another loader in the mods folder", () => {
    const match = matchCrashRules(
      "File sodium-fabric-0.5.8+mc1.20.1.jar is a Fabric mod and cannot be loaded",
    );
    expect(match?.ruleId).toBe("incompatible_mod_file");
  });

  it("does not stop on a jar Connector skips", () => {
    expect(
      rule(
        "[main/WARN] [ModFile/]: Skipping jar. File sodium-fabric-0.5.8.jar is a Fabric mod and cannot be loaded",
      ),
    ).not.toBe("incompatible_mod_file");
  });

  it("names the mod NeoForge says failed to load", () => {
    expect(
      rule(
        "Mod loading failed:\n\tCreate (create) has failed to load correctly\n\tjava.lang.NullPointerException",
      ),
    ).toBe("mod_failed_to_load");
  });

  it("does not blame NeoForge when it names itself", () => {
    expect(
      rule("Failed to create mod instance. ModID: neoforge, class net.neoforged.neoforge.common.NeoForgeMod"),
    ).not.toBe("mod_failed_to_load");
  });

  it("hands a mod that failed because of a fatal mixin to the mixin rule", () => {
    expect(
      rule(
        [
          "\tSodium (sodium) has failed to load correctly",
          "org.spongepowered.asm.mixin.transformer.throwables.MixinTransformerError: An unexpected critical error was encountered",
          "Caused by: org.spongepowered.asm.mixin.injection.throwables.InjectionError: Critical injection failure: Redirector foo in sodium.mixins.json:WorldRendererMixin from mod sodium failed injection check",
        ].join("\n"),
      ),
    ).toBe("mixin_error");
  });

  it("ignores optional mixins skipped with a warning", () => {
    expect(
      rule(
        "[main/WARN] [mixin/]: Mixin apply for mod create_sa failed create_sa.mixins.json:ExampleMixin: InvalidMixinException The target was not found",
      ),
    ).toBeNull();
  });

  it("reads Fabric's own words for an incompatible mod set", () => {
    expect(
      rule(
        "net.fabricmc.loader.impl.FormattedException: Mod resolution encountered an incompatible mod set!",
      ),
    ).toBe("mod_resolution");
  });

  it("calls a mod for another game version a resolution problem, not a missing mod", () => {
    expect(
      rule(
        "Could not find required mod: examplemod requires {minecraft @ [1.20.1]}",
      ),
    ).not.toBe("fabric_missing_dep");
  });

  it("does not call NeoForge's ASM banner an unsupported Java", () => {
    expect(
      rule(
        "[main/INFO] [EARLYDISPLAY/]: Detected ASM Supports Java : Up to Java 28 (class file version 72.0)",
      ),
    ).toBeNull();
  });

  it("reads a player's tick as a ticking crash", () => {
    expect(rule("Description: Ticking player\n\njava.lang.NullPointerException")).toMatch(
      /^ticking_/,
    );
  });

  it("does not call Forge 1.12's notice about vanilla registries a missing mod", () => {
    expect(
      rule("This world was saved with mod minecraft which appears to be missing, things may not work well"),
    ).toBeNull();
  });

  it("leaves a Realms session error and a server's refusal alone", () => {
    expect(
      rule(
        [
          "[Realms Notification Availability checker #1/INFO]: Could not authorize you against Realms server: Invalid session id",
          "com.mojang.realmsclient.exception.RealmsServiceException: Realms authentication error with message 'Invalid session id'",
        ].join("\n"),
      ),
    ).not.toBe("auth_invalid_session");
    expect(
      rule(
        [
          "Disconnecting Steve (/127.0.0.1:5000): Failed to verify username!",
          "Steve (/127.0.0.1:5000) lost connection: Failed to verify username!",
        ].join("\n"),
      ),
    ).not.toBe("auth_invalid_session");
  });

  it("takes only a crash in the Vulkan backend for Vulkan, not its fallback probe", () => {
    expect(
      rule(
        "\tat com.example.renderpearl.backend.vulkan.VulkanBackend.loadLibrary(VulkanBackend.java:52)",
      ),
    ).not.toBe("vulkan_startup");
    expect(rule("[mvk-warn] VK_ERROR_FEATURE_NOT_PRESENT: geometry shaders")).not.toBe(
      "vulkan_startup",
    );
  });
});

describe("rules checked against the crash corpus: shapes found after the first pass", () => {
  it("reads a problematic frame behind a launcher's timestamp", () => {
    expect(
      matchCrashRules(
        "[03/08/2024 21:23:42 PM] # Problematic frame:\n[03/08/2024 21:23:42 PM] # C  [atio6axx.dll+0x1b2c3d]",
        undefined,
        -1073741819,
      )?.ruleId,
    ).toBe("gpu_driver_crash");
  });

  it("asks for more memory when a mod failed because the heap ran out", () => {
    expect(
      matchCrashRules(
        [
          "net.minecraftforge.fml.common.LoaderExceptionModCrash: Caught exception from Astral Sorcery (astralsorcery)",
          "Caused by: java.lang.OutOfMemoryError: Java heap space",
        ].join("\n"),
      )?.ruleId,
    ).toBe("out_of_memory");
  });
});
