import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext, runInNewContext } from 'node:vm';

// Evaluate the exact offline scripts in the same order as Chrome.
for (const file of ['bots', 'duel', 'league']) {
  runInThisContext(readFileSync(new URL('./game/' + file + '.js', import.meta.url), 'utf8'), { filename: file });
}
const test = (name, fn) => { fn(); console.log('PASS', name); };
const a = playDuel(4242, 'taktik', 'flux');
const seeds = [4242, 7319, 2048];
const league = roundRobin(seeds);
const cmp = compareVersions('taktik', 'taktik-2', seeds);
test('repeatable seed, exact log and reference hash', () => {
  const b = playDuel(4242, 'taktik', 'flux');
  assert.equal(exportFullDuelJSON(a), exportFullDuelJSON(b));
  assert.equal(duelHash(a), duelHash(b));
  assert.equal(duelHash(a), '5C5C4BB5');
  assert.notDeepEqual(a.orders, deliveryOrders(4243));
  assert.throws(() => deliveryOrders(-1));
  assert.throws(() => playDuel(42, 'flux', 'flux'));
});
test('seat swap, priority and starting capacity', () => {
  assert.deepEqual(a.legs.map(l => l.seats), [[0, 1], [1, 0]]);
  a.legs.forEach((l, index) => {
    assert.deepEqual(l.rounds[0].before, [24, 24]);
    assert.deepEqual(l.rounds[5].bids, [17, 17]);
    assert.equal(l.rounds[5].winner, index);
    assert.equal(l.rounds[5].reason, 'seat priority');
  });
  const reverse = playDuel(4242, 'flux', 'taktik');
  assert.deepEqual(reverse.totals, [...a.totals].reverse());
});
test('strict bid rules, passes, no sale, capacity exhaustion', () => {
  const order = { cost: 6, size: 2, ceiling: 12 };
  for (const bad of [null, 6, 0, -2, 6.5, '9', 13, Infinity, NaN, undefined]) {
    const r = settleOrder(order, [bad, 12], [2, 2], 0);
    assert.equal(r.winner, 1);
    assert.equal(r.gain, 6);
    assert.deepEqual(r.left, [2, 0]);
    const next = settleOrder(order, [bad, 7], r.left, 1);
    assert.equal(next.winner, null);
    assert.equal(next.gain, 0);
    assert.deepEqual(next.left, r.left);
  }
  assert.equal(settleOrder(order, [7, 8], [2, 2], 1).winner, 0);
  assert.equal(settleOrder(order, [null, null], [2, 2], 1).winner, null);
});
test('all settlements recomputed independently across both legs of 30 fixtures', () => {
  assert.equal(league.fixtures.length, 30);
  for (const log of league.fixtures) {
    assert.equal(log.orders.length, 30);
    const sum = [0, 0];
    for (const [l, leg] of log.legs.entries()) {
      const remaining = [24, 24], score = [0, 0];
      assert.equal(leg.rounds.length, 30);
      leg.rounds.forEach((r, i) => {
        const { size, ceiling, cost } = log.orders[i];
        assert.equal(r.order, i + 1);
        assert.equal(cost, 3 * size);
        assert(size >= 1 && size <= 5 && ceiling >= 8 && ceiling <= 28);
        assert.deepEqual(r.before, remaining);
        let winner = null;
        for (const p of [l, 1 - l]) {
          const b = r.bids[p];
          if (Number.isInteger(b) && b > cost && b <= ceiling && remaining[p] >= size &&
              (winner === null || b < r.bids[winner])) winner = p;
        }
        assert.equal(r.winner, winner);
        if (winner !== null) {
          remaining[winner] -= size;
          score[winner] += r.bids[winner] - cost;
          sum[winner] += r.bids[winner] - cost;
        }
        assert.deepEqual(r.left, remaining);
        assert.deepEqual(r.score, score);
        assert.deepEqual(r.totals, sum);
      });
      assert.deepEqual(leg.score, score);
    }
    assert.deepEqual(log.totals, sum);
    assert.equal(log.winner, sum[0] === sum[1] ? null : Number(sum[0] < sum[1]));
  }
});
test('league 3/1/0, average, mirrored results and draws', () => {
  for (const r of league.stats) {
    assert.equal(r.wins + r.draws + r.losses, 12);
    assert.equal(r.points, 3 * r.wins + r.draws);
    assert.equal(r.average, r.total / 12);
  }
  const twins = [{id:'twin1', bid:sprint}, {id:'twin2', bid:sprint}];
  const draw = runInNewContext(readFileSync(new URL('./game/duel.js', import.meta.url), 'utf8') +
    "\nplayDuel(4242, 'twin1', 'twin2')", { bots: twins });
  assert.equal(draw.winner, null);
  assert(draw.totals[0] > 0 && draw.totals[0] === draw.totals[1]);
  const tied = standings(twins, [draw]);
  assert(tied.every(r => r.draws === 1 && r.points === 1));
  assert.equal(league.stats.reduce((n, r) => n + r.wins - r.losses, 0), 0);
});
test('matched version opponents, seeds and complete order delta', () => {
  assert.equal(new Set(cmp.opponents.map(b => b.id)).size, 3);
  assert.equal(cmp.trials.length, 9);
  let diff = 0;
  for (const t of cmp.trials) {
    const [x, y] = t.logs;
    assert.deepEqual(x.orders, y.orders);
    assert.equal(x.players[1], y.players[1]);
    for (const c of t.changes) {
      assert(c.flip || c.before.gain !== c.after.gain);
      diff += (c.after.winner === 0 ? c.after.gain : 0) - (c.before.winner === 0 ? c.before.gain : 0);
    }
  }
  assert(cmp.changes.length > 0);
  assert.equal(diff, cmp.delta);
  assert.deepEqual(changedOrders(a, a), []);
});
test('JSON round-trip and malformed or altered log rejection', () => {
  const json = exportFullDuelJSON(a);
  assert.deepEqual(importFullDuelJSON(json), a);
  const tampered = JSON.parse(json);
  tampered.log.legs[1].rounds[10].left[0]++;
  tampered.hash = duelHash(tampered.log);
  assert.throws(() => importFullDuelJSON(JSON.stringify(tampered)), /mismatch/);
  assert.throws(() => importFullDuelJSON('{'));
});
console.log(JSON.stringify({ hash:duelHash(a), scores:a.totals, league:league.stats, changes:cmp.changes.length,
  flips:cmp.changes.filter(c=>c.flip).length, scoresXY:cmp.scores, winsXY:cmp.wins, delta:cmp.delta }));
