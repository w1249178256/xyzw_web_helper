import assert from "node:assert/strict";
import test from "node:test";
import { installTheme, useTheme } from "../src/composables/useTheme.js";
function element() {
  const attrs = new Map();
  return {
    attrs,
    classList: { toggle: (key, value) => attrs.set(key, value) },
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (key) => attrs.delete(key),
  };
}
function fixture(value) {
  const document = { body: element(), documentElement: element() };
  const listeners = new Map();
  const events = {
    addEventListener: (k, cb) => listeners.set(k, cb),
    removeEventListener: (k, cb) => {
      assert.equal(listeners.get(k), cb);
      listeners.delete(k);
    },
  };
  const win = {
    ...events,
    document,
    localStorage: { getItem: () => value },
    matchMedia: () => ({ ...events, matches: true }),
  };
  const stop = installTheme(win);
  return { document, listeners, stop, ...useTheme() };
}
test("auto preference follows OS changes, storage overrides and cleanup", () => {
  const { document, listeners, stop, isDark, preference } = fixture("auto");
  assert.equal(preference.value, "auto");
  assert.equal(isDark.value, true);
  assert.equal(document.body.attrs.get("arco-theme"), "dark");
  listeners.get("change")({ matches: false });
  assert.equal(isDark.value, false);
  listeners.get("storage")({ key: "theme", newValue: "light" });
  listeners.get("change")({ matches: true });
  assert.equal(isDark.value, false);
  assert.equal(document.documentElement.attrs.get("dark"), false);
  listeners.get("storage")({ key: "theme", newValue: "auto" });
  assert.equal(isDark.value, true);
  listeners.get("storage")({ key: "theme", newValue: "dark" });
  listeners.get("change")({ matches: false });
  assert.equal(isDark.value, true);
  listeners.get("storage")({ key: null, newValue: null });
  assert.equal(isDark.value, false);
  stop();
  assert.equal(listeners.size, 0);
});
test("unrecognized saved preference falls back to the system appearance", () => {
  const { preference, isDark, stop } = fixture("other");
  assert.equal(preference.value, "auto");
  assert.equal(isDark.value, true);
  stop();
});
