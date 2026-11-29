import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../songs/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../scripts/songs.js', import.meta.url), 'utf8');
const template = html.match(/<template id="song-card-template">([\s\S]*?)<\/template>/)?.[1];
assert(template, 'Song card template is missing');

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.style = { setProperty: (key, value) => { this.style[key] = value; } };
    this.classList = { add: (...names) => { this.classes.push(...names); } };
    this.classes = [];
  }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  addEventListener() {}
  remove() { this.removed = true; }
}

function cloneTemplate() {
  const card = new Element();
  const elements = new Map();
  for (const [, classNames] of template.matchAll(/<\w+\s+class="([^"]+)"/g)) {
    const element = new Element();
    for (const name of classNames.split(/\s+/)) elements.set(`.${name}`, element);
  }
  card.querySelector = (selector) => elements.get(selector) ?? null;
  return card;
}

const document = {
  createElement: () => new Element(),
  querySelector: () => ({ content: { firstElementChild: { cloneNode: cloneTemplate } } }),
};
const start = source.indexOf('function createSongCard(');
const end = source.indexOf('\nfunction renderPoster()', start);
assert(start >= 0 && end > start);
const createSongCard = new Function('document', 'songName', 'getLanguage', 'bandName', 't', `${source.slice(start, end)}\nreturn createSongCard;`)(
  document, (song) => song.koTitle || song.title, () => 'ko', (band) => band.name, (key) => key,
);
const song = { title: 'Original', koTitle: 'Title', band: 'Band', coverReleaseMbid: 'release-id' };
const band = { name: 'Band', color: '#123456', logo: 'logo.webp' };

const ranked = createSongCard(song, band, 1);
assert.equal(ranked.querySelector('.song-poster-name').textContent, 'Title');
assert.equal(ranked.querySelector('.song-poster-original').textContent, 'Original');
assert.equal(ranked.querySelector('.song-poster-cover').children.length, 2);
assert.equal(ranked.querySelector('.song-poster-cover').children[1].textContent, '1');
assert(ranked.querySelector('.song-poster-cover').children[0].src.includes('release-id'));
assert.equal(ranked.querySelector('.song-poster-artist').textContent, 'Band');
assert.equal(ranked.querySelector('.song-poster-band'), null);

const emptyBand = createSongCard(undefined, band, null, (name) => name, true);
assert(emptyBand.classes.includes('is-empty'));
assert(emptyBand.classes.includes('print-poster-card-band'));
assert.equal(emptyBand.querySelector('.song-poster-name').textContent, '');

const noCover = createSongCard({ title: 'No cover', band: 'Band' }, band, 2);
assert.equal(noCover.querySelector('.song-poster-cover').children.length, 1);
assert.equal(noCover.querySelector('.song-poster-original').textContent, '');
console.log('Song poster template and card creation passed.');
