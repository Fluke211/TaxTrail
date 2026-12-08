// Web-render stub for native-only modules (scratch only, never in the app).
const fn = function () { return Promise.resolve(null); };
const handler = {
  get(target, prop) {
    if (prop === '__esModule') return true;
    if (prop === Symbol.toPrimitive) return () => '';
    if (prop === 'then') return undefined;
    if (prop === 'default') return proxy;
    return proxy;
  },
  apply() { return Promise.resolve(null); },
  construct() { return proxy; },
};
const proxy = new Proxy(fn, handler);
module.exports = proxy;
