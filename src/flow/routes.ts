export const noteIds = ['mempool', 'confirmations', 'fees', 'space', 'time', 'parents'] as const;
export function noteFromLocation(): number | undefined {
  const match = /^#bitcoin\/([a-z]+)$/.exec(location.hash);
  const index = match ? noteIds.findIndex(id => id === match[1]) : -1;
  return index >= 0 ? index : undefined;
}
export function setNoteLocation(index: number, replace = false): void {
  const url = new URL(location.href); url.hash = `bitcoin/${noteIds[Math.max(0, Math.min(5, index))]}`;
  if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', url);
}
export function clearNoteLocation(): void {
  const url = new URL(location.href); url.hash = ''; history.replaceState(null, '', url);
}
export function setGameLocation(): void {
  const url = new URL(location.href); url.searchParams.delete('prototype'); url.searchParams.set('play', '1');
  if (url.href !== location.href) history.replaceState(null, '', url);
}
