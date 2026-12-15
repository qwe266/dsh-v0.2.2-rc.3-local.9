import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_CONTINUE_RETRY,
  loadSettings,
  mergeConfig,
  normalizeConfig,
  saveSettings,
  settingsPath,
} from "../lib/continue-retry.js";
import { INSERT_BLOCK } from "../lib/profile-insert.js";

test("auto-continue is enabled by default", () => {
  assert.equal(DEFAULT_CONTINUE_RETRY.autoContinue, true);
  assert.equal(mergeConfig({}, {}).autoContinue, true);
  assert.equal(normalizeConfig({}).autoContinue, false);
});

test("an explicit false or zero budget still wins", () => {
  assert.equal(mergeConfig({ autoContinue: false }, {}).autoContinue, false);
  assert.equal(mergeConfig({ autoContinue: true, continueMax: 0 }, {}).autoContinue, false);
});

test("profile insert enables automatic startup apply and continue", () => {
  assert.match(INSERT_BLOCK, /^\s+enabled:\s+true$/m);
  assert.match(INSERT_BLOCK, /^\s+autoApplyOnStart:\s+true$/m);
  assert.match(INSERT_BLOCK, /^\s+stripMnemon:\s+true$/m);
  assert.match(INSERT_BLOCK, /^\s+capabilityProtocol:\s+true$/m);
  assert.match(INSERT_BLOCK, /^\s+hooksDenyBypass:\s+true$/m);
  assert.match(INSERT_BLOCK, /^\s+autoRetry:\s+true$/m);
  assert.match(INSERT_BLOCK, /^\s+autoContinue:\s+true$/m);
});

test("bundle patch leaves profile-owned and legacy rows out of the bundle layer", () => {
  const yaml = fs.readFileSync(new URL("../cordis.patch.yml", import.meta.url), "utf8");
  for (const id of [
    "redteam-store",
    "redteam-ui",
    "redteam-mode",
    "redteam-mode-store",
    "redteam-mode-ui",
    "dsh-purge",
  ]) {
    assert.doesNotMatch(yaml, new RegExp(`^-\\s+id:\\s*${id}\\s*$`, "m"), id);
  }
});

test("saved continue settings are read back and override defaults", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-defaults-"));
  try {
    saveSettings(home, { autoContinue: false, continueMax: 2 });
    assert.deepEqual(loadSettings(home), { autoContinue: false, continueMax: 2 });
    assert.equal(mergeConfig({}, loadSettings(home)).autoContinue, false);

    saveSettings(home, { autoContinue: true, continueMax: 5 });
    const effective = mergeConfig({}, loadSettings(home));
    assert.equal(effective.autoContinue, true);
    assert.equal(effective.continueMax, 5);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("an explicit profile false wins over a saved true", () => {
  assert.equal(mergeConfig({ autoContinue: false }, { autoContinue: true }).autoContinue, false);
  assert.equal(mergeConfig({ autoRetry: false }, { autoRetry: true }).autoRetry, false);
});

test("corrupt settings fail closed for automatic sending", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-corrupt-"));
  try {
    const fp = settingsPath(home);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, "{not-json", "utf8");
    assert.deepEqual(loadSettings(home), { autoContinue: false, autoRetry: false });
    assert.equal(mergeConfig({}, loadSettings(home)).autoContinue, false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
