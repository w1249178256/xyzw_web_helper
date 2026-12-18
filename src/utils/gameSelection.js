export function toggleTokenSelection(current, tokenId, checked) {
  const next = new Set(current);
  if (checked) next.add(tokenId);
  else next.delete(tokenId);
  return next;
}

export function selectAllTokenIds(tokens, current = [], checked = true) {
  const next = new Set(current);
  for (const { id } of tokens) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  return next;
}

export function pruneTokenSelection(current, tokens) {
  const available = new Set(tokens.map((token) => token.id));
  return new Set([...current].filter((tokenId) => available.has(tokenId)));
}
