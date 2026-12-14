import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  migrateSubagentConfigFields,
  stripObsoleteSubagentListAgents,
} from "../lib/redteam/index.js";
import { readCompositionRows } from "../lib/redteam/preset-composition.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const presetDir = join(repoRoot, "presets", "redteam");

function flattenRows(rows) {
  return rows.flatMap((row) => [
    row,
    ...(row.group === true && Array.isArray(row.config) ? flattenRows(row.config) : []),
  ]);
}

test("0.2.2 redteam preset mounts list_agents through the control package", () => {
  const rows = readCompositionRows(
    readFileSync(join(presetDir, "agent.cordis.yml"), "utf8"),
    presetDir,
  );
  const flat = flattenRows(rows);
  const control = flat.filter((row) => row.name === "@deepseek-ai/dsh-tool-subagent-control");
  assert.equal(control.length, 1);
  assert.equal(flat.some((row) => row.name.includes("/list-agents")), false);
  assert.equal(flat.some((row) => row.id === "tool-subagent-list-agents"), false);
});

test("0.2.2 migration removes only the obsolete list-agents row", () => {
  const before = [
    "    - id: tool-subagent-control",
    "      name: '@deepseek-ai/dsh-tool-subagent-control'",
    "      disabled: false",
    "",
    "    - id: tool-subagent-list-agents",
    "      name: '@deepseek-ai/dsh-tool-subagent-control/list-agents'",
    "      disabled: false",
    "",
    "    - id: tool-subagent",
    "      name: '@deepseek-ai/dsh-tool-subagent'",
    "      disabled: false",
  ].join("\n");
  const migrated = stripObsoleteSubagentListAgents(before);
  assert.equal(migrated.changed, true);
  assert.doesNotMatch(migrated.text, /tool-subagent-list-agents|\/list-agents/);
  assert.match(migrated.text, /id: tool-subagent-control/);
  assert.match(migrated.text, /id: tool-subagent\n/);
  assert.equal(stripObsoleteSubagentListAgents(migrated.text).changed, false);
});

test("0.2.2 preset uses the current subagent model-selection fields", () => {
  const text = readFileSync(join(presetDir, "agent.cordis.yml"), "utf8");
  assert.doesNotMatch(text, /modelSelectionSettings|backgroundMode/);
  assert.match(text, /modelSelection: true/);
  assert.match(text, /modelDiscovery: true/);
});

test("0.2.2 migration repairs legacy subagent config without touching other rows", () => {
  const before = [
    "    - id: tool-subagent",
    "      name: '@deepseek-ai/dsh-tool-subagent'",
    "      config:",
    "        provider: spawn",
    "        toolName: subagent",
    "        modelSelectionSettings: true",
    "        backgroundMode: continuable",
    "        maxDepth: 1",
    "",
    "    - id: tool-subagent-fork",
    "      name: '@deepseek-ai/dsh-tool-subagent'",
    "      config:",
    "        provider: fork",
    "        toolName: subagent_fork",
    "        backgroundMode: continuable",
  ].join("\n");
  const migrated = migrateSubagentConfigFields(before);
  assert.equal(migrated.changed, true);
  assert.doesNotMatch(migrated.text, /modelSelectionSettings|backgroundMode/);
  assert.match(migrated.text, /modelSelection: true/);
  assert.match(migrated.text, /modelDiscovery: true/);
  assert.match(migrated.text, /id: tool-subagent-fork/);
  assert.equal(migrateSubagentConfigFields(migrated.text).changed, false);
});
