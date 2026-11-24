// One git writer per linked repo at a time: a fetch, or a push from its forward to the original until
// receive-pack has updated the refs. A fetch in between would move a ref that receive-pack is about to
// update, and the push would fail after the original took it.
const tails = new Map<number, Promise<void>>();

export async function lockRepo(id: number) {
  const before = tails.get(id) ?? Promise.resolve();
  let release!: () => void;
  const done = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = before.then(() => done);
  tails.set(id, tail);
  void tail.then(() => {
    if (tails.get(id) === tail) tails.delete(id);
  });
  await before;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    release();
  };
}
