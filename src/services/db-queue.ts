/** Uma operação de banco por vez, para uma gravação nunca cruzar com a exclusão. */
let queue: Promise<void> = Promise.resolve();
export function serialDatabase(fn: () => Promise<void>): Promise<void> {
  const next = queue.then(fn);
  queue = next.catch(() => {});
  return next;
}
