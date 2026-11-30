import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../scripts/personality-data.js', import.meta.url));
const { axes, questions, profiles, anxietyProfiles, scoreAnswers, selectClosest, compatibilityScore } = await import(`data:text/javascript;base64,${source.toString('base64')}`);

assert.equal(questions.length, 32);
assert.equal(axes.length, 8);
for (const profile of Object.values(profiles)) {
  assert.equal(profile.length, axes.length);
  assert(profile.every((value) => Number.isInteger(value) && value >= -3 && value <= 3));
}
assert.deepEqual(Object.keys(anxietyProfiles).sort(), Object.keys(profiles).sort());
assert(Object.values(anxietyProfiles).every((value) => Number.isInteger(value) && value >= -3 && value <= 3));

const neutralAnswers = questions.map(([, text]) => text.ko.length - 1);
const neutral = scoreAnswers(neutralAnswers);
assert(neutral.counts.every((count) => count >= 3));
assert(neutral.totals.every((total) => total === 0));
const zero = Array(8).fill(0);
assert.equal(compatibilityScore(zero, zero), 96);
const a = [...zero]; a[0] = 1.5;
const b = [...zero]; b[0] = -1.5;
assert.equal(compatibilityScore(a, b), 100);
a[0] = 3; b[0] = -3;
assert.equal(compatibilityScore(a, b), 90);
for (const [axis, expected] of [[1, 61], [2, 69], [3, 86], [4, 95], [5, 61], [6, 96], [7, 69]]) {
  const user = [...zero]; user[axis] = 3;
  const other = [...zero]; other[axis] = -3;
  assert.equal(compatibilityScore(user, other), expected);
}
for (const invalid of [null, [], Array(8).fill(4), Array(8).fill(NaN), Array(8)]) {
  assert.throws(() => compatibilityScore(invalid, zero), RangeError);
  assert.throws(() => compatibilityScore(zero, invalid), RangeError);
}

for (const axis of [4, 7]) {
  const relevant = questions.filter(([ids]) => (Array.isArray(ids) ? ids : [ids]).includes(axis));
  for (const direction of [1, -1]) {
    assert(relevant.every(([ids, text]) => !Array.isArray(ids) || text.scores.some(score => score[ids.indexOf(axis)] === direction)), `Axis ${axis} cannot reach ${direction * 3}`);
  }
}

questions.forEach(([axis, text], index) => {
  const combined = Array.isArray(axis);
  assert.equal(text.ko.length, text.scores ? text.scores.length : 3);
  assert.equal(text.ja.length, text.ko.length);
  assert([...text.ko, ...text.ja].every((item) => item.trim()));
  const expected = text.scores || [[1], [-1], [0]];
  assert.equal(expected.length, text.ko.length);
  if (combined) assert.deepEqual(expected.at(-1), [0, 0]);
  const axisList = combined ? axis : [axis];
  expected.forEach((scores, answer) => {
    const answers = [...neutralAnswers];
    answers[index] = answer;
    const result = scoreAnswers(answers);
    axisList.forEach((item, i) => {
      assert.equal(result.totals[item], scores[i] ?? 0);
      assert.equal(result.counts[item], neutral.counts[item] - (scores[i] === null ? 1 : 0));
    });
    assert.equal(result.anxietyTotal, text.anxiety?.[answer] ?? 0);
    assert.equal(result.anxietyCount, text.anxiety?.[answer] == null ? 0 : 1);
    result.totals.forEach((total, item) => { if (!axisList.includes(item)) assert.equal(total, 0); });
  });
});
const near = [
  { character: { id: 'tsurumaki-kokoro' }, distance: 5, order: 0 },
  { character: { id: 'yakura-yomogi' }, distance: 5.8, order: 1 },
  { character: { id: 'matsubara-kanon' }, distance: 6.2, order: 2 },
];
assert.equal(selectClosest(near, -1, 1, 1), near[0]);
assert.equal(selectClosest(near, -2, 2, 2), near[1]);
assert.equal(selectClosest(near, 0, 2, 1), near[0]);
assert.equal(selectClosest([{ ...near[0], distance: 5 }, { ...near[1], distance: 6.01 }], -2, 2, 2).character.id, near[0].character.id);
for (const [negative, threshold] of [[2, 1], [3, 1.5], [4, 1.5], [5, 2], [6, 2]]) {
  const atLimit = [near[0], { ...near[1], distance: 5 + threshold }];
  const outside = [near[0], { ...near[1], distance: 5 + threshold + 0.01 }];
  assert.equal(selectClosest(atLimit, -negative, negative, negative), atLimit[1]);
  assert.equal(selectClosest(outside, -negative, negative, negative), outside[0]);
}
const ordinaryWait = [...neutralAnswers];
const anxiousWait = [...neutralAnswers];
ordinaryWait[0] = 0;
anxiousWait[0] = 1;
assert.deepEqual(scoreAnswers(ordinaryWait).totals, scoreAnswers(anxiousWait).totals);
assert.deepEqual(scoreAnswers(ordinaryWait).counts, scoreAnswers(anxiousWait).counts);
assert.equal(scoreAnswers(ordinaryWait).anxietyTotal, 1);
assert.equal(scoreAnswers(anxiousWait).anxietyTotal, -1);
assert.equal(scoreAnswers(anxiousWait).anxietyNegative, 1);
console.log('Personality question scoring and profiles passed.');
