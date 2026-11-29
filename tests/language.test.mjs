import { strict as assert } from 'node:assert';
import { readFile, readdir } from 'node:fs/promises';

const source = await readFile(new URL('../scripts/language.js', import.meta.url), 'utf8');
const header = await readFile(new URL('../shared-layout.html', import.meta.url), 'utf8');
assert.match(header, /data-page="personality" data-i18n="nav\.personality"/);

const scriptNames = await readdir(new URL('../scripts/', import.meta.url));
const languageImports = new Set();
for (const name of scriptNames.filter((name) => name.endsWith('.js'))) {
  const script = await readFile(new URL(`../scripts/${name}`, import.meta.url), 'utf8');
  for (const match of script.matchAll(/\.\/language\.js\?v=([^'"]+)/g)) languageImports.add(match[1]);
}
assert.equal(languageImports.size, 1);

const link = { dataset: { i18n: 'nav.personality' }, textContent: '성향 테스트', getAttribute: () => null };
const toggle = { setAttribute() {} };
const handlers = {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = {
  documentElement: {},
  querySelectorAll: () => [link],
  querySelector: () => toggle,
  addEventListener: (name, handler) => { handlers[name] = handler; },
  dispatchEvent() {},
};
await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const click = () => handlers.click({ target: { closest: () => toggle } });
click();
assert.equal(link.textContent, 'キャラクターテスト');
assert.equal(document.documentElement.lang, 'ja');
click();
assert.equal(link.textContent, '성향 테스트');
assert.equal(document.documentElement.lang, 'ko');
