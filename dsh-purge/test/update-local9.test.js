import assert from "node:assert/strict";
import test from "node:test";
import {
  UPDATE_COPY_NAMES,
  checkUpdate,
} from "../lib/update.js";

test("self-update copies every runtime directory required by package.json.files", () => {
  for (const name of ["presets", "skills", "scripts"]) {
    assert.equal(UPDATE_COPY_NAMES.includes(name), true, name);
  }
  assert.equal(UPDATE_COPY_NAMES.includes("lib"), true);
  assert.equal(UPDATE_COPY_NAMES.includes("package.json"), true);
});

test("local builds fail closed instead of updating from the public upstream", async () => {
  const result = await checkUpdate();
  assert.equal(result.ok, false);
  assert.equal(result.maintenance, "private-local");
  assert.equal(result.hasUpdate, false);
  assert.match(result.error, /private dsh-purge build/i);
});
