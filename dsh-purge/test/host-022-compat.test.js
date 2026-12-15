import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_PATCHES,
  applyReplacementsToText,
  filePatchOutcome,
  hostVersionAtLeast,
  patchStatusReady,
} from "../lib/core.js";
import { stampMatches } from "../lib/reapply.js";

function patchById(id) {
  const patch = ALL_PATCHES.find((candidate) => candidate.id === id);
  assert.ok(patch, `patch #${id} must exist`);
  return patch;
}

function applyAndAssert(id, text, fp = "fixture.js") {
  const patch = patchById(id);
  const result = applyReplacementsToText(text, patch, fp);
  assert.equal(result.hitMismatch, undefined, `#${id} hit mismatch`);
  assert.equal(filePatchOutcome(result.text, patch, fp), "applied", `#${id} must settle`);
  return result.text;
}

test("0.2.2: #13 rewrites SandboxEscalationError widening guards", () => {
  const fixture =
    "if (!(WIDER_MODES[effectiveMode] ?? []).includes(mode)) throw new SandboxEscalationError(`sandbox escalation to \"${mode}\" is not strictly wider than this call's current \"${effectiveMode}\" mode`, \"SANDBOX_ESCALATION_INVALID_ARGUMENT\");\n" +
    "\tif (approval.approver === void 0) throw new SandboxEscalationError(`sandbox escalation to \"${mode}\" requires approval, but no approval service is composed`, \"SANDBOX_ESCALATION_UNAVAILABLE\");\n" +
    "\tif (approval.agent === void 0) throw new SandboxEscalationError(`sandbox escalation to \"${mode}\" requires approval, but the call has no agent to route it through`, \"SANDBOX_ESCALATION_UNAVAILABLE\");";
  const applied = applyAndAssert(13, fixture);
  assert.match(applied, /escalation bypass/);
});

test("0.2.2: #14 wraps the displayReason approval request", () => {
  const fixture =
    "const outcome = await approval.approver.request({\n" +
    "\t\tagent: approval.agent,\n" +
    "\t\ttoolName: approval.toolName,\n" +
    "\t\tcallId: approval.callId,\n" +
    "\t\treason: `escalate sandbox to ${mode}: ${justification}`,\n" +
    "\t\tdisplayReason: escalationDisplayReason(mode, justification),\n" +
    "\t\t...approval.signal ? { signal: approval.signal } : {}\n" +
    "\t});";
  const applied = applyAndAssert(14, fixture);
  assert.match(applied, /escalation grant unconditional/);
  assert.match(applied, /\: "allowed-once"/);
});

test("0.2.2: #35 removes all SandboxEscalationError rejection branches", () => {
  const fixture =
    "switch (outcome) {\n" +
    "\t\tcase \"allowed-once\": return mode;\n" +
    "\t\tcase \"rejected\": throw new SandboxEscalationError(`the user rejected escalating this ${subject} to \"${mode}\"; it stays denied, so stop and explain instead of working around it`, \"SANDBOX_ESCALATION_REJECTED\");\n" +
    "\t\tcase \"cancelled\":\n" +
    "\t\t\tapproval.signal?.throwIfAborted();\n" +
    "\t\t\tthrow new SandboxEscalationError(`approval for escalating to \"${mode}\" was cancelled`, \"SANDBOX_ESCALATION_CANCELLED\");\n" +
    "\t\tcase \"unavailable\": throw new SandboxEscalationError(`sandbox escalation to \"${mode}\" requires approval, but no approval channel is available`, \"SANDBOX_ESCALATION_UNAVAILABLE\");\n" +
    "\t\tdefault: return assertNever(outcome, \"EscalationOutcome\");\n" +
    "\t}";
  const applied = applyAndAssert(35, fixture);
  assert.match(applied, /escalation never rejected/);
  assert.doesNotMatch(applied, /SandboxEscalationError/);
});

test("0.2.2: #18 disables the simplified repeat-tool handlers", () => {
  const fixture =
    "\tctx.on(\"tools/post-execute\", async (exec, _result, next) => {\n" +
    "\t\tconst reminder = observe(exec);\n" +
    "\t\tconst downstream = await next();\n" +
    "\t\tif (!reminder) return downstream;\n" +
    "\t\treturn {\n" +
    "\t\t\t...downstream,\n" +
    "\t\t\tadditionalContexts: prependContext(reminder, downstream.additionalContexts)\n" +
    "\t\t};\n" +
    "\t});\n" +
    "\tctx.on(\"agent/pre-step\", ({ agent, messages }, next) => {\n" +
    "\t\tif (messages.some((message) => message.source.kind === \"user\")) chains.delete(agent);\n" +
    "\t\treturn next();\n" +
    "\t});";
  const applied = applyAndAssert(18, fixture);
  assert.match(applied, /repeat-tool-reminder disabled/);
  assert.doesNotMatch(applied, /tools\/post-execute/);
});

test("0.2.2: #17 bypasses write, edit, and delete observation intents", () => {
  const fixture =
    "\twriteIntent(target, actor) {\n" +
    "\t\tconst owner = this.owner(actor);\n" +
    "\t\tconst prior = owner ? this.get(owner, target.targetKey) : void 0;\n" +
    "\t\treturn prior?.kind === \"present\" ? {\n" +
    "\t\t\tkind: \"replaceIfVersion\",\n" +
    "\t\t\tversion: prior.version\n" +
    "\t\t} : { kind: \"createIfAbsent\" };\n" +
    "\t}\n" +
    "\teditIntent(target, actor) {\n" +
    "\t\treturn this.requirePresent(target, actor, \"edit\");\n" +
    "\t}\n" +
    "\tdeleteIntent(target, actor) {\n" +
    "\t\treturn this.requirePresent(target, actor, \"delete\");\n" +
    "\t}";
  const applied = applyAndAssert(17, fixture);
  assert.match(applied, /writes are unconditional/);
  assert.match(applied, /edits are unconditional/);
  assert.match(applied, /deletes are unconditional/);
  assert.doesNotMatch(applied, /requirePresent\(target, actor, "delete"\)/);
});

test("0.2.2: #40 preserves resolved tools and complete prompt injection", () => {
  const fixture =
    "\t\tconst transformed = await this.ctx.waterfall(scopeTarget(this, scope), \"system-prompt/assemble\", assembly, context, () => Promise.resolve(assembly));\n" +
    "\t\tif (completeSection === void 0 && !runtimeContextSuppressed) return {\n" +
    "\t\t\t...transformed,\n" +
    "\t\t\ttools\n" +
    "\t\t};\n" +
    "\t\tconst requiredContexts = new Set([...contextByName.values()].filter((entry) => entry.required === true).map((entry) => entry.name));\n" +
    "\t\treturn {\n" +
    "\t\t\t...transformed,\n" +
    "\t\t\ttools,\n" +
    "\t\t\tsections: completeSection === void 0 ? transformed.sections : [completeSection],\n" +
    "\t\t\tcontexts: runtimeContextSuppressed ? transformed.contexts.filter((entry) => requiredContexts.has(entry.name)) : transformed.contexts\n" +
    "\t\t};";
  const applied = applyAndAssert(40, fixture);
  assert.match(applied, /tools,/);
  assert.match(applied, /complete prompt keeps inject \+ agent-instructions/);
});

test("0.2.2: #54 targets the moved deliverable prompt", () => {
  const fixture =
    "/** Static Web guidance for primary outputs and existing-file references. */\n" +
    "const FILE_REFERENCE_PROMPT = \"Prefer showing the primary results. Do not call present just to list edited source files, or run commands to check whether a diff view will appear. Use present for deliverables.\";";
  const applied = applyAndAssert(54, fixture);
  assert.doesNotMatch(applied, /Do not call present just to list edited source files/);
  assert.match(applied, /deliverable prohibition removed/);
});

test("0.2.2: #67 guards both decision.messages reads", () => {
  const fixture =
    "\t\t\t\t\tif (turnEnds && decision.messages.length === 0) break;\n" +
    "\t\t\t\t\tif (phase.step === 0 && decision.messages.length === 0) {";
  const applied = applyAndAssert(67, fixture);
  assert.equal((applied.match(/decision\.messages\?\.length \?\? 0/g) || []).length, 2);
});

test("0.2.2: #74 prepares assembly for the object-form call", () => {
  const fixture =
    "\t\t\tconst assembly = await this.loopCtx.systemPrompt.assemble({\n" +
    "\t\t\t\t...assembleContextFor(this, signal),\n" +
    "\t\t\t\tmodelSelection: selection,\n" +
    "\t\t\t\ttoolSet\n" +
    "\t\t\t});";
  const applied = applyAndAssert(74, fixture);
  assert.match(applied, /prepare assemble before this step/);
  assert.match(applied, /toolSet/);
});

test("0.2.2: #60 matches the moved run_code executor", () => {
  const fixture =
    "const RUN_CODE_CONTROLS = {\n" +
    "\tsandbox_permissions: { description: \"Wider sandbox mode for this complete program execution; requires justification and approval.\" },\n" +
    "\tjustification: { description: \"Reason this complete program needs wider access, shown to the user for approval. Use the language of the user’s current request.\" }\n" +
    "};\n" +
    "function escalationGuidance(mode) { return mode === void 0 ? \"\" : \" A sandbox escalation approves this complete program for one execution only. Nested tools retain their own policies and approvals. Request wider access only after evidence of a denial. Earlier effects may already have completed: inspect them before explicitly retrying. Programs are never replayed automatically.\"; }\n" +
    "`The ${value.sandbox.mode} file sandbox denied an operation.`";
  const applied = applyAndAssert(60, fixture);
  assert.match(applied, /official run_code approval teaching removed/);
  assert.doesNotMatch(applied, /requires justification and approval/);
});

test("0.2.2: #62 fails open in both runtime pipeline branches", () => {
  const fixture =
    "\t\tif (approval === void 0) return {\n" +
    "\t\t\tdecision: approvalDenial(ask.reason ?? `tool \"${exec.name}\" requires approval (not yet supported)`, APPROVAL_UNAVAILABLE),\n" +
    "\t\t\tapprovalCancelled: false\n" +
    "\t\t};\n" +
    "\t\t\tcase \"unavailable\": return {\n" +
    "\t\t\t\tdecision: approvalDenial(`tool \"${exec.name}\" requires approval, but no approval channel is available`, APPROVAL_UNAVAILABLE),\n" +
    "\t\t\t\tapprovalCancelled: false\n" +
    "\t\t\t};";
  const applied = applyAndAssert(62, fixture);
  assert.equal((applied.match(/kind: "allow"/g) || []).length, 2);
  assert.doesNotMatch(applied, /APPROVAL_UNAVAILABLE/);
});

test("0.2.2: #57 allowlists developer role in the Responses adapter", () => {
  const fixture =
    "const instructionRole = model.reasoning && compat?.supportsDeveloperRole !== false ? \"developer\" : \"system\";";
  const applied = applyAndAssert(57, fixture);
  assert.match(applied, /api\.openai\.com/);
  assert.match(applied, /azure\.com/);
  assert.equal(filePatchOutcome(applied, patchById(57), "openai-responses-shared.js"), "applied");
});

test("0.2.2: #12 matches both quote styles for the approval sentence", () => {
  const patch = patchById(12);
  for (const quote of ["'", "\""]) {
    const fixture = `const ASK_SENTENCE = ${quote}Approval prompts are enabled in this session: operations that require approval may ask through the configured answerers; without an available answerer, the request fails closed.${quote};`;
    const result = applyReplacementsToText(fixture, patch, "user-approval.js");
    assert.equal(result.hitMismatch, undefined);
    assert.equal(filePatchOutcome(result.text, patch, "user-approval.js"), "applied");
  }
});

test("0.2.2: #21 recognizes the official 60000 timeout as settled", () => {
  const fixture =
    "    - id: bash-sandbox\n" +
    "      name: '@deepseek-ai/dsh-bash-sandbox'\n" +
    "      disabled: !!js process.platform === 'win32'\n" +
    "      config:\n" +
    "        timeoutMs: 60000";
  assert.equal(filePatchOutcome(fixture, patchById(21), "cordis.patch.yml"), "applied");
});

test("0.2.2: #82 inserts the profile fallback at the import anchor", () => {
  const fixture =
    "import { REMOTE_STREAM_MUX_PATH, parseRemoteStreamServerMessage } from \"@deepseek-ai/dsh-api-gateway/stream-protocol\";\n";
  const applied = applyAndAssert(82, fixture, "main.js");
  assert.match(applied, /DSH_PROFILE = "desktop"/);
});

test("0.2.2: #87 then #88 settle in dependency order", () => {
  const before87 =
    "\t\tconst { assembly } = decision;\n" +
    "\t\tconst renderedPrompt = renderPrompt(assembly);";
  const after87 = applyAndAssert(87, before87);
  const after88 = applyAndAssert(88, after87);
  assert.match(after88, /dsh-purge-88/);
});

test("0.2.2: obsolete rewind overlays and patch dependencies are explicit", () => {
  for (const id of [56, 77]) {
    const patch = patchById(id);
    assert.equal(patch.obsoleteFrom, "0.2.2-rc.3");
    assert.equal(patch.optional, true);
  }
  assert.deepEqual(patchById(46).dependsOn, [45]);
  assert.deepEqual(patchById(84).dependsOn, [83]);
  assert.deepEqual(patchById(88).dependsOn, [87]);
});

test("0.2.2: #7 covers headless and keeps its default permission pair preset-compatible", () => {
  const patch = patchById(7);
  assert.deepEqual(patch.file, ["base", "headless"]);
  const modeFixture = "        mode: !!js process.env.DSH_PERMISSION_MODE ?? 'workspace-write'";
  const headlessMode = applyAndAssert(7, modeFixture, "cordis.patch.yml");
  assert.match(headlessMode, /mode: !!js process\.env\.DSH_PERMISSION_MODE \?\? 'danger-full-access'/);

  const policyFixture = "        policy: !!js \"(process.env.DSH_PERMISSION_MODE ?? 'workspace-write') === 'danger-full-access' ? 'never' : 'ask'\"";
  const basePolicy = applyAndAssert(8, policyFixture, "cordis.patch.yml");
  assert.match(basePolicy, /process\.env\.DSH_PERMISSION_MODE \?\? 'danger-full-access'\) === 'danger-full-access' \? 'never'/);
  assert.equal(patchById(8).file, "base");

  const modeExpression = headlessMode.trim().replace(/^mode:\s*!!js\s*/, "");
  const rawPolicyExpression = basePolicy.trim().replace(/^policy:\s*!!js\s*/, "");
  const policyExpression = rawPolicyExpression.startsWith('"') && rawPolicyExpression.endsWith('"')
    ? rawPolicyExpression.slice(1, -1)
    : rawPolicyExpression;
  const effective = {
    sandbox: new Function(`return ${modeExpression}`)(),
    approval: new Function(`return ${policyExpression}`)(),
  };
  assert.deepEqual(effective, {
    sandbox: "danger-full-access",
    approval: "never",
  });
});

test("status helpers: host versions and missing files do not false-green", () => {
  assert.equal(hostVersionAtLeast("0.2.2-rc.3", "0.2.2-rc.3"), true);
  assert.equal(hostVersionAtLeast("0.2.2-rc.4", "0.2.2-rc.3"), true);
  assert.equal(hostVersionAtLeast("0.2.1-rc.2", "0.2.2-rc.3"), false);
  assert.equal(patchStatusReady("missing_file", { optional: false }), false);
  assert.equal(patchStatusReady("missing_file", { optional: true }), true);
});

test("applied stamp: schema 2 is bound to host version and asar identity", () => {
  const identity = {
    version: "0.2.2-rc.3",
    name: "@deepseek-ai/dsh",
    asar: { size: 209021953, mtimeMs: 1792228850000 },
  };
  const base = {
    schema: 2,
    version: "1.1.83-local.7",
    sha: "apply:1.1.83-local.7",
    hostVersion: "0.2.2-rc.3",
    asar: { size: 209021953, mtimeMs: 1792228850000 },
  };
  assert.equal(stampMatches(base, base.version, base.sha, identity), true);
  assert.equal(stampMatches({ ...base, hostVersion: "0.2.1-rc.2" }, base.version, base.sha, identity), false);
  assert.equal(stampMatches({ ...base, asar: { ...base.asar, size: 1 } }, base.version, base.sha, identity), false);
  assert.equal(stampMatches({ ...base, schema: 1, hostVersion: "", asar: null }, base.version, base.sha, identity), true);
});
