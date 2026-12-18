// Each module must finish installing its globals before the next one runs.
export function createRuntimeLoader(steps) {
  let next = 0;
  let pending;
  async function run() {
    while (next < steps.length) {
      await steps[next]();
      next++;
    }
  }
  return () => {
    pending ??= run().catch((error) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

// Desktop injects classic scripts before the application entry.
export const loadImportRuntime = createRuntimeLoader(
  import.meta.env?.DESKTOP_ENGINE_PRELOADED
    ? []
    : [
        () => import("../xyzw/cocos2d-js-min.js"),
        () => import("../xyzw/game-defines.js"),
        () => import("../xyzw/index.js"),
      ],
);

export function needsFormRuntime(method) {
  return method === "wxQrcode" || method === "mobile";
}

export function needsAccountRuntime(accounts) {
  return accounts.some(
    (account) => account.combUser || account.importMethod === "wxForceLogout",
  );
}
