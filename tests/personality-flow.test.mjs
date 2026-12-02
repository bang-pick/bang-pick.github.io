import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';

const file = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const data = await import(`data:text/javascript;base64,${Buffer.from(await file('scripts/personality-data.js')).toString('base64')}`);
const html = await file('personality/index.html');
const labels = [...html.matchAll(/<span data-copy="([^"]+)">([^<]*)<\/span>/g)].map(([, key, value]) => ({ dataset: { copy: key }, textContent: value }));
const translations = await file('scripts/language.js');
for (let axis = 0; axis < 8; axis++) {
  assert(translations.includes(`"personality.axis${axis}"`));
}
const handlers = {};
const documentHandlers = {};
const status = { textContent: '' };
const field = { focus() {}, select() { this.selected = true; } };
const printPoster = {};
const shareElements = {
  '.personality-share-status': status,
  '#personality-share-url': field,
  '#personality-print-template': { content: { firstElementChild: printPoster } },
};
const app = { innerHTML: '', addEventListener: (name, fn) => { handlers[name] = fn; }, querySelector: (selector) => shareElements[selector] ?? { disabled: false, focus() {} } };
const saved = new Map();
const choices = data.questions.map(([, text]) => text.ko.length - 1);
const hash = `#result=v4-${choices.join('')}`;
globalThis.document = {
  querySelector: (selector) => selector === '#personality-app' ? app : { content: { querySelectorAll: () => labels } },
  addEventListener: (name, fn) => { documentHandlers[name] = fn; }, fonts: { ready: Promise.resolve() },
};
globalThis.window = { location: { href: `https://example.test/personality/${hash}`, hash }, addEventListener() {}, scrollTo() {} };
globalThis.history = { replaceState() {} };
globalThis.localStorage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
let language = 'ko';
const japanese = Object.fromEntries([...translations.matchAll(/"(personality\.[^"]+)":\s*"([^"]*)"/g)].map(([, key, value]) => [key, value]));
let exported;
globalThis.personalityTestImports = {
  getLanguage: () => language, characterName: (character) => character.name,
  t: (key) => japanese[key] ?? key, current: data,
  characterLines: Object.fromEntries(['chihaya-anon', 'nagasaki-soyo', 'takamatsu-tomori', 'shiina-taki', 'kaname-rana', 'toyama-kasumi'].map((id) => [id, { ko: '한국어 대사', ja: '日本語のセリフ' }])),
  characters: ['chihaya-anon', 'nagasaki-soyo', 'takamatsu-tomori', 'shiina-taki', 'kaname-rana', 'toyama-kasumi'].map((id, index) => ({ id, band: index < 4 ? 'test' : index === 4 ? 'test2' : 'test3', name: id, japanese: id, image: 'test.png', color: '#000', part: 'Gt.' })),
  savePosterImage(filename, { source }) { exported = { filename, source }; },
};
const source = (await file('scripts/personality.js')).replace(/^import .*;\s*$/gm, '').replace(/^/, 'const { getLanguage, characterName, t, current, characterLines, characters, savePosterImage } = globalThis.personalityTestImports;\n') + '\nglobalThis.testPairDescription = pairDescription; globalThis.testSimilarDescription = similarDescription;';
await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
assert.equal((app.innerHTML.match(/class="personality-axis"/g) || []).length, axesCount());
assert(!app.innerHTML.includes('personality-axis-character'));
assert(!app.innerHTML.includes('personality-print-legend'));
assert(!app.innerHTML.includes('personality-result-intro'));
assert(!app.innerHTML.includes('personality-axis-description'));
assert.equal((app.innerHTML.match(/class="personality-axis-number"/g) || []).length, 16);
assert.equal((app.innerHTML.match(/class="personality-axis-score">0<\/span>/g) || []).length, 16);
assert.equal((app.innerHTML.match(/class="personality-shape-numbers"/g) || []).length, 4);
for (let i = 1; i <= 8; i++) {
  assert.equal((app.innerHTML.match(new RegExp(`class="personality-axis-number">${i}</span>`, 'g')) || []).length, 2);
  assert.equal((app.innerHTML.match(new RegExp(`dominant-baseline="central">${i}</text>`, 'g')) || []).length, 4);
}
assert(!app.innerHTML.includes('personality-radar'));
assert.equal((app.innerHTML.match(/class="personality-shape-user"/g) || []).length, 0);
assert.equal((app.innerHTML.match(/personality-shape-chart personality-shape-user/g) || []).length, 2);
assert.equal((app.innerHTML.match(/personality-shape-chart personality-shape-character/g) || []).length, 2);
const [resultScreen, printTemplate] = app.innerHTML.split('<template id="personality-print-template">');
assert(printTemplate.startsWith('<article class="print-poster personality-print">'));
assert(!app.innerHTML.includes('id="poster-preview"'));
const sharePanel = resultScreen.match(/<section class="picked-section personality-output"[^>]*>([\s\S]*?)<\/section>/)[1];
assert(sharePanel.includes('>결과 공유 · 다시 하기</h2>'));
const shareControls = [...sharePanel.matchAll(/id="personality-share-url"|data-action="(?:copy|save|restart)"/g)].map(([control]) => control);
assert.deepEqual(shareControls, ['id="personality-share-url"', 'data-action="copy"', 'data-action="save"', 'data-action="restart"']);
await handlers.click({ target: { closest: () => ({ dataset: { action: 'save' } }) } });
assert.deepEqual(exported, { filename: 'bang-dream-personality.png', source: printPoster });
for (const result of [resultScreen, printTemplate]) {
  assert(result.indexOf('class="personality-result-pair"') < result.indexOf('class="personality-shapes"'));
}
assert(app.innerHTML.includes('나의 성향'));
assert.equal((app.innerHTML.match(/style="left:50%"/g) || []).length, 16);
const userShape = app.innerHTML.match(/personality-shape-chart personality-shape-user[^>]*>.*?<polygon class="personality-shape-value" points="([^"]+)"/);
assert.equal(userShape[1].split(' ')[0], '120.00,67.50');
assert.equal((app.innerHTML.match(/class="personality-match"/g) || []).length, 8);
assert.equal((app.innerHTML.match(/class="personality-result-score"/g) || []).length, 4);
assert.equal((app.innerHTML.match(/class="personality-match-score"/g) || []).length, 8);
assert(app.innerHTML.includes('유사도 '));
const firstScore = app.innerHTML.match(/class="personality-result-score">유사도 (\d+)%/);
const topDistances = globalThis.personalityTestImports.characters.map(c => data.profiles[c.id].reduce((sum, value) => sum + value ** 2, 0)).sort((a, b) => a - b);
assert.equal(Number(firstScore[1]), Math.floor(100 * (1 - Math.sqrt(topDistances[0] / (data.axes.length * 36)))));
const compatibleScore = app.innerHTML.match(/class="personality-result-score">상성도 (\d+)%/);
const ranked = globalThis.personalityTestImports.characters.map((character, order) => ({ character, order, distance: data.profiles[character.id].reduce((sum, value) => sum + value ** 2, 0) })).sort((a, b) => a.distance - b.distance || a.order - b.order);
const characterShape = app.innerHTML.match(/personality-shape-chart personality-shape-character[^>]*>.*?<polygon class="personality-shape-value" points="([^"]+)"/);
const expectedY = (120 - 105 * (1 + data.profiles[ranked[0].character.id][0] / 3) / 2).toFixed(2);
assert.equal(characterShape[1].split(' ')[0], `120.00,${expectedY}`);
const bestCompatibility = Math.max(...ranked.slice(1).map(({ character }) => data.compatibilityScore(Array(data.axes.length).fill(0), data.profiles[character.id])));
assert.equal(Number(compatibleScore[1]), bestCompatibility);
const compatibilityRanked = ranked.slice(1).map(({ character, order }) => ({
  character, order, score: data.compatibilityScore(Array(data.axes.length).fill(0), data.profiles[character.id]),
})).sort((a, b) => b.score - a.score || a.order - b.order);
const expectedSimilar = ranked.filter(({ character }) => character.id !== ranked[0].character.id && character.id !== compatibilityRanked[0].character.id).slice(0, 2);
const expectedCompatible = compatibilityRanked.slice(1, 3);
function checkAlternativeLists(similarHeading, compatibleHeading, similarityLabel, compatibilityLabel) {
  const sections = app.innerHTML.split(/<h2 class="(?:section-title personality-section-title|personality-print-heading)">/);
  for (const [heading, expected, label] of [[similarHeading, expectedSimilar, similarityLabel], [compatibleHeading, expectedCompatible, compatibilityLabel]]) {
    const lists = sections.filter(section => section.startsWith(`${heading}</h2>`));
    assert.equal(lists.length, 2);
    for (const list of lists) {
      const cards = [...list.split('</div></div></div>')[0].matchAll(/<strong>([^<]+)<\/strong><span class="personality-match-score">([^<]+)<\/span>/g)];
      assert.equal(cards.length, 2);
      assert.deepEqual(cards.map(card => card[1]), expected.map(item => item.character.name));
      assert.deepEqual(cards.map(card => card[2]), expected.map(item => `${label} ${item.score ?? Math.floor(100 * (1 - Math.sqrt(item.distance / (data.axes.length * 36))))}%`));
    }
  }
}
checkAlternativeLists('다음으로 닮은 방캐', '다음으로 어울리는 방캐', '유사도', '상성도');
language = 'ja';
documentHandlers['app-language-change']();
assert(app.innerHTML.includes('>結果の共有・やり直し</h2>'));
checkAlternativeLists('次に似ているキャラクター', '次に相性のいいキャラクター', '類似度', '相性度');
language = 'ko';
documentHandlers['app-language-change']();
assert(!app.innerHTML.includes('personality-band-match'));
assert(!app.innerHTML.includes('personality-band-result'));
assert.equal((app.innerHTML.match(/class="personality-result-caption"/g) || []).length, 4);
assert(app.innerHTML.includes('나와 어울리는 방캐'));
assert.equal((app.innerHTML.match(/class="personality-pair-description"/g) || []).length, 2);
assert(!app.innerHTML.includes('어울리는 점</strong>'));
const copy = Object.fromEntries(labels.map(({ dataset, textContent }) => [dataset.copy, textContent]));
assert.equal(globalThis.testSimilarDescription([-3, -2, 0, 0, 0, 0, 0, 0], data.profiles['kurata-mashiro'], copy), copy.similar0Negative);
assert.equal(globalThis.testSimilarDescription(Array(8).fill(0), data.profiles['kurata-mashiro'], copy), copy.similarFallback);
const sampleValues = [-0.75, -1.2, -2.25, -1.5, -1.8, -3, 1.2, 3];
assert.equal(globalThis.testPairDescription(sampleValues, data.profiles['mahashi-miku'], copy, 'ko'), copy.pairShared1Negative);
assert.equal(globalThis.testPairDescription(Array(8).fill(0), data.profiles['mahashi-miku'], copy, 'ko'), '');
assert.equal(globalThis.testPairDescription([0, 0, 0, 0, 0, 0, 3, 0], [0, 0, 0, 0, 0, 0, 3, 0], copy, 'ko'), '');
assert.equal(globalThis.testPairDescription([0, -2, 0, 0, 0, 0, 0, 0], [0, -2, 0, 0, 0, 0, 0, 0], copy, 'ko'), copy.pairShared1Negative);
assert.equal(globalThis.testPairDescription([-1, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0], copy, 'ko'), copy.pairContrast0Positive);
assert.equal(globalThis.testPairDescription([-3, 0, 0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0, 0, 0], copy, 'ko'), '');
const japaneseCopy = Object.fromEntries(labels.map(({ dataset }) => [dataset.copy, japanese[`personality.${dataset.copy}`]]));
assert.equal(globalThis.testPairDescription(sampleValues, data.profiles['mahashi-miku'], japaneseCopy, 'ja'), japaneseCopy.pairShared1Negative);
for (const axis of [1, 2, 3, 4, 5, 7]) {
  for (const value of [-2, 2]) {
    const vector = Array(8).fill(0); vector[axis] = value;
    const key = `pairShared${axis}${value > 0 ? 'Positive' : 'Negative'}`;
    if ((axis === 4 || axis === 5) && value < 0) {
      assert.equal(globalThis.testPairDescription(vector, vector, copy, 'ko'), '');
      assert.equal(globalThis.testPairDescription(vector, vector, japaneseCopy, 'ja'), '');
      continue;
    }
    assert.equal(globalThis.testPairDescription(vector, vector, copy, 'ko'), copy[key]);
    assert.equal(globalThis.testPairDescription(vector, vector, japaneseCopy, 'ja'), japaneseCopy[key]);
    assert.notEqual(copy[key], copy[`similar${axis}${value > 0 ? 'Positive' : 'Negative'}`]);
    assert.notEqual(japaneseCopy[key], japaneseCopy[`similar${axis}${value > 0 ? 'Positive' : 'Negative'}`]);
  }
}
assert(app.innerHTML.includes('제작자의 주관이 섞여있습니다.'));
assert(app.innerHTML.includes(`result=v4-${choices.join('')}`));
assert.equal((app.innerHTML.match(/한국어 대사/g) || []).length, 4);
assert.equal((app.innerHTML.match(/class="personality-card-line"/g) || []).length, 4);
assert.match(app.innerHTML, /class="personality-card-line"[^>]*>.*?<\/p><span aria-hidden="true"><\/span><p class="personality-card-line"[^>]*>.*?<\/p><article class="personality-result"/);
assert(!app.innerHTML.includes('personality-character-line'));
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
assert.equal((app.innerHTML.match(/日本語のセリフ/g) || []).length, 4);
assert(app.innerHTML.includes('あなたと相性のいいキャラクター'));
assert.equal((app.innerHTML.match(/似ているところ<\/strong>/g) || []).length, 2);
assert(!app.innerHTML.includes('相性のいいところ</strong>'));
assert(app.innerHTML.includes('類似度 '));
assert(app.innerHTML.includes('相性度 '));
assert(app.innerHTML.includes('制作者の主観が含まれています。'));
assert(app.innerHTML.includes('あなたの傾向'));
assert(!app.innerHTML.includes('personality.detail'));
language = 'ko';

await handlers.click({ target: { closest: () => ({ dataset: { action: 'restart' } }) } });
assert(app.innerHTML.includes('data-action="start"'));
assert(!app.innerHTML.includes('testbanner.webp'));
assert.equal(JSON.parse(saved.get('bang-pick-personality-anxiety-3')).screen, 'intro');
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
  assert.equal(JSON.parse(saved.get('bang-pick-personality-anxiety-3')).answers[i], answer);
  if (i < data.questions.length - 1) {
    await click('previous');
    assert(app.innerHTML.includes(`value="${answer}" checked`));
    await click('next');
  }
}
await click('restart');
await click('start');
for (let i = 0; i < data.questions.length; i++) {
  handlers.change({ target: { name: 'answer', value: '0' } });
  await click('next');
}
assert(app.innerHTML.includes('class="personality-axis-score">+3</span>'));
assert.match(app.innerHTML, /class="personality-axis-score">\+3<\/span>.*?style="left:100%".*?천천히 가까워짐<\/span><span>먼저 다가감/);

// A nearby candidate may be selected despite a lower displayed similarity.
const testCharacters = globalThis.personalityTestImports.characters;
for (const { id } of testCharacters) data.profiles[id] = Array(8).fill(3);
data.profiles[testCharacters[0].id] = [-1.5, 0, 0, 0, 0, 0, 0, 0];
data.profiles[testCharacters[1].id] = [-1.5, .8, 0, 0, 0, 0, 0, 0];
data.anxietyProfiles[testCharacters[0].id] = 3;
data.anxietyProfiles[testCharacters[1].id] = -3;
await click('restart');
await click('start');
for (let i = 0; i < data.questions.length; i++) {
  handlers.change({ target: { name: 'answer', value: String(i === 0 || i === 16 ? 3 : data.questions[i][1].ko.length - 1) } });
  await click('next');
}
assert(app.innerHTML.includes('class="personality-name">nagasaki-soyo</h2>'));
assert.equal((app.innerHTML.match(/class="personality-score-info"/g) || []).length, 2);
let alertText;
globalThis.window.alert = (text) => { alertText = text; };
await click('similarity-info');
assert.equal(alertText, '사람들 앞에서 망설이는 정도를 함께 고려했어요.');
console.log('Personality result-link, restart and combined-choice progress passed.');

function axesCount() { return 8 * 2; }
