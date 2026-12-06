// Loads one of the extension's plain scripts into a sandbox and returns the
// named top-level bindings, so tests can call them without a browser.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Any property is a function that returns another stub, so chrome.x.y.addListener() is a no-op.
const stub = () => new Proxy(function () {}, { get: () => stub(), apply: () => stub() });

export function load(file, names) {
  const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const ctx = vm.createContext({ chrome: stub(), document: stub(), window: stub(), URL, Date, Set, Math });
  return vm.runInContext(`${src}\n;({ ${names.join(', ')} })`, ctx);
}
