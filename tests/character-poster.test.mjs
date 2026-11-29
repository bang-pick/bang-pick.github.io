import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';

const file = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const bands = JSON.parse(await file('data/bands.json'));
const characters = JSON.parse(await file('data/characters.json'));

class Element {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.style = { setProperty: (key, value) => { this.style[key] = value; } };
    this.nodes = {};
  }
  append(...nodes) { this.children.push(...nodes); }
  get childElementCount() { return this.children.length; }
  addEventListener() {}
  querySelector(selector) { return this.nodes[selector] ||= new Element(); }
  cloneNode() { return new Element('article'); }
}

let preview;
globalThis.document = {
  createElement: (tag) => new Element(tag),
  querySelector: () => ({ content: { firstElementChild: new Element('article') } }),
};
globalThis.posterTestImports = {
  fitPosterPreview() {}, savePosterImage() {}, updatePosterPreview: (poster) => { preview = poster; },
  bands, characters,
  bandName: (band) => band.name, characterName: (character) => character.name,
  getLanguage: () => 'ko', t: (key) => key,
};
const source = (await file('scripts/poster.js'))
  .replace(/^import .*;\s*$/gm, '')
  .replaceAll('import.meta.url', "'https://example.test/scripts/poster.js'")
  .replace(/^/, 'const { fitPosterPreview, savePosterImage, updatePosterPreview, bands, characters, bandName, characterName, getLanguage, t } = globalThis.posterTestImports;\n');
const { renderPosterPreview } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const picks = {
  all: new Set(['toyama-kasumi', 'hanazono-tae']),
  bands: Object.fromEntries(bands.map(({ id }) => [id, new Set()])),
  couples: [['toyama-kasumi', 'hanazono-tae']], alternateForms: new Set(),
};
picks.bands['poppin-party'].add('toyama-kasumi');
const find = (root, name) => {
  if (root.className?.split(' ').includes(name)) return root;
  for (const child of root.children) { const result = find(child, name); if (result) return result; }
};

renderPosterPreview('all', '', picks);
let card = find(preview.querySelector('.print-poster-content'), 'print-poster-card');
let portrait = find(card, 'print-poster-portrait');
assert(portrait.children.some((child) => child.className === 'print-poster-info'));
assert(!find(card, 'print-poster-band'));
assert.equal(find(card, 'print-poster-rank').textContent, '2');
assert.equal(card.style['--character-color'], characters.find((c) => c.id === 'hanazono-tae').color);
assert.equal(find(card, 'print-poster-sub').textContent, `${bands.find((b) => b.id === 'poppin-party').name} · Gt.`);

renderPosterPreview('band', '', picks);
card = find(preview.querySelector('.print-poster-content'), 'print-poster-card');
assert(find(card, 'print-poster-featured-logo'));
assert(find(find(card, 'print-poster-portrait'), 'print-poster-info'));

renderPosterPreview('couples', '', picks);
card = find(preview.querySelector('.print-poster-content'), 'print-poster-card');
assert(!find(find(card, 'print-poster-portrait'), 'print-poster-band'));
assert.equal(find(card, 'print-poster-sub').textContent, `${bands.find((b) => b.id === 'poppin-party').name} · Gt. & Vo.`);
console.log('Character poster layouts passed.');
