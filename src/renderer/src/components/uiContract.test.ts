import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  GLASS_LAYERS,
  areaOf,
  countMetrics,
  measureUi,
  overBudget,
} from "../../../../scripts/ui-metrics.mjs";
import uiBudget from "./uiBudget.json";

const RENDERER = resolve(__dirname, "..");
const UI = resolve(__dirname, "../../../components");
const LAUNCHER = resolve(__dirname, "../../../..");

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      found.push(...sourceFiles(full));
      continue;
    }
    if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) found.push(full);
  }
  return found;
}

interface Finding {
  rule: string;
  where: string;
}

const SILENT_BODIES = new Set([
  "undefined",
  "null",
  "{}",
  "void 0",
  "({})",
  "false",
  "[]",
]);

function jsxTag(node: ts.Node): string {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  return ts.isJsxSelfClosingElement(opening) || ts.isJsxOpeningElement(opening)
    ? opening.tagName.getText()
    : "";
}

function jsxAttribute(
  node: ts.Node,
  name: string,
): ts.JsxAttribute | undefined {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  if (!ts.isJsxSelfClosingElement(opening) && !ts.isJsxOpeningElement(opening))
    return undefined;
  return opening.attributes.properties.find(
    (property): property is ts.JsxAttribute =>
      ts.isJsxAttribute(property) && property.name.getText() === name,
  );
}

function classText(node: ts.Node): string {
  const attribute = jsxAttribute(node, "className");
  if (!attribute?.initializer) return "";
  const parts: string[] = [];
  const visit = (child: ts.Node) => {
    if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child))
      parts.push(child.text);
    else if (ts.isTemplateExpression(child)) {
      parts.push(
        child.head.text,
        ...child.templateSpans.map((span) => span.literal.text),
      );
      child.templateSpans.forEach((span) => visit(span.expression));
    } else ts.forEachChild(child, visit);
  };
  visit(attribute.initializer);
  return parts.join(" ");
}

function hasHintAbove(node: ts.Node, depth: number): boolean {
  let current = node.parent;
  let seen = 0;
  while (current && seen < depth) {
    if (ts.isJsxElement(current) || ts.isJsxSelfClosingElement(current)) {
      if (jsxTag(current) === "Hint") return true;
      seen += 1;
    }
    current = current.parent;
  }
  return false;
}

function scan(): Finding[] {
  const findings: Finding[] = [];

  for (const file of [...sourceFiles(RENDERER), ...sourceFiles(UI)]) {
    const path = relative(LAUNCHER, file).replace(/\\/g, "/");
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const report = (rule: string, node: ts.Node) => {
      const { line } = source.getLineAndCharacterOfPosition(
        node.getStart(source),
      );
      findings.push({ rule, where: `${path}:${line + 1}` });
    };

    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "catch"
      ) {
        const [handler] = node.arguments;
        if (
          handler &&
          ts.isArrowFunction(handler) &&
          handler.parameters.length === 0 &&
          SILENT_BODIES.has(handler.body.getText(source).trim())
        ) {
          report("silent catch — use showFailureToast or ignoreFailure", node);
        }
      }

      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const from = node.moduleSpecifier.text;
        if (
          /utilities\/clipboard$/.test(from) &&
          !path.endsWith("utilities/copyFeedback.ts")
        ) {
          report("raw clipboard — use copyWithFeedback", node);
        }
      }

      if (
        ts.isPropertyAccessExpression(node) &&
        /(^|\.)api\.clipboard\.writeText$/.test(node.getText(source)) &&
        !path.endsWith("utilities/clipboard.ts")
      ) {
        report("raw clipboard — use copyWithFeedback", node);
      }

      if (
        ts.isNewExpression(node) &&
        node.expression.getText(source) === "Intl.NumberFormat" &&
        !path.endsWith("utilities/numbers.ts")
      ) {
        report("own number format — use formatNumber", node);
      }

      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
        const classes = classText(node);
        if (/\[#[0-9a-fA-F]{3,8}\]/.test(classes))
          report("raw hex colour", node);

        const size = classes.match(/text-\[(0\.\d+)rem\]|text-\[(\d+)px\]/);
        if (
          size &&
          ((size[1] && parseFloat(size[1]) < 0.75) ||
            (size[2] && parseInt(size[2], 10) < 12))
        ) {
          report("micro font size — use text-2xs/3xs/4xs", node);
        }

        const sizeAttribute =
          jsxAttribute(node, "size")?.initializer?.getText(source) ?? "";
        if (
          jsxTag(node) === "Button" &&
          /icon/.test(sizeAttribute) &&
          !hasHintAbove(node, 4)
        ) {
          report("icon button without Hint", node);
        }
      }

      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  return findings;
}

describe("ui contract", () => {
  it("keeps every shared pattern on its shared piece", () => {
    const findings = scan().map(
      (finding) => `${finding.rule} (${finding.where})`,
    );
    expect(findings).toEqual([]);
  });

  it("keeps the 3.0 decor budget from growing", () => {
    const lines = overBudget(measureUi(), uiBudget).map(
      (item: { area: string; metric: string; current: number; budget: number }) =>
        `${item.area}: ${item.metric} is ${item.current}, budget ${item.budget}`,
    );

    expect(
      lines,
      "Caps, tracking, mono, big radii, gradients, blur, dashed borders, micro text or SettingRow descriptions grew past uiBudget.json. Remove them, or if a wave lowered the numbers, run `node scripts/ui-audit.mjs --write-budget`.",
    ).toEqual([]);
  });

  it("counts decor tokens and SettingRow descriptions", () => {
    const counts = countMetrics(
      [
        '<span className="text-3xs uppercase tracking-[0.09em] font-mono rounded-2xl" />',
        '<div className="bg-gradient-to-r backdrop-blur-sm border-dashed text-4xs" />',
        '<SettingRow title="A" onReset={() => reset()} description={t("x")} />',
        '<SettingRow title="B" hint="h"><Child description="d" /></SettingRow>',
        "toUpperCase() font-mono-ish rounded-xl text-2xs",
      ].join("\n"),
    );

    expect(counts).toEqual({
      uppercase: 1,
      tracking: 1,
      fontMono: 1,
      bigRadius: 1,
      gradient: 1,
      backdropBlur: 1,
      borderDashed: 1,
      microText: 2,
      settingDescription: 1,
    });
  });

  it("groups files by feature and screen", () => {
    expect(areaOf("src/renderer/src/features/instances/HomeHero.tsx")).toBe(
      "features/instances",
    );
    expect(areaOf("src/renderer/src/shell/TopBar.tsx")).toBe("shell");
    expect(areaOf("src/components/ui/button.tsx")).toBe("components/ui");
    expect(areaOf("src/renderer/src/App.tsx")).toBe("root");
  });

  it("brings back none of the removed decor", () => {
    expect(measureUi().forbidden).toEqual([]);
  });

  it("keeps glass on floating layers only", () => {
    const misplaced = measureUi().glass.filter(
      (path) => !GLASS_LAYERS.includes(path),
    );
    expect(misplaced).toEqual([]);
  });

  it("takes icons only from @/components/icons, brand logos aside", () => {
    const brands = new Set(["FaDiscord", "FaTelegram", "SiCurseforge", "SiModrinth"]);
    const foreign: string[] = [];
    for (const file of [...sourceFiles(RENDERER), ...sourceFiles(UI)]) {
      const text = readFileSync(file, "utf8");
      const where = relative(LAUNCHER, file).replaceAll("\\", "/");
      if (/from\s+["'](lucide-react|@phosphor-icons\/[^"']+|@tabler\/icons-react|@hugeicons\/[^"']+|@iconify\/react)["']/.test(text)) {
        foreign.push(where);
      }
      for (const match of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']react-icons\/[^"']+["']/g)) {
        for (const name of match[1].split(",").map((part) => part.trim()).filter(Boolean)) {
          if (!brands.has(name)) foreign.push(`${where}: ${name}`);
        }
      }
    }
    expect(foreign).toEqual([]);
  });

  it("draws icons in currentColor only", () => {
    const icons = readFileSync(join(UI, "icons/index.ts"), "utf8");
    expect(icons.match(/"(stroke|fill)":"(?!currentColor|none)[^"]*"/g) ?? []).toEqual([]);
  });

  it("draws switch and checkbox state from aria-checked, which a Hint trigger keeps", () => {
    const switchRoot = readFileSync(join(UI, "ui/switch.tsx"), "utf8").split("SwitchPrimitive.Thumb")[0];
    const checkbox = readFileSync(join(UI, "ui/checkbox.tsx"), "utf8");
    expect(switchRoot).not.toMatch(/data-\[state=(un)?checked\]:/);
    expect(checkbox).not.toMatch(/data-checked:|data-\[state=checked\]:/);
  });

  it("shows toasts only through utilities/toast", () => {
    const engine = new Set([
      "src/components/ui/sonner.tsx",
      "src/renderer/src/utilities/toast.tsx",
    ]);
    const direct = [...sourceFiles(RENDERER), ...sourceFiles(UI)]
      .map((file) => relative(LAUNCHER, file).replaceAll("\\", "/"))
      .filter((where) => !engine.has(where))
      .filter((where) =>
        /from\s+["']sonner["']/.test(readFileSync(join(LAUNCHER, where), "utf8")),
      );
    expect(direct).toEqual([]);
  });

  it("leaves toast colours to the Toaster", () => {
    const sonner = readFileSync(join(UI, "ui/sonner.tsx"), "utf8");
    expect(sonner).not.toMatch(/theme="/);
  });

  it("styles scrollbars only through ::-webkit-scrollbar", () => {
    const css = readFileSync(join(RENDERER, "assets/main.css"), "utf8");
    expect(
      css.match(/scrollbar-(width|color)\s*:\s*(?!none)[^;]+;/g) ?? [],
    ).toEqual([]);
  });
});
