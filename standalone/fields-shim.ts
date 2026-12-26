// Standalone shim for the actionFields macro: returns empty input
// props (the standalone server validates args itself).
export function actionFields<T>(): T {
  const leaf = {};
  const proxy: unknown = new Proxy(leaf, {
    get: () => proxy,
  });
  return proxy as T;
}
