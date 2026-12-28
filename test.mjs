import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const Sprint = runInNewContext(readFileSync(new URL('./game/sprint.js', import.meta.url), 'utf8')+'\nRailSprint');
const step = (r, end) => { while (r.time < end && !r.finished) r.tick(); };

for (const [lead, result] of [[5, 'hit'], [6, 'perfect'], [14, 'perfect'], [15, 'bolt']]) {
  const r = new Sprint();
  step(r, r.gates[0].at - lead);
  assert.equal(r.flipRails(), true);
  assert.equal(r.flipRails(), false);
  step(r, r.gates[0].at - 1);
  assert.equal(r.tick(), result);
  assert.equal(r.score, { hit: 0, perfect: 250, bolt: 100 }[result]);
}

const idle = new Sprint(() => 1);
step(idle, 3600);
assert.equal(idle.time, idle.gates[4].at);
assert.equal(idle.hearts, 0);
assert.equal(idle.streak, 0);
assert.equal(idle.longest, 1);
assert.equal(idle.score, 200);
assert.equal(idle.flipRails(), false);
idle.tick();
assert.equal(idle.time, idle.gates[4].at);

// On a repeated lane, an extra flip out and back risks a hit for a perfect.
for (let seed = 1; seed <= 32; seed++) {
  let s = seed;
  const r = new Sprint(() => (s = s * 16807 % 2147483647) / 2147483647);
  let last = 0, gap = Infinity, expected = 0;
  assert.equal(r.gates.length, 75);
  for (const gate of r.gates) {
    assert.ok(gate.at - last <= gap);
    gap = gate.at - last;
    last = gate.at;
    if (r.rail === gate.rail) {
      step(r, gate.at-25);
      assert.ok(r.flipRails());
    }
    step(r, gate.at-10);
    assert.ok(r.flipRails());
    step(r, gate.at);
    expected += 250 * Math.min(8, 1 + Math.floor(r.next/4));
    assert.equal(r.score, expected);
    assert.equal(r.perfects, r.next);
    assert.equal(r.level, 1 + Math.floor(r.time/900));
    assert.equal(r.lane, gate.rail);
  }
  step(r, 3599);
  assert.equal(r.finished, false);
  step(r, 3600);
  assert.equal(r.finished, true);
  assert.equal(r.hearts, 3);
  assert.equal(r.longest, 75);
  assert.equal(r.score, 123750);
}

// Replay the actual Space presses from the offline Chrome capture.
const trace = JSON.parse(readFileSync(new URL('evidence/offline.json', import.meta.url)));
let seed = 155;
const replay = new Sprint(() => (seed = seed * 16807 % 2147483647) / 2147483647);
const beats = new Set(trace.beats);
assert.deepEqual(trace.shots.slice(1).map(shot => [shot.time, shot.score]), [[3159, 62950], [3600, 81750]]);
for (const shot of trace.shots.slice(1)) {
  while (replay.time < shot.time && !replay.finished) {
    if (beats.has(replay.time)) assert.ok(replay.flipRails());
    replay.tick();
  }
  for (const key of ['time','score','hearts','next','rail','perfects','streak','level']) {
    assert.equal(replay[key], shot[key], key);
  }
  assert.equal(replay.finished, shot.over);
  if (!shot.over) {
    assert.equal(replay.time - replay.lastFlip, 14);
    assert.equal(replay.time - replay.lastPerfect, 3);
    assert.equal(replay.gates[replay.next].at - replay.time, 33);
  }
}
console.log('32 full sprints, four timing boundaries, one knockout and the Chrome replay passed.');
