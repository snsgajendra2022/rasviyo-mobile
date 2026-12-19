const store = new Map<string, string>();
export default {
  getItem: jest.fn(async (k: string) => store.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => {
    store.set(k, v);
  }),
  removeItem: jest.fn(async (k: string) => {
    store.delete(k);
  }),
};
