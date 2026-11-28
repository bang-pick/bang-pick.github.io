import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';

const file = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const data = await import(`data:text/javascript;base64,${Buffer.from(await file('scripts/personality-data.js')).toString('base64')}`);
const html = await file('personality/index.html');
const labels = [...html.matchAll(/<span data-copy="([^"]+)">([^<]*)<\/span>/g)].map(([, key, value]) => ({ dataset: { copy: key }, textContent: value }));
const translations = await file('scripts/language.js');
for (const { dataset: { copy } } of labels.filter(({ dataset }) => /^resultAxis\d/.test(dataset.copy))) {
  assert(translations.includes(`"personality.${copy}"`), `Missing Japanese result copy: ${copy}`);
}
for (let axis = 0; axis < 8; axis++) {
  for (const direction of ['Positive', 'Negative', 'Neutral']) {
    assert(translations.includes(`"personality.detail${axis}${direction}"`));
  }
}
const handlers = {};
const documentHandlers = {};
const status = { textContent: '' };
const field = { focus() {}, select() { this.selected = true; } };
const app = { innerHTML: '', addEventListener: (name, fn) => { handlers[name] = fn; }, querySelector: (selector) => selector === '.personality-share-status' ? status : selector === '#personality-share-url' ? field : { disabled: false, focus() {} } };
const saved = new Map();
const choices = data.questions.map(([, text]) => text.ko.length - 1);
const hash = `#result=${choices.join('')}`;
globalThis.document = {
  querySelector: (selector) => selector === '#personality-app' ? app : { content: { querySelectorAll: () => labels } },
  addEventListener: (name, fn) => { documentHandlers[name] = fn; }, fonts: { ready: Promise.resolve() },
};
globalThis.window = { location: { href: `https://example.test/personality/${hash}`, hash }, addEventListener() {}, scrollTo() {} };
globalThis.history = { replaceState() {} };
globalThis.localStorage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
let language = 'ko';
const japanese = Object.fromEntries([...translations.matchAll(/"(personality\.[^"]+)":\s*"([^"]*)"/g)].map(([, key, value]) => [key, value]));
globalThis.personalityTestImports = {
  getLanguage: () => language, bandName: (band) => band.name, characterName: (character) => character.name,
  t: (key) => japanese[key] ?? key, current: data,
  characterLines: Object.fromEntries(['chihaya-anon', 'nagasaki-soyo', 'takamatsu-tomori', 'shiina-taki', 'kaname-rana', 'toyama-kasumi'].map((id) => [id, { ko: '한국어 대사', ja: '日本語のセリフ' }])),
  bands: ['test', 'test2', 'test3'].map((id) => ({ id, name: id, color: '#000', logo: 'test.png' })),
  characters: ['chihaya-anon', 'nagasaki-soyo', 'takamatsu-tomori', 'shiina-taki', 'kaname-rana', 'toyama-kasumi'].map((id, index) => ({ id, band: index < 4 ? 'test' : index === 4 ? 'test2' : 'test3', name: id, japanese: id, image: 'test.png', color: '#000', part: 'Gt.' })),
  fitPosterPreview() {}, savePosterImage() {},
};
const source = (await file('scripts/personality.js')).replace(/^import .*;\s*$/gm, '').replace(/^/, 'const { getLanguage, bandName, characterName, t, current, characterLines, bands, characters, fitPosterPreview, savePosterImage } = globalThis.personalityTestImports;\n');
await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
assert.equal((app.innerHTML.match(/class="personality-axis"/g) || []).length, axesCount());
assert(!app.innerHTML.includes('personality-axis-character'));
assert(!app.innerHTML.includes('personality-print-legend'));
assert(!app.innerHTML.includes('personality-result-intro'));
assert(app.innerHTML.includes('상대의 반응과 자신의 생각을 두루 살피면서 의견을 전하는 두 방식도 고르게 선택하셨네요.'));
assert.equal((app.innerHTML.match(/class="personality-axis-description"/g) || []).length, 8);
assert.equal((app.innerHTML.match(/class="personality-radar"/g) || []).length, 1);
assert(app.innerHTML.includes('8가지 성향 자세히 보기'));
assert(app.innerHTML.includes('나의 선택: 두 방향 사이'));
assert(app.innerHTML.includes('class="personality-radar-middle"'));
assert.equal((app.innerHTML.match(/class="personality-radar-number"/g) || []).length, 8);
assert(!app.innerHTML.split('<div id="poster-preview"')[1].includes('class="personality-radar"'));
assert.equal((app.innerHTML.match(/class="personality-match"/g) || []).length, 8);
assert(!app.innerHTML.includes('personality-band-match'));
assert(!app.innerHTML.includes('personality-band-result'));
assert.equal((app.innerHTML.match(/class="personality-result-caption"/g) || []).length, 4);
assert(app.innerHTML.includes('나와 어울리는 방캐'));
assert(app.innerHTML.includes('제작자의 주관이 섞여있습니다.'));
assert(app.innerHTML.includes(`result=${choices.join('')}`));
assert.equal((app.innerHTML.match(/한국어 대사/g) || []).length, 2);
const icon = { innerHTML: '' };
const button = { dataset: { action: 'copy' }, querySelector: () => icon, setAttribute: (name, value) => { button[name] = value; } };
let copiedUrl;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (value) => { copiedUrl = value; } } } });
await handlers.click({ target: { closest: () => button } });
assert.equal(copiedUrl, `https://example.test/personality/${hash}`);
assert(icon.innerHTML.includes('M20 6 9 17l-5-5'));
assert.equal(button['aria-label'], '링크 복사 완료');
assert.equal(status.textContent, '');
globalThis.navigator.clipboard.writeText = async () => { throw new Error('clipboard unavailable'); };
await handlers.click({ target: { closest: () => button } });
assert(icon.innerHTML.includes('<rect'));
assert.equal(field.selected, true);
assert.equal(status.textContent, '주소 선택 완료');
language = 'ja';
documentHandlers['app-language-change']();
assert.equal((app.innerHTML.match(/日本語のセリフ/g) || []).length, 2);
assert(app.innerHTML.includes('相手の反応とご自分の考えの両方に目を向けながら、意見の伝え方もどちらかに偏っていませんわね。'));
assert(app.innerHTML.includes('あなたと相性のいいキャラクター'));
assert(app.innerHTML.includes('制作者の主観が含まれています。'));
assert(app.innerHTML.includes('8つの傾向を詳しく見る'));
assert(app.innerHTML.includes('自分の選択: 両方の中間'));
assert(!app.innerHTML.includes('personality.detail'));
language = 'ko';

await handlers.click({ target: { closest: () => ({ dataset: { action: 'restart' } }) } });
assert(app.innerHTML.includes('data-action="start"'));
assert.equal(JSON.parse(saved.get('bang-pick-personality-20261128-32')).screen, 'intro');
const click = (action) => handlers.click({ target: { closest: () => ({ dataset: { action } }) } });
await click('start');
for (let i = 0; i < data.questions.length; i++) {
  const [axis, question] = data.questions[i];
  if (Array.isArray(axis)) {
    assert(app.innerHTML.includes('value="3"'));
    assert(!app.innerHTML.includes('value="4"'));
  }
  const answer = question.ko.length - 1;
  handlers.change({ target: { name: 'answer', value: String(answer) } });
  await click('next');
  assert.equal(JSON.parse(saved.get('bang-pick-personality-20261128-32')).answers[i], answer);
  if (i < data.questions.length - 1) {
    await click('previous');
    assert(app.innerHTML.includes(`value="${answer}" checked`));
    await click('next');
  }
}
console.log('Personality result-link, restart and combined-choice progress passed.');

function axesCount() { return 4 * 2; }
