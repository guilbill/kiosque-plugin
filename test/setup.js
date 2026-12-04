// Some Node versions ship a built-in `localStorage`/`sessionStorage` global
// that shadows the DOM's storage and doesn't implement the full Storage
// interface (e.g. no `.clear()`, invalid without a `--localstorage-file`
// path). Replace the bare globals with a tiny in-memory Storage
// implementation so tests get a real, working Storage regardless of the
// Node version running them.
class MemoryStorage {
  #data = new Map();

  getItem(key) {
    return this.#data.has(key) ? this.#data.get(key) : null;
  }

  setItem(key, value) {
    this.#data.set(key, String(value));
  }

  removeItem(key) {
    this.#data.delete(key);
  }

  clear() {
    this.#data.clear();
  }

  key(index) {
    return [...this.#data.keys()][index] ?? null;
  }

  get length() {
    return this.#data.size;
  }
}

globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();
