// New pages open before the server has them. Saves to such a page wait here until its create is done.
const pending = new Map<string, Promise<unknown>>();

export function trackCreate(pageId: string, created: Promise<unknown>) {
  pending.set(pageId, created);
  const done = () => pending.delete(pageId);
  created.then(done, done);
}

export function afterCreate(pageId: string): Promise<void> {
  return (pending.get(pageId) ?? Promise.resolve()).then(
    () => undefined,
    () => undefined,
  );
}
