import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inboxBusy,
  installContinueRetry,
  isNonContinuableAbort,
  isSubagentAgent,
  normalizeConfig,
  shouldAutoContinue,
} from "../lib/continue-retry.js";

function fakeCtx() {
  const handlers = new Map();
  return {
    on(event, handler) {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    },
    emit(event, payload) {
      const handler = handlers.get(event);
      if (handler) handler(payload);
    },
  };
}

function interruptedAgent(id, header = {}) {
  const events = [
    { type: "turn/end", seq: 1, data: { reason: { kind: "interrupted" }, turn: 1 } },
  ];
  const sent = [];
  return {
    sent,
    agent: {
      id,
      status: "idle",
      session: { header, snapshotEvents: () => events },
      inbox: { get hasPending() { return false; } },
      followup(message) { sent.push(message); },
    },
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("auto-continue sends once after the idle delay", async () => {
  const ctx = fakeCtx();
  const { agent, sent } = interruptedAgent("s1");
  const runtime = installContinueRetry(ctx, {
    getConfig: () => normalizeConfig({ autoContinue: true, continueMax: 3 }),
  });
  try {
    ctx.emit("agent/status", { status: "idle", agent });
    await wait(1800);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].content[0].text, "继续");
  } finally {
    runtime.dispose();
  }
});

test("auto-continue is cancelled when the user starts a new turn", async () => {
  const ctx = fakeCtx();
  const { agent, sent } = interruptedAgent("s2");
  const runtime = installContinueRetry(ctx, {
    getConfig: () => normalizeConfig({ autoContinue: true, continueMax: 3 }),
  });
  try {
    ctx.emit("agent/status", { status: "idle", agent });
    await wait(100);
    agent.status = "running";
    ctx.emit("agent/status", { status: "running", agent });
    await wait(1800);
    assert.equal(sent.length, 0);
  } finally {
    runtime.dispose();
  }
});

test("subagents and non-continuable aborts are ignored", () => {
  assert.equal(isSubagentAgent({ session: { header: { origin: "subagent" } } }), true);
  assert.equal(isSubagentAgent({ session: { header: { delegationDepth: 1 } } }), true);
  assert.equal(isSubagentAgent({ session: { header: {} } }), false);
  for (const cause of ["parent", "hook", "disposed", "legacy"]) {
    assert.equal(isNonContinuableAbort({ kind: "aborted", reason: { kind: cause } }), true);
    assert.equal(shouldAutoContinue({ kind: "aborted", reason: { kind: cause } }), false);
  }
});

test("inbox busy recognizes the DSH 0.2.2 hasPending getter", () => {
  assert.equal(inboxBusy({ inbox: { get hasPending() { return true; } } }), true);
  assert.equal(inboxBusy({ inbox: { hasPending: false, nextTurn: [{}] } }), true);
  assert.equal(inboxBusy({ inbox: { hasPending: false, nextStep: [{}] } }), true);
});
