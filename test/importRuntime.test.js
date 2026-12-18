import assert from "node:assert/strict";
import test from "node:test";
import {
  createRuntimeLoader,
  needsAccountRuntime,
  needsFormRuntime,
} from "../src/utils/importRuntime.js";

test("concurrent visits wait for the same ordered runtime installation", async () => {
  const steps = [];
  const ready = Promise.withResolvers();
  const load = createRuntimeLoader([
    async () => {
      steps.push("start");
      await ready.promise;
      steps.push("ready");
    },
    () => steps.push("second"),
    () => steps.push("third"),
  ]);
  assert.deepEqual(steps, []);
  const first = load();
  const second = load();
  assert.deepEqual(steps, ["start"]);
  ready.resolve();
  await Promise.all([first, second]);
  await load();
  assert.deepEqual(steps, ["start", "ready", "second", "third"]);
});

test("a failed step blocks dependents and can be retried without reinstalling prerequisites", async () => {
  const steps = [];
  let offline = true;
  const load = createRuntimeLoader([
    () => steps.push(1),
    () => {
      steps.push(2);
      if (offline) throw new Error("offline");
    },
    () => steps.push(3),
  ]);
  await assert.rejects(load(), /offline/);
  assert.deepEqual(steps, [1, 2]);
  offline = false;
  await load();
  assert.deepEqual(steps, [1, 2, 2, 3]);
});

test("ordinary forms and account lists skip the optional runtime", () => {
  const methods = ["manual", "url", "wxQrcode", "mobile", "bin", "singlebin"];
  assert.deepEqual(methods.filter(needsFormRuntime), ["wxQrcode", "mobile"]);
  assert.equal(needsAccountRuntime([]), false);
  const regular = methods.map((importMethod) => ({ importMethod }));
  assert.equal(needsAccountRuntime(regular), false);
  assert.equal(needsAccountRuntime([...regular, { combUser: {} }]), true);
  assert.equal(needsAccountRuntime([{ importMethod: "wxForceLogout" }]), true);
});
