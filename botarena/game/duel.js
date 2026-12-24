'use strict';

function exportFullDuelJSON(log) {
  return JSON.stringify({ hash: duelHash(log), log }, null, 2);
}

function importFullDuelJSON(text) {
  if (typeof text !== 'string' || text.length > 250000) throw new Error('Log exceeds 250 KB');
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('Invalid JSON'); }
  if (file?.log?.format !== 'botarena/1' || !Array.isArray(file.log.players) ||
      file.log.players.length !== 2) throw new Error('Expected a BotArena v1 duel');
  const expected = playDuel(file.log.seed, ...file.log.players);
  // Compare every field to a local reconstruction. Never run code from the file.
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
        Array.isArray(a) !== Array.isArray(b)) return false;
    return Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  if (!same({ hash: duelHash(expected), log: expected }, file)) {
    throw new Error('Log mismatch. Check the file and installed bot versions.');
  }
  return expected;
}

function duelHash(log) {
  // A reproducible short fingerprint, not authentication.
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(JSON.stringify(log))) {
    hash = Math.imul(hash ^ byte, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function deliveryOrders(seed) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 999999999) {
    throw new Error('Seed must be an integer from 0 to 999999999');
  }
  const roll = randomStream(seed);
  return Array.from({ length: 30 }, (_, i) => {
    const size = 1 + Math.floor(roll() * 5);
    return { number: i + 1, size, ceiling: 8 + Math.floor(roll() * 21), cost: 3 * size };
  });
}

function checkBid(price, { cost, size, ceiling }, capacity) {
  if (price === null) return 'pass';
  if (!Number.isInteger(price)) return 'non-integer';
  if (price <= cost) return 'at or below cost';
  if (price > ceiling) return 'over ceiling';
  if (capacity < size) return 'insufficient capacity';
  return 'valid';
}

// Index 0 always denotes player A, even when B has priority in leg two.
function settleOrder(order, bids, capacity, priority) {
  const status = bids.map((bid, p) => checkBid(bid, order, capacity[p]));
  const eligible = status.map(s => s === 'valid');
  let winner = null, reason = 'no valid bid';
  if (eligible[0] && eligible[1]) {
    if (bids[0] === bids[1]) {
      winner = priority;
      reason = 'seat priority';
    } else {
      winner = bids[0] < bids[1] ? 0 : 1;
      reason = 'lower bid';
    }
  } else if (eligible.includes(true)) {
    winner = eligible.indexOf(true);
    reason = 'only valid bid';
  }
  const gain = winner === null ? 0 : bids[winner] - order.cost;
  const left = capacity.map((n, p) => p === winner ? n - order.size : n);
  return { status, winner, reason, gain, left };
}

function playDuel(seed, a, b) {
  const orders = deliveryOrders(seed);
  const players = [a, b];
  const pair = players.map(id => bots.find(bot => bot.id === id));
  if (!pair[0] || !pair[1] || a === b) throw new Error('Choose two different installed bots');
  const totals = [0, 0];
  const legs = [0, 1].map(priority => {
    let capacity = [24, 24];
    const score = [0, 0];
    // Draws depend on seed and order only. The swapped leg gets identical draws.
    const draw = randomStream(seed ^ 0x75a3964b);
    const rounds = orders.map(order => {
      const roll = draw();
      const sealed = pair.map((bot, p) => {
        const visible = Object.freeze({ ...order, capacity: capacity[p], remaining: 31 - order.number, roll });
        try {
          const price = bot.bid(visible);
          return price === null || Number.isFinite(price) ? price : 'invalid';
        } catch { return 'error'; }
      });
      const result = settleOrder(order, sealed, capacity, priority);
      const { winner, gain } = result;
      if (winner !== null) {
        score[winner] += gain;
        totals[winner] += gain;
      }
      const before = capacity;
      capacity = result.left;
      return { order: order.number, before, bids: sealed, ...result, score: [...score], totals: [...totals] };
    });
    return { seats: [priority, 1 - priority], rounds, score };
  });
  const winner = totals[0] === totals[1] ? null : Number(totals[1] > totals[0]);
  return { format: 'botarena/1', seed, players, orders, legs, totals, winner };
}
