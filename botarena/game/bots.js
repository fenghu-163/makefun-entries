// Register a pure function of the current order and your own capacity.
// Return a whole price or null to pass. All roster entries enter the league.
'use strict';
const bots = [];
function registerBot(id, name, style, bid) {
  if (!/^[a-z][a-z0-9_-]{0,23}$/.test(id) || bots.some(b => b.id === id) ||
      !/^[a-zA-Z0-9 ._-]{1,16}$/.test(name) || typeof bid !== 'function') {
    throw new Error('Check bot ID, name and bid function');
  }
  bots.push(Object.freeze({ id, name, style, bid }));
}

function sprint({ size, cost, ceiling, capacity }) {
  const price = cost + size + 1;
  return size <= capacity && price <= ceiling ? price : null;
}

function marge({ size, cost, ceiling, capacity }) {
  return size <= capacity && ceiling - cost >= 6 ? ceiling : null;
}

function taktik({ size, cost, ceiling, capacity, remaining }) {
  // Protect scarce space early, lower the target as the last order approaches.
  const reserve = capacity < remaining ? 3 : 1;
  const price = cost + Math.ceil(size * 1.5) + reserve;
  return size <= capacity && price <= ceiling ? price : null;
}

function flux({ size, cost, ceiling, capacity, roll }) {
  if (size > capacity || ceiling <= cost || roll < 0.08) return null;
  return cost + 1 + Math.floor(roll * (ceiling - cost));
}

function taktikII({ size, cost, ceiling, capacity, remaining }) {
  if (size > capacity || ceiling <= cost) return null;
  const tight = remaining > capacity;
  if (tight && ceiling - cost < 2 * size) return null;
  const target = tight ? 4 + 2 * size : 1 + size;
  return Math.min(ceiling, cost + target);
}

registerBot('sprint', 'Sprint', 'Volume', sprint);
registerBot('marge', 'Marge', 'High margin', marge);
registerBot('taktik', 'Taktik', 'Adaptive', taktik);
registerBot('flux', 'Flux', 'Seeded random', flux);
registerBot('taktik-2', 'Taktik II', 'Adaptive v2', taktikII);
Object.freeze(bots);
