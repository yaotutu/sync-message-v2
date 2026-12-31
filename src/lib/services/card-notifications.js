// Next.js bundles route handlers separately, so they share listeners through the Node.js process.
const key = Symbol.for('sync-message.card-notifications');
const listenersByOwner = globalThis[key] ??= new Map();

export function subscribeToCardChanges(username, listener) {
  const listeners = listenersByOwner.get(username) ?? new Set();
  listeners.add(listener);
  listenersByOwner.set(username, listeners);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) listenersByOwner.delete(username);
  };
}

export function notifyCardChanges(username) {
  for (const listener of listenersByOwner.get(username) ?? []) listener();
}
