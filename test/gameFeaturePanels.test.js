import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as Vue from "vue";
import { compileScript, parse } from "vue/compiler-sfc";

// Compile only the navigation shells. Never import the real store, transports or game cards.
async function component(path, dependencies = {}, globals = {}) {
  const file = new URL(`../src/${path}`, import.meta.url);
  const { descriptor } = parse(await readFile(file, "utf8"), {
    filename: path,
  });
  const { content } = compileScript(descriptor, {
    id: "offline",
    inlineTemplate: true,
  });
  const { outputText } = ts.transpileModule(content, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    ...globals,
    require(name) {
      if (name === "vue") return Vue;
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      if (name.endsWith(".vue")) return globals.card(name);
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return exports.default;
}

function mount(t, root) {
  const node = (type) => ({ type, style: {}, children: [], props: {} });
  const remove = (child) => {
    if (child.parent)
      child.parent.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = null;
  };
  const renderer = Vue.createRenderer({
    createComment: node,
    createText: node,
    createElement: node,
    remove,
    patchProp(el, key, _, value) {
      el.props[key] = value;
    },
    insert(el, parent, anchor) {
      remove(el);
      el.parent = parent;
      parent.children.splice(
        anchor ? parent.children.indexOf(anchor) : parent.children.length,
        0,
        el,
      );
    },
    parentNode: (el) => el.parent,
    nextSibling(el) {
      return el.parent?.children[el.parent.children.indexOf(el) + 1];
    },
    setElementText(el, text) {
      el.text = text;
    },
    setText(el, text) {
      el.text = text;
    },
  });
  const app = renderer.createApp(root);
  for (const name of [
    "n-tabs",
    "n-tab-pane",
    "n-radio-group",
    "n-radio-button",
    "n-button",
    "n-icon",
  ])
    app.component(name, {
      render() {
        return Vue.h(name, null, this.$slots.default?.());
      },
    });
  const tree = node("root");
  app.mount(tree);
  let mounted = true;
  function unmount() {
    if (mounted) app.unmount();
    mounted = false;
  }
  t.after(unmount);
  function all(type, el = tree) {
    return [
      ...(el.type === type ? [el] : []),
      ...el.children.flatMap((child) => all(type, child)),
    ];
  }
  async function select(value, control = "n-tabs", index = 0) {
    all(control)[index].props["onUpdate:value"](value);
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { all, select, unmount };
}

async function statusPage(t) {
  const saved = new Map([["club_warrank_style", "style2"]]);
  const loads = [];
  const mounts = [];
  const unmounts = [];
  const globals = {
    localStorage: {
      getItem: (key) => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    },
    card(path) {
      const name = path.split("/").at(-1).replace(".vue", "");
      loads.push(name);
      return {
        name,
        setup() {
          Vue.onMounted(() => mounts.push(name));
          Vue.onUnmounted(() => unmounts.push(name));
          return () => Vue.h(name);
        },
      };
    },
  };
  const panels = await component(
    "components/GameStatus/GameStatusPanels.vue",
    {},
    globals,
  );
  const cards = {};
  const shells = { "./GameStatus/GameStatusPanels.vue": panels };
  for (const name of ["ToolCards", "ActivityCards"]) {
    const shell = await component(
      `components/GameStatus/${name}.vue`,
      {},
      globals,
    );
    cards[name] = loads.splice(0);
    Object.defineProperty(shells, `./GameStatus/${name}.vue`, {
      get() {
        loads.push(name, ...cards[name]);
        return shell;
      },
    });
  }
  const page = await component("components/GameStatus.vue", shells, globals);
  const props = Vue.reactive({ accountId: "a", towerId: 4499 });
  return {
    ...mount(t, () => Vue.h(page, props)),
    saved,
    loads,
    mounts,
    unmounts,
    props,
  };
}

test("only daily cards mount on entry, returning to a tool retains its instance until the account changes", async (t) => {
  const { all, select, loads, mounts, unmounts, props } = await statusPage(t);
  assert.equal(all("n-tab-pane").length, 10);
  assert.equal(loads.length, 8);
  assert.ok(!loads.includes("ToolCards"));
  assert.notEqual(all("TowerStatus")[0].style.display, "none");
  props.towerId = 4500;
  await Vue.nextTick();
  assert.equal(all("TowerStatus")[0].style.display, "none");
  await select("tools");
  await select("activity");
  await select("daily");
  await select("tools");
  assert.equal(mounts.filter((name) => name === "Unlimitedlineup").length, 1);
  assert.equal(all("Unlimitedlineup").length, 1);
  assert.ok(!unmounts.includes("MonthlyTasksCard"));
  props.accountId = "b";
  await Vue.nextTick();
  assert.ok(unmounts.includes("MonthlyTasksCard"));
  assert.ok(unmounts.includes("Unlimitedlineup"));
});

test("only active subpanels load, each style uses its own preference and live views release on exit", async (t) => {
  const { all, select, loads, mounts, unmounts, saved } = await statusPage(t);
  await select("saltFieldGroup");
  assert.ok(loads.includes("ClubWarrankV2"));
  assert.ok(!loads.includes("ClubWarrank"));
  await select("style1", "n-radio-group");
  assert.equal(saved.get("club_warrank_style"), "style1");
  await select("legionWarMap", "n-tabs", 1);
  await select("peachGroup");
  assert.ok(unmounts.includes("LegionWarMap"));
  await select("style2", "n-radio-group");
  assert.equal(saved.get("peach_info_style"), "style2");
  assert.equal(saved.get("club_warrank_style"), "style1");
  await select("rankGroup");
  assert.equal(all("n-tab-pane").length, 15);
  assert.ok(!loads.includes("TopRankListPageCard"));
  await select("toprank", "n-tabs", 1);
  await select("daily");
  await select("rankGroup");
  assert.equal(all("TopRankListPageCard").length, 1);
  assert.equal(
    mounts.filter((name) => name === "TopRankListPageCard").length,
    1,
  );
  await select("apexChallengeGroup");
  await select("daily");
  assert.ok(unmounts.includes("ApexChallenge"));
});

async function featurePage(t, connected = false) {
  const timers = new Set();
  const sent = [];
  let finish;
  const store = Vue.reactive({
    selectedToken: { id: "a", name: "fixture" },
    wsConnections: { a: { status: connected ? "connected" : "disconnected" } },
    getWebSocketStatus: (id) => store.wsConnections[id]?.status,
    createWebSocketConnection() {},
    sendMessage: (id, cmd) => sent.push([id, cmd]),
    sendMessageWithPromise: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    setBattleVersion: (value) => sent.push(value),
  });
  const empty = { render: () => null };
  const page = await component(
    "views/GameFeatures.vue",
    {
      "@/stores/tokenStore": { useTokenStore: () => store },
      "@/components/GameStatus.vue": empty,
      "@vicons/ionicons5": { CloudDone: empty },
      "naive-ui": { useMessage: () => ({ info() {}, success() {} }) },
      "vue-router": { useRouter: () => ({}) },
    },
    {
      setTimeout: (fn) => {
        timers.add(fn);
        return fn;
      },
      clearTimeout: (fn) => timers.delete(fn),
    },
  );
  return { ...mount(t, page), timers, sent, store, finish };
}

test("switching accounts or leaving the page cancels delayed initialization without closing shared connections", async (t) => {
  const { timers, store, sent, unmount } = await featurePage(t);
  assert.equal(timers.size, 1);
  store.selectedToken = { id: "b", name: "next" };
  assert.equal(timers.size, 0);
  store.wsConnections.b = { status: "connected" };
  await Vue.nextTick();
  assert.deepEqual(sent, [["b", "legion_getinfo"]]);
  unmount();
  const other = await featurePage(t);
  other.unmount();
  assert.equal(other.timers.size, 0);
});

test("a late initialization response from a replaced connection cannot overwrite current state", async (t) => {
  const { store, sent, finish } = await featurePage(t, true);
  assert.deepEqual(
    sent.map(([, cmd]) => cmd),
    [
      "legion_getinfo",
      "role_getroleinfo",
      "tower_getinfo",
      "evotower_getinfo",
      "presetteam_getinfo",
    ],
  );
  store.wsConnections.a = { status: "connected" };
  finish({ battleData: { version: 12 } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 5);
});
