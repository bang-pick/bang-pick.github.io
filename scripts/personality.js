import { getLanguage, bandName, characterName, t } from './language.js?v=20261130-12';
import * as current from './personality-data.js?v=20261130-13';
import { characterLines } from './personality-character-lines.js?v=20261128-3';
import { bands, characters } from './data.js?v=20261130-12';
import { fitPosterPreview, savePosterImage } from './poster-export.js?v=20261130-12';

const koreanCopy = Object.fromEntries([...document.querySelector('#personality-copy').content.querySelectorAll('[data-copy]')].map((element) => [element.dataset.copy, element.textContent]));

const app = document.querySelector('#personality-app');
const bandById = Object.fromEntries(bands.map((band) => [band.id, band]));
let answers = Array(current.questions.length).fill(null);
let screen = 'intro';
let index = 0;
let saving = false;
let copyTimer;
const storageKey = 'bang-pick-personality-anxiety-3';
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function validAnswers(value) {
  return Array.isArray(value) && value.length === current.questions.length && value.every((answer, i) => answer === null || (Number.isInteger(answer) && answer >= 0 && answer < current.questions[i][1].ko.length));
}

function saveProgress() {
  try { localStorage.setItem(storageKey, JSON.stringify({ answers, screen, index })); } catch { /* 저장이 불가능해도 현재 화면은 사용할 수 있다. */ }
}

function restoreProgress() {
  const encoded = new URLSearchParams(window.location.hash.slice(1)).get('result');
  const encodedAnswers = /^v4-([0-4]+)$/.exec(encoded || '')?.[1] || '';
  if (encodedAnswers && validAnswers([...encodedAnswers].map(Number))) {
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
  url.hash = `result=v4-${answers.join('')}`;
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
  const { totals, counts, anxietyTotal, anxietyCount, anxietyNegative } = current.scoreAnswers(answers);
  const values = totals.map((total, axis) => 3 * total / counts[axis]);
  const matches = candidates.map((character, order) => ({
    character, order,
    distance: profiles[character.id].reduce((sum, value, axis) => sum + (value - values[axis]) ** 2, 0),
  })).sort((a, b) => a.distance - b.distance || a.order - b.order);
  const winnerMatch = current.selectClosest(matches, anxietyTotal, anxietyCount, anxietyNegative);
  const compatibilityMatches = matches.filter(({ character }) => character.id !== winnerMatch.character.id).map(({ character, order }) => ({
    character, order, score: current.compatibilityScore(values, profiles[character.id]),
  })).sort((a, b) => b.score - a.score || a.order - b.order);
  const compatibleMatch = compatibilityMatches[0];
  return { totals, counts, matches, winnerMatch, compatibilityMatches, compatible: compatibleMatch.character, compatibilityScore: compatibleMatch.score };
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

function similarDescription(values, profile, copy) {
  const axis = values.map((value, i) => i)
    .filter((i) => values[i] * profile[i] > 0 && Math.min(Math.abs(values[i]), Math.abs(profile[i])) >= 0.75 && Math.abs(values[i] - profile[i]) <= 1.25)
    .sort((a, b) => Math.min(Math.abs(values[b]), Math.abs(profile[b])) - Math.min(Math.abs(values[a]), Math.abs(profile[a])) || Math.abs(values[a] - profile[a]) - Math.abs(values[b] - profile[b]))[0];
  return axis === undefined ? copy.similarFallback : copy[`similar${axis}${values[axis] > 0 ? 'Positive' : 'Negative'}`];
}

function pairDescription(values, profile, copy, lang) {
  const direction = value => value > 0 ? 'Positive' : 'Negative';

  const shared = [1, 2, 3, 4, 5, 7]
    .filter(axis => current.compatibilityWeights[axis] > 0)
    .filter(axis => {
      const a = values[axis];
      const b = profile[axis];

      return (
        a * b > 0 &&
        Math.min(Math.abs(a), Math.abs(b)) >= 0.75 &&
        Math.abs(a - b) <= 1.25
      );
    })
    .filter(axis => {
      // 오래 걱정함·속마음을 감춤은 공통 장점으로 선택하지 않음
      if (axis === 4 || axis === 5) {
        return values[axis] > 0;
      }

      return true;
    })
    .sort((a, b) =>
      current.compatibilityWeights[b] - current.compatibilityWeights[a] ||
      Math.abs(values[a] - profile[a]) -
        Math.abs(values[b] - profile[b]) ||
      a - b
    )
    .map(axis => copy[`pairShared${axis}${direction(values[axis])}`])
    .find(text => typeof text === 'string' && text.trim());

  const a = values[0];
  const b = profile[0];

  const complement = Math.min(
    1,
    Math.max(0, (-a * b) / 2.25)
  );

  // 보완 보너스가 절반 이상이며, 속도 차이가 과하지 않을 때
  const hasComplement =
    a * b < 0 &&
    complement >= 0.5 &&
    Math.abs(a - b) <= 4.5;

  const contrast = hasComplement
    ? copy[`pairContrast0${direction(b)}`]
    : '';

  return [shared, contrast]
    .filter(text => typeof text === 'string' && text.trim())
    .map(text => text.trim())
    .join(lang === 'ja' ? '' : ' ');
}

function render() {
  const lang = getLanguage();
  const { questions } = current;
  const c = Object.fromEntries(Object.entries(koreanCopy).map(([key, value]) => [key, lang === 'ja' ? t(`personality.${key}`) : value]));
  if (screen === 'intro') {
    app.innerHTML = `<section class="workspace personality-panel"><h1 class="section-title personality-title">${c.title}</h1><p class="personality-intro">${c.intro}</p><div class="personality-actions"><button class="personality-button" data-action="start">${c.start}</button></div></section>`;
  } else if (screen === 'question') {
    const questionData = questions[index];
    const question = [...questionData[1][lang], (questionData[1].ko.length > 3 ? current.neutralCombinedOption : current.neutralOption)[lang]];
    app.innerHTML = `<section class="workspace personality-panel"><div class="personality-progress"><span>${c.question}</span><span>${index + 1} / ${questions.length}</span></div><div class="personality-progress-bar" aria-hidden="true"><span style="width:${(index + 1) / questions.length * 100}%"></span></div><h1 class="section-title personality-question" id="question-title">${escape(question[0])}</h1><fieldset class="personality-options" aria-labelledby="question-title">${question.slice(1).map((option, value) => `<label class="personality-option"><input type="radio" name="answer" value="${value}" ${answers[index] === value ? 'checked' : ''}><span>${escape(option)}</span></label>`).join('')}</fieldset><div class="personality-actions"><button class="personality-button secondary" data-action="previous">${c.previous}</button><button class="personality-button" data-action="next" ${answers[index] === null ? 'disabled' : ''}>${index === questions.length - 1 ? c.result : c.next}</button></div></section>`;
  } else {
    const { totals, counts, matches, winnerMatch, compatibilityMatches, compatible, compatibilityScore } = resultData();
    const winner = winnerMatch.character;
    const shapes = `<div class="personality-shapes">${shapeMarkup(totals.map((total, i) => total / counts[i]), c.myShape, 'personality-shape-user')}${shapeMarkup(current.profiles[winner.id].map(value => value / 3), characterName(winner), 'personality-shape-character')}</div>`;
    const axisMarkup = current.axes.map((axis, i) => {
      const [title, positive, negative] = lang === 'ja' ? t(`personality.axis${i}`).split('|') : axis;
      const value = totals[i] / counts[i];
      const direction = Math.abs(value) < 1e-10 ? c.neutral : value > 0 ? positive : negative;
      const position = (1 + value) / 2 * 100;
      const axisScore = Math.round(30 * value) / 10;
      const scoreLabel = `${axisScore > 0 ? '+' : ''}${axisScore}`;
      return `<div class="personality-axis"><div class="personality-axis-head"><span><span class="personality-axis-number">${i + 1}</span>${escape(title)}</span><span class="personality-axis-score">${scoreLabel}</span></div><div class="personality-axis-track" role="img" aria-label="${escape(title)}: ${escape(direction)}"><span class="personality-axis-user" style="left:${position}%"></span></div><div class="personality-axis-labels"><span>${escape(negative)}</span><span>${escape(positive)}</span></div></div>`;
    }).join('');
    const score = (distance, maxDistance) => Math.floor(100 * (1 - Math.sqrt(distance / maxDistance)));
    const similarityText = (distance) => `${escape(c.similarity)} ${score(distance, current.axes.length * 36)}%`;
    const compatibilityText = `${escape(c.compatibility)} ${compatibilityScore}%`;
    const matchCard = (character, text) => `<div class="personality-match">${portrait(character, '')}<div><strong>${escape(characterName(character))}</strong><span>${escape(bandName(bandById[character.band]))}</span><span class="personality-match-score">${text}</span></div></div>`;
    const alternatives = matches.filter(({ character }) => character.id !== winner.id && character.id !== compatible.id).slice(0, 2).map(({ character, distance }) => matchCard(character, similarityText(distance))).join('');
    const compatibleAlternatives = compatibilityMatches.slice(1, 3).map(({ character, score }) => matchCard(character, `${escape(c.compatibility)} ${score}%`)).join('');
    const inverted = score(matches[0].distance, current.axes.length * 36) > score(winnerMatch.distance, current.axes.length * 36);
    const infoIcon = inverted ? `<button type="button" class="personality-score-info" data-action="similarity-info" aria-label="${escape(c.similarityReason)}" title="${escape(c.similarityReason)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg></button>` : '';
    const characterCard = (character, label, text, icon = '') => `<article class="personality-result" style="--character-color:${escape(character.color)}"><div class="personality-result-portrait">${portrait(character, 'personality-portrait')}</div><span class="personality-result-score">${text}</span>${icon}<div class="personality-result-info"><p class="personality-result-caption">${escape(label)}</p><h2 class="personality-name">${escape(characterName(character))}</h2><p class="personality-sub">${escape(lang === 'ja' ? character.name : character.japanese)} · ${escape(character.part)}</p></div></article>`;
    const characterLine = (character) => `<p class="personality-card-line">${characterLines[character.id]?.[lang] ? `“${escape(characterLines[character.id][lang])}”` : ''}</p>`;
    const values = totals.map((total, i) => 3 * total / counts[i]);
    const similarText = similarDescription(values, current.profiles[winner.id], c);
    const pairText = pairDescription(values, current.profiles[compatible.id], c, lang);
    const pairMarkup = `<div class="personality-result-pair">${characterLine(winner)}<span aria-hidden="true"></span>${characterLine(compatible)}${characterCard(winner, c.similarCharacter, similarityText(winnerMatch.distance), infoIcon)}<span class="personality-result-times" aria-hidden="true">×</span>${characterCard(compatible, c.compatibleCharacter, compatibilityText)}<div class="personality-pair-description"><div><strong>${escape(c.similarDescriptionTitle)}</strong><p>${escape(similarText)}</p></div>${pairText ? `<div><strong>${escape(c.pairDescriptionTitle)}</strong><p>${escape(pairText)}</p></div>` : ''}</div></div>`;
    const printMarkup = `<article class="print-poster personality-print"><header class="print-poster-header"><h2><span>${escape(c.printTitlePrefix)}</span><span class="personality-print-title-accent">${escape(c.printTitleHighlight)}</span><span>${escape(c.printTitleSuffix)}</span></h2></header>${pairMarkup}${shapes}<h2 class="personality-print-heading">${escape(c.axes)}</h2><div class="personality-axes personality-print-axes">${axisMarkup}</div><div class="personality-match-groups"><section class="personality-match-group"><h2 class="personality-print-heading">${escape(c.similar)}</h2><div class="personality-matches">${alternatives}</div></section><section class="personality-match-group"><h2 class="personality-print-heading">${escape(c.nextCompatible)}</h2><div class="personality-matches">${compatibleAlternatives}</div></section></div><footer class="print-poster-footer"><span>©BanG Dream! Project, Bushiroad All Rights Reserved.</span><span>${escape(t('poster.footer'))}</span></footer></article>`;
    app.innerHTML = `<div class="personality-result-layout"><section class="workspace personality-panel"><h1 class="section-title personality-title">${c.resultTitle}</h1>${pairMarkup}${shapes}<h2 class="section-title personality-section-title">${c.axes}</h2><div class="personality-axes">${axisMarkup}</div><div class="personality-match-groups"><section class="personality-match-group"><h2 class="section-title personality-section-title">${c.similar}</h2><div class="personality-matches">${alternatives}</div></section><section class="personality-match-group"><h2 class="section-title personality-section-title">${escape(c.nextCompatible)}</h2><div class="personality-matches">${compatibleAlternatives}</div></section></div><p class="personality-result-note">${escape(c.resultNote)}</p></section><section class="picked-section personality-output"><div class="section-heading picked-heading"><h2>${escape(c.previewTitle)}</h2></div><div class="picked-panel"><div class="poster-preview-wrap"><div id="poster-preview" aria-label="${escape(c.previewTitle)}">${printMarkup}</div></div><button class="image-button" type="button" data-action="save" ${saving ? 'disabled' : ''}><span>${escape(c.saveImage)}</span><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg></button></div><div class="personality-share"><h2 class="section-title personality-section-title"><label for="personality-share-url">${escape(c.shareLabel)}</label></h2><div class="personality-share-controls"><input id="personality-share-url" type="text" readonly value="${escape(resultUrl())}"><button class="personality-button secondary personality-copy-button" type="button" data-action="copy" aria-label="${escape(c.copyLink)}" title="${escape(c.copyLink)}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg></button></div><p class="personality-share-status" role="status"></p></div><div class="personality-actions"><button class="personality-button secondary personality-restart-button" type="button" data-action="restart">${c.again}</button></div></section></div>`;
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
  if (action === 'similarity-info') {
    window.alert(getLanguage() === 'ja' ? t('personality.similarityReason') : koreanCopy.similarityReason);
    return;
  }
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
