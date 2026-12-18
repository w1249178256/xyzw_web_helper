const permanentMethods = new Set([
  "url",
  "bin",
  "wxQrcode",
  "mobile",
  "wxForceLogout",
]);

export function isPermanentToken(token) {
  return (
    Boolean(token.upgradedToPermanent) ||
    permanentMethods.has(token.importMethod)
  );
}

const connectionStates = {
  connected: { label: "已连接", tone: "online" },
  connecting: { label: "连接中", tone: "pending" },
  authenticating: { label: "登录中", tone: "pending" },
  disconnecting: { label: "断开中", tone: "pending" },
  disconnected: { label: "已断开", tone: "offline" },
  error: { label: "连接错误", tone: "error" },
};

export function connectionDisplay(status, authenticated) {
  if (status === "connected" && !authenticated)
    return connectionStates.authenticating;
  return connectionStates[status] ?? connectionStates.disconnected;
}

export function maskToken(value) {
  if (!value) return "—";
  if (typeof value !== "string" || value.length <= 8) return "••••";
  return `${value.slice(0, 4)}***${value.slice(-4)}`;
}

export function formatTokenTime(value) {
  if (value == null || value === "") return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString("zh-CN") : "—";
}

export function filterAccounts(accounts, query) {
  const term = query.trim().toLowerCase();
  if (!term) return accounts;
  return accounts.filter(({ name, server, remark }) =>
    [name, server, remark].some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(term),
    ),
  );
}

// Resolve both ends against the current display order, even after a cross-tab change.
export function moveToken(tokens, sourceId, targetId) {
  if (sourceId == null || sourceId === targetId) return tokens;
  const from = tokens.findIndex((token) => token.id === sourceId);
  const to = tokens.findIndex((token) => token.id === targetId);
  if (from < 0 || to < 0) return tokens;
  const result = [...tokens];
  result.splice(from, 1);
  result.splice(to, 0, tokens[from]);
  return result;
}
