import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate } from "./audit-gate.mjs";

const EXCEPTIONS = [{ name: "tar", within: ["node_modules/node-gyp/"], reason: "build tool" }];

const advisory = (severity) => ({ source: 1, name: "x", title: "t", severity });

const report = (vulnerabilities) => ({ vulnerabilities });

const names = (entries) => entries.map((entry) => entry.name).sort();

test("tar inside a build tool is allowed", () => {
  const result = evaluate(
    report({
      tar: {
        name: "tar",
        severity: "high",
        via: [advisory("high")],
        nodes: ["node_modules/node-gyp/node_modules/tar"],
      },
    }),
    EXCEPTIONS,
  );
  assert.deepEqual(names(result.blocking), []);
  assert.deepEqual(names(result.allowed), ["tar"]);
  assert.deepEqual(result.unused, []);
});

test("tar the launcher ships still blocks", () => {
  const result = evaluate(
    report({
      tar: {
        name: "tar",
        severity: "high",
        via: [advisory("high")],
        nodes: ["node_modules/node-gyp/node_modules/tar", "node_modules/tar"],
      },
    }),
    EXCEPTIONS,
  );
  assert.deepEqual(names(result.blocking), ["tar"]);
  assert.equal(result.unused.length, 1);
});

test("a package flagged only through the allowed tar passes", () => {
  const result = evaluate(
    report({
      tar: {
        name: "tar",
        severity: "high",
        via: [advisory("high")],
        nodes: ["node_modules/node-gyp/node_modules/tar"],
      },
      "node-gyp": {
        name: "node-gyp",
        severity: "high",
        via: ["tar", advisory("moderate")],
        nodes: ["node_modules/node-gyp"],
      },
    }),
    EXCEPTIONS,
  );
  assert.deepEqual(names(result.blocking), []);
  assert.deepEqual(names(result.allowed), ["node-gyp", "tar"]);
});

test("any other high or critical advisory blocks", () => {
  const result = evaluate(
    report({
      ws: { name: "ws", severity: "high", via: [advisory("high")], nodes: ["node_modules/ws"] },
      "socket.io-client": {
        name: "socket.io-client",
        severity: "high",
        via: ["ws"],
        nodes: ["node_modules/socket.io-client"],
      },
      minimatch: { name: "minimatch", severity: "moderate", via: [advisory("moderate")], nodes: ["node_modules/minimatch"] },
    }),
    EXCEPTIONS,
  );
  assert.deepEqual(names(result.blocking), ["socket.io-client", "ws"]);
  assert.deepEqual(names(result.allowed), []);
});

test("an exception that matches nothing is reported", () => {
  const result = evaluate(report({}), EXCEPTIONS);
  assert.deepEqual(result.unused.map((item) => item.name), ["tar"]);
});
