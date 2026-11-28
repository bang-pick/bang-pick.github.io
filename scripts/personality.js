import { getLanguage, bandName, characterName, t } from './language.js?v=20261128-12';
import * as current from './personality-data.js?v=20261128-38';
import { characterLines } from './personality-character-lines.js?v=20261128-3';
import { bands, characters } from './data.js?v=20261012-1';
import { fitPosterPreview, savePosterImage } from './poster-export.js?v=20261024-3';

const koreanCopy = Object.fromEntries([...document.querySelector('#personality-copy').content.querySelectorAll('[data-copy]')].map((element) => [element.dataset.copy, element.textContent]));

const app = document.querySelector('#personality-app');
const bandById = Object.fromEntries(bands.map((band) => [band.id, band]));
let answers = Array(current.questions.length).fill(null);
let screen = 'intro';
let index = 0;
let saving = false;
let copyTimer;
const storageKey = 'bang-pick-personality-20261128-32';
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function validAnswers(value) {
  return Array.isArray(value) && value.length === current.questions.length && value.every((answer, i) => answer === null || (Number.isInteger(answer) && answer >= 0 && answer < current.questions[i][1].ko.length));
}

function saveProgress() {
  try { localStorage.setItem(storageKey, JSON.stringify({ answers, screen, index })); } catch { /* 저장이 불가능해도 현재 화면은 사용할 수 있다. */ }
}

function restoreProgress() {
  const encoded = new URLSearchParams(window.location.hash.slice(1)).get('result');
  const encodedAnswers = encoded || '';
  if (/^[0-4]+$/.test(encodedAnswers) && validAnswers([...encodedAnswers].map(Number))) {
    answers = [...encodedAnswers].map(Number);
    screen = 'result';
    index = current.questions.length - 1;
    return;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && validAnswers(saved.answers) && ['intro', 'question', 'result'].includes(saved.screen) && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < current.questions.length && (saved.screen !== 'result' || saved.answers.every((answer) => answer !== null))) {
      answers = saved.answers;
      screen = saved.screen;
      index = saved.index;
      return;
    }
  } catch { /* 저장된 값이 없거나 유효하지 않으면 처음부터 시작한다. */ }
}

function resultUrl() {
  const url = new URL(window.location.href);
  url.hash = `result=${answers.join('')}`;
  return url.href;
}

function updateResultUrl() {
  if (screen === 'result') history.replaceState(null, '', resultUrl());
  else if (new URLSearchParams(window.location.hash.slice(1)).has('result')) {
    const url = new URL(window.location.href);
    url.hash = '';
    history.replaceState(null, '', url.href);
  }
}

function resultData() {
  const { profiles } = current;
  const candidates = characters.filter((character) => character.band !== 'others' && profiles[character.id]);
  const { totals, counts } = current.scoreAnswers(answers);
  const values = totals.map((total, axis) => 3 * total / counts[axis]);
  const matches = candidates.map((character, order) => ({
    character, order,
    distance: profiles[character.id].reduce((sum, value, axis) => sum + (value - values[axis]) ** 2, 0),
  })).sort((a, b) => a.distance - b.distance || a.order - b.order);
  const compatibleMatch = matches.slice(1).map(({ character, order }) => ({
    character, order, distance: current.compatibilityDistance(values, profiles[character.id]),
  })).sort((a, b) => a.distance - b.distance || a.order - b.order)[0];
  return { totals, counts, matches, compatible: compatibleMatch.character, compatibilityDistance: compatibleMatch.distance };
}

function portrait(character, className) {
  return `<img class="${className}" src="./assets/images/characters/${escape(character.image)}" alt="" style="--character-color:${escape(character.color)}">`;
}

function shapeMarkup(values, label, className) {
  const point = (i, radius) => {
    const angle = i * Math.PI * 2 / values.length - Math.PI / 2;
    return `${(120 + Math.cos(angle) * radius).toFixed(2)},${(120 + Math.sin(angle) * radius).toFixed(2)}`;
  };
  const points = values.map((value, i) => point(i, 105 * (1 + value) / 2)).join(' ');
  const outline = (radius) => values.map((_, i) => point(i, radius)).join(' ');
  const axes = values.map((_, i) => {
    const [x, y] = point(i, 105).split(',');
    return `<line x1="120" y1="120" x2="${x}" y2="${y}"/>`;
  }).join('');
  const numbers = values.map((_, i) => {
    const [x, y] = point(i, 123).split(',');
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central">${i + 1}</text>`;
  }).join('');
  return `<div class="personality-shape"><span>${escape(label)}</span><svg class="personality-shape-chart ${className}" viewBox="-15 -15 270 270" aria-hidden="true"><g class="personality-shape-grid">${axes}<polygon points="${outline(105)}"/><polygon points="${outline(52.5)}"/></g><polygon class="personality-shape-value" points="${points}"/><g class="personality-shape-numbers">${numbers}</g></svg></div>`;
}

function render() {
  const lang = getLanguage();
  const { questions } = current;
  const c = Object.fromEntries(Object.entries(koreanCopy).map(([key, value]) => [key, lang === 'ja' ? t(`personality.${key}`) : value]));
  if (screen === 'intro') {
    app.innerHTML = `<section class="workspace personality-panel"><h1 class="section-title personality-title">${c.title}</h1><p class="personality-intro">${c.intro}</p><div class="personality-actions"><button class="personality-button" data-action="start">${c.start}</button></div></section>`;
  } else if (screen === 'question') {
    const questionData = questions[index];
    const question = [...questionData[1][lang], (Array.isArray(questionData[0]) ? current.neutralCombinedOption : current.neutralOption)[lang]];
    app.innerHTML = `<section class="workspace personality-panel"><div class="personality-progress"><span>${c.question}</span><span>${index + 1} / ${questions.length}</span></div><div class="personality-progress-bar" aria-hidden="true"><span style="width:${(index + 1) / questions.length * 100}%"></span></div><h1 class="section-title personality-question" id="question-title">${escape(question[0])}</h1><fieldset class="personality-options" aria-labelledby="question-title">${question.slice(1).map((option, value) => `<label class="personality-option"><input type="radio" name="answer" value="${value}" ${answers[index] === value ? 'checked' : ''}><span>${escape(option)}</span></label>`).join('')}</fieldset><div class="personality-actions"><button class="personality-button secondary" data-action="previous">${c.previous}</button><button class="personality-button" data-action="next" ${answers[index] === null ? 'disabled' : ''}>${index === questions.length - 1 ? c.result : c.next}</button></div></section>`;
  } else {
    const { totals, counts, matches, compatible, compatibilityDistance } = resultData();
    const winner = matches[0].character;
    const shapes = `<div class="personality-shapes">${shapeMarkup(totals.map((total, i) => total / counts[i]), c.myShape, 'personality-shape-user')}${shapeMarkup(current.profiles[winner.id].map(value => value / 3), characterName(winner), 'personality-shape-character')}</div>`;
    const axisMarkup = current.axes.map((axis, i) => {
      const [title, positive, negative] = lang === 'ja' ? t(`personality.axis${i}`).split('|') : axis;
      const value = totals[i] / counts[i];
      const direction = Math.abs(value) < 1e-10 ? c.neutral : value > 0 ? positive : negative;
      const position = (1 - value) / 2 * 100;
      const axisScore = Math.round(30 * value) / 10;
      const scoreLabel = `${axisScore > 0 ? '+' : ''}${axisScore}`;
      return `<div class="personality-axis"><div class="personality-axis-head"><span><span class="personality-axis-number">${i + 1}</span>${escape(title)}</span><span class="personality-axis-score">${scoreLabel}</span></div><div class="personality-axis-track" role="img" aria-label="${escape(title)}: ${escape(direction)}"><span class="personality-axis-user" style="left:${position}%"></span></div><div class="personality-axis-labels"><span>${escape(positive)}</span><span>${escape(negative)}</span></div></div>`;
    }).join('');
    const score = (distance, maxDistance) => Math.floor(100 * (1 - Math.sqrt(distance / maxDistance)));
    const similarityText = (distance) => `${escape(c.similarity)} ${score(distance, current.axes.length * 36)}%`;
    const compatibilityText = `${escape(c.compatibility)} ${score(compatibilityDistance, (current.axes.length - 2) * 36 + 2 * 4.5 ** 2)}%`;
    const alternatives = matches.slice(1).filter(({ character }) => character.id !== compatible.id).slice(0, 4).map(({ character, distance }) => `<div class="personality-match">${portrait(character, '')}<div><strong>${escape(characterName(character))}</strong><span>${escape(bandName(bandById[character.band]))}</span><span class="personality-match-score">${similarityText(distance)}</span></div></div>`).join('');
    const characterCard = (character, label, text) => `<article class="personality-result" style="--character-color:${escape(character.color)}"><div class="personality-result-portrait">${portrait(character, 'personality-portrait')}</div><span class="personality-result-score">${text}</span><div class="personality-result-info"><p class="personality-result-caption">${escape(label)}</p><h2 class="personality-name">${escape(characterName(character))}</h2><p class="personality-sub">${escape(lang === 'ja' ? character.name : character.japanese)} · ${escape(character.part)}</p></div></article>`;
    const pairMarkup = `<div class="personality-result-pair">${characterCard(winner, c.similarCharacter, similarityText(matches[0].distance))}<span class="personality-result-times" aria-hidden="true">×</span>${characterCard(compatible, c.compatibleCharacter, compatibilityText)}${characterLines[winner.id]?.[lang] ? `<blockquote class="personality-character-line"><span class="personality-quote-mark" aria-hidden="true">“</span><div><p>${escape(characterLines[winner.id][lang])}</p><cite>${escape(characterName(winner))}</cite></div></blockquote>` : ''}</div>`;
    const printMarkup = `<article class="print-poster personality-print"><header class="print-poster-header"><h2><span>${escape(c.printTitlePrefix)}</span><span class="personality-print-title-accent">${escape(c.printTitleHighlight)}</span><span>${escape(c.printTitleSuffix)}</span></h2></header>${pairMarkup}${shapes}<h2 class="personality-print-heading">${escape(c.axes)}</h2><div class="personality-axes personality-print-axes">${axisMarkup}</div><h2 class="personality-print-heading">${escape(c.similar)}</h2><div class="personality-matches">${alternatives}</div><footer class="print-poster-footer"><span>©BanG Dream! Project, Bushiroad All Rights Reserved.</span><span>${escape(t('poster.footer'))}</span></footer></article>`;
    app.innerHTML = `<div class="personality-result-layout"><section class="workspace personality-panel"><h1 class="section-title personality-title">${c.resultTitle}</h1>${pairMarkup}${shapes}<h2 class="section-title personality-section-title">${c.axes}</h2><div class="personality-axes">${axisMarkup}</div><h2 class="section-title personality-section-title">${c.similar}</h2><div class="personality-matches">${alternatives}</div><p class="personality-result-note">${escape(c.resultNote)}</p></section><section class="picked-section personality-output"><div class="section-heading picked-heading"><h2>${escape(c.previewTitle)}</h2></div><div class="picked-panel"><div class="poster-preview-wrap"><div id="poster-preview" aria-label="${escape(c.previewTitle)}">${printMarkup}</div></div><button class="image-button" type="button" data-action="save" ${saving ? 'disabled' : ''}><span>${escape(c.saveImage)}</span><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg></button></div><div class="personality-share"><h2 class="section-title personality-section-title"><label for="personality-share-url">${escape(c.shareLabel)}</label></h2><div class="personality-share-controls"><input id="personality-share-url" type="text" readonly value="${escape(resultUrl())}"><button class="personality-button secondary personality-copy-button" type="button" data-action="copy" aria-label="${escape(c.copyLink)}" title="${escape(c.copyLink)}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg></button></div><p class="personality-share-status" role="status"></p></div><div class="personality-actions"><button class="personality-button secondary personality-restart-button" type="button" data-action="restart">${c.again}</button></div></section></div>`;
    fitPosterPreview();
  }
}

app.addEventListener('change', (event) => {
  if (event.target.name !== 'answer') return;
  answers[index] = Number(event.target.value);
  saveProgress();
  app.querySelector('[data-action="next"]').disabled = false;
});
app.addEventListener('click', async (event) => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  if (action === 'save') {
    if (saving) return;
    saving = true;
    event.target.closest('[data-action="save"]').disabled = true;
    try { await savePosterImage('bang-dream-personality.png'); }
    catch (error) { window.alert(error.message || (getLanguage() === 'ja' ? t('personality.saveError') : koreanCopy.saveError)); }
    finally { saving = false; const button = app.querySelector('[data-action="save"]'); if (button) button.disabled = false; }
    return;
  }
  if (action === 'copy') {
    const button = event.target.closest('[data-action="copy"]');
    const icon = button.querySelector('svg');
    const copyIcon = '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>';
    const resetCopy = () => {
      icon.innerHTML = copyIcon;
      const label = getLanguage() === 'ja' ? t('personality.copyLink') : koreanCopy.copyLink;
      button.setAttribute('aria-label', label);
      button.title = label;
    };
    clearTimeout(copyTimer);
    try {
      await navigator.clipboard.writeText(resultUrl());
      app.querySelector('.personality-share-status').textContent = '';
      icon.innerHTML = '<path d="M20 6 9 17l-5-5"/>';
      const label = getLanguage() === 'ja' ? t('personality.copied') : koreanCopy.copied;
      button.setAttribute('aria-label', label);
      button.title = label;
      copyTimer = setTimeout(resetCopy, 2000);
    } catch {
      resetCopy();
      const field = app.querySelector('#personality-share-url');
      field.focus();
      field.select();
      app.querySelector('.personality-share-status').textContent = getLanguage() === 'ja' ? t('personality.copyFallback') : koreanCopy.copyFallback;
    }
    return;
  }
  if (action === 'start') { screen = 'question'; index = 0; }
  if (action === 'previous') { if (index === 0) screen = 'intro'; else index--; }
  if (action === 'next' && answers[index] !== null) {
    if (index === current.questions.length - 1) {
      const firstMissing = answers.findIndex((answer) => answer === null);
      if (firstMissing === -1) screen = 'result'; else index = firstMissing;
    } else index++;
  }
  if (action === 'restart') { answers = Array(current.questions.length).fill(null); index = 0; screen = 'intro'; }
  saveProgress();
  updateResultUrl();
  render();
  const heading = app.querySelector('h1');
  if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  window.scrollTo({ top: 0, behavior: 'instant' });
});
document.addEventListener('app-language-change', render);
window.addEventListener('resize', () => { if (screen === 'result') fitPosterPreview(); });
document.fonts.ready.then(() => { if (screen === 'result') fitPosterPreview(); });
restoreProgress();
render();
