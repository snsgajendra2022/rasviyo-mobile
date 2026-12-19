const sec = new Map<string, string>();
export const setItemAsync = jest.fn(async (k: string, v: string) => {
  sec.set(k, v);
});
export const getItemAsync = jest.fn(async (k: string) => sec.get(k) ?? null);
export const deleteItemAsync = jest.fn(async (k: string) => {
  sec.delete(k);
});
