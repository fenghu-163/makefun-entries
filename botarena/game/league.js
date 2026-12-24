'use strict';

function roundRobin(seeds, roster = bots) {
  const fixtures = [];
  for (let i = 0; i < roster.length; i++) {
    for (let j = i + 1; j < roster.length; j++) {
      for (const seed of seeds) {
        fixtures.push(playDuel(seed, roster[i].id, roster[j].id));
      }
    }
  }
  return { stats: standings(roster, fixtures), fixtures };
}

function standings(roster, fixtures) {
  const stats = roster.map(bot => ({ id: bot.id, wins: 0, draws: 0, losses: 0, points: 0, total: 0 }));
  for (const log of fixtures) {
    log.players.forEach((id, p) => {
      const row = stats.find(r => r.id === id);
      if (log.winner === null) row.draws++;
      else if (log.winner === p) row.wins++;
      else row.losses++;
      row.total += log.totals[p];
      row.points = 3 * row.wins + row.draws;
      row.average = row.total / (row.wins + row.draws + row.losses);
    });
  }
  return stats.sort((a, b) => b.points - a.points || b.average - a.average);
}

function changedOrders(x, y) {
  const changes = [];
  x.legs.forEach((leg, l) => leg.rounds.forEach((before, i) => {
    const after = y.legs[l].rounds[i];
    // Player 0 represents either version. A new bid with unchanged settlement is not a result change.
    if (before.winner !== after.winner || before.gain !== after.gain) {
      changes.push({ leg: l, order: i + 1, before, after, flip: before.winner !== after.winner });
    }
  }));
  return changes;
}

function compareVersions(x, y, seeds) {
  const opponents = bots.filter(bot => bot.id !== x && bot.id !== y).slice(0, 3);
  const trials = opponents.flatMap(({ id }) => seeds.map(seed => {
    const logs = [playDuel(seed, x, id), playDuel(seed, y, id)];
    const changes = changedOrders(...logs);
    return { opponent: id, seed, logs, changes, delta: logs[1].totals[0] - logs[0].totals[0] };
  }));
  const scores = [0, 1].map(v => trials.reduce((s, t) => s + t.logs[v].totals[0], 0));
  const wins = [0, 1].map(v => trials.filter(t => t.logs[v].winner === 0).length);
  const changes = trials.flatMap((t, trial) => t.changes.map(c => ({ ...c, trial })));
  return { opponents, trials, changes, scores, wins, delta: scores[1] - scores[0] };
}
