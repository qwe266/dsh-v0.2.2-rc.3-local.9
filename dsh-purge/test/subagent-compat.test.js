import assert from "node:assert/strict";
import test from "node:test";
import {
  canListSubagentChildren,
  listDirectSubagentChildren,
  parentSessionIdFromSubagentEnd,
} from "../lib/redteam/subagent-compat.js";

test("subagent compatibility prefers listDescendants and keeps depth-1 children", async () => {
  const subagents = {
    async listDescendants(root) {
      assert.equal(root, "root-1");
      return [
        { kind: "child", id: "direct", depth: 1, activity: "running" },
        { kind: "child", id: "deep", depth: 2, activity: "running" },
        { kind: "diagnostic", id: "broken", depth: 1, reason: "corrupt" },
      ];
    },
    async listChildren() {
      throw new Error("modern path must win");
    },
  };
  assert.equal(canListSubagentChildren(subagents), true);
  const rows = await listDirectSubagentChildren(subagents, "root-1");
  assert.deepEqual(rows.map((row) => row.id), ["direct"]);
});

test("subagent compatibility falls back to listChildren on older hosts", async () => {
  const subagents = {
    async listChildren(root) {
      assert.equal(root, "root-2");
      return [{ kind: "child", id: "legacy" }];
    },
  };
  assert.equal(canListSubagentChildren(subagents), true);
  const rows = await listDirectSubagentChildren(subagents, "root-2");
  assert.deepEqual(rows.map((row) => row.id), ["legacy"]);
});

test("subagent compatibility reports an unavailable runtime", async () => {
  assert.equal(canListSubagentChildren(null), false);
  assert.equal(canListSubagentChildren({}), false);
  await assert.rejects(
    () => listDirectSubagentChildren({}, "root-3"),
    /child listing unavailable/,
  );
});

test("subagent/end uses parentSessionId from the current payload", () => {
  assert.equal(parentSessionIdFromSubagentEnd({ parentSessionId: "root-4" }), "root-4");
  assert.equal(parentSessionIdFromSubagentEnd({ parentSessionId: "" }), undefined);
  assert.equal(parentSessionIdFromSubagentEnd({ parent: { id: "obsolete" } }), undefined);
});
