const proxy = new Proxy(
  {},
  {
    get: (_target, prop) => () => String(prop),
  }
);
module.exports = proxy;
