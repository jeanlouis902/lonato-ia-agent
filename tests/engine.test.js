const test = require('node:test');
const assert = require('node:assert/strict');

const Data = require('../js/data.js');
const Engine = require('../js/engine.js');

test('combinationsCount et computeBetCost calculent correctement les paris LONATO', () => {
  assert.equal(Engine.combinationsCount(5, 2), 10);
  assert.equal(Engine.combinationsCount(6, 3), 20);

  const perm2 = Engine.computeBetCost('perm2', 6, 100);
  assert.equal(perm2.lines, 15);
  assert.equal(perm2.totalCost, 1500);

  const banker = Engine.computeBetCost('banker', 5, 200);
  assert.equal(banker.lines, 4);
  assert.equal(banker.totalCost, 800);
});

test('computeStatistics calcule fréquences, retards et paires sur 1..90', () => {
  const stats = Engine.computeStatistics(Data.DEMO_DRAWS);
  assert.equal(stats.totalDraws, 20);
  assert.equal(stats.ballStats.length, 90);
  assert.ok(stats.hotTop[0].count >= 1);
  assert.ok(stats.coldTop[0].gap >= 0);
  assert.ok(stats.topPairs.length > 0);
});

test('generateSelection respecte les contraintes (plage 1..90, inclus, exclus, Banker)', () => {
  const res = Engine.generateSelection(Data.DEMO_DRAWS, {
    modeId: 'banker',
    count: 5,
    strategy: 'balanced',
    includeNumbers: [42],
    excludeNumbers: [7, 23]
  });

  assert.equal(res.numbers.length, 5);
  assert.equal(res.numbers[0], 42);
  assert.equal(res.bankerNumber, 42);
  assert.ok(!res.numbers.includes(7));
  assert.ok(!res.numbers.includes(23));
  assert.equal(new Set(res.numbers).size, 5);
  res.numbers.forEach((n) => {
    assert.ok(n >= 1 && n <= 90);
  });
});

test('generateSelection fonctionne même avec un historique vide', () => {
  const res = Engine.generateSelection([], { modeId: 'nap5', strategy: 'balanced' });
  assert.equal(res.numbers.length, 5);
  assert.equal(new Set(res.numbers).size, 5);
});

test('verifyTicket vérifie correctement NAP, Perm2 et Banker', () => {
  const official = [7, 23, 42, 68, 84];

  const nap2Win = Engine.verifyTicket({ modeId: 'nap2', numbers: [7, 42] }, official);
  assert.equal(nap2Win.won, true);

  const permWin = Engine.verifyTicket({ modeId: 'perm2', numbers: [1, 7, 23, 42, 90] }, official);
  assert.equal(permWin.won, true);
  assert.match(permWin.statusText, /3 paire/);

  const bankerLose = Engine.verifyTicket({ modeId: 'banker', bankerNumber: 10, numbers: [10, 7, 23, 42] }, official);
  assert.equal(bankerLose.won, false);
});

test('parseImportedDraws et handleAgentMessage fonctionnent correctement', () => {
  const imported = Engine.parseImportedDraws('2026-12-01;Loto Cash;18h00;5 18 33 61 88\n12, 24, 36, 48, 60');
  assert.equal(imported.length, 2);
  assert.equal(imported[0].game, 'Loto Cash');
  assert.deepEqual(imported[0].numbers, [5, 18, 33, 61, 88]);

  const chatRes = Engine.handleAgentMessage('Donne-moi une perm de 6 numéros chauds avec le 42', Data.DEMO_DRAWS);
  assert.equal(chatRes.type, 'generation');
  assert.equal(chatRes.selection.modeId, 'perm2');
  assert.equal(chatRes.selection.numbers.length, 6);
  assert.ok(chatRes.selection.numbers.includes(42));
});

test('filtrage par jour de la semaine fonctionne dans computeStatistics, generateSelection et chat', () => {
  // 2026-11-24 et 2026-11-17 sont des mardis (dayIndex = 2)
  assert.equal(Engine.getDayOfWeekIndex('2026-11-24'), 2);
  const tuesdayStats = Engine.computeStatistics(Data.DEMO_DRAWS, 'all', '2');
  assert.equal(tuesdayStats.totalDraws, 2);

  const genTue = Engine.generateSelection(Data.DEMO_DRAWS, {
    modeId: 'nap2',
    dayFilter: '2',
    gameName: 'Loto Cash'
  });
  assert.equal(genTue.dayFilter, '2');
  assert.match(genTue.reasoning[0], /Mardi/);

  const chatTue = Engine.handleAgentMessage('Tire-moi un Two Sure pour mardi', Data.DEMO_DRAWS);
  assert.equal(chatTue.selection.dayFilter, '2');
  assert.equal(chatTue.selection.game, 'Loto Cash');
});

test('OFFICIAL_DRAWS contient 1480 tirages (Cash + Boom + Benz + Detente + Kadoo + King) et parseImportedDraws gere le format WhatsApp', () => {
  assert.equal(Data.OFFICIAL_DRAWS.length, 1480);
  assert.equal(Data.OFFICIAL_DRAWS[0].drawNumber, 179);
  assert.deepEqual(Data.OFFICIAL_DRAWS[0].numbers, [61, 40, 89, 34, 22]);
  assert.ok(Data.OFFICIAL_DRAWS.some((d) => d.id === 'off-benz-1871' && d.date === '2026-11-25'));
  assert.ok(Data.OFFICIAL_DRAWS.some((d) => d.id === 'off-detente-17' && d.secondNumbers.length === 5));
  assert.ok(Data.OFFICIAL_DRAWS.some((d) => d.id === 'off-kadoo-935' && d.date === '2026-11-20'));
  assert.ok(Data.OFFICIAL_DRAWS.some((d) => d.id === 'off-king-177' && d.date === '2026-11-20'));

  const detenteStats = Engine.computeStatistics(Data.OFFICIAL_DRAWS, 'Loto Détente');
  assert.equal(detenteStats.totalDraws, 17);
  // Boule 77 est dans secondNumbers du tirage 017 de Loto Detente
  assert.ok(detenteStats.ballStats[76].count >= 1);

  const waImport = Engine.parseImportedDraws(
    '*RÉSULTATS COMPLETS LOTO BOOM*\n2️⃣0️⃣2️⃣6️⃣\n001: *51-45-57-16-07*\n065  79-03-29-24-28'
  );
  assert.equal(waImport.length, 2);
  assert.equal(waImport[0].game, 'Loto Boom');
  assert.equal(waImport[0].drawNumber, 1);
  assert.deepEqual(waImport[0].numbers, [51, 45, 57, 16, 7]);
  assert.equal(waImport[1].drawNumber, 65);
  assert.deepEqual(waImport[1].numbers, [79, 3, 29, 24, 28]);

  const gameNames = new Set(Data.LONATO_GAMES.map((g) => g.name));
  ['Loto Matinal', 'Lotto Diamant', 'Loto Gold', 'Loto Cash', 'Loto Boom', 'Loto Benz', 'Loto Prestige', 'Loto Million', 'Loto Super', 'Loto Kadoo', 'Loto King', 'Loto Sam', 'Loto Bingo', 'Loto Détente'].forEach((name) => {
    assert.ok(gameNames.has(name), `Jeu manquant: ${name}`);
  });
  const sunday = Data.DAYS_OF_WEEK.find((d) => d.dayIndex === 0);
  assert.equal(sunday.slots.length, 1);
  assert.equal(sunday.slots[0].slot, '16h00');
});

test('mergeSyncPayloads fusionne sans perte les tirages hors-ligne PC et telephone', () => {
  const local = {
    savedAiDraws: [
      { id: 'tel-1', date: '2026-12-03', createdAt: '2026-12-03T10:00:00.000Z', numbers: [5, 12] },
      { id: 'del-me', date: '2026-12-01', createdAt: '2026-12-01T10:00:00.000Z', numbers: [1, 2] }
    ],
    dayPicks: {
      '2': { numbers: [7, 42], updatedAt: '2026-12-03T11:00:00.000Z' }
    },
    userDraws: [
      { id: 'u-1', date: '2026-12-02', game: 'Loto Benz', numbers: [10, 20, 30, 40, 50] }
    ],
    deletedIds: {}
  };

  const remote = {
    savedAiDraws: [
      { id: 'pc-1', date: '2026-12-03', createdAt: '2026-12-03T12:00:00.000Z', numbers: [33, 77] }
    ],
    dayPicks: {
      '2': { numbers: [9], updatedAt: '2026-12-02T09:00:00.000Z' },
      '4': { numbers: [18, 64], updatedAt: '2026-12-03T08:00:00.000Z' }
    },
    userDraws: [
      { id: 'u-2', date: '2026-12-03', game: 'Loto Super', numbers: [2, 14, 28, 55, 89] }
    ],
    deletedIds: {
      'del-me': '2026-12-03T09:00:00.000Z'
    }
  };

  const merged = Engine.mergeSyncPayloads(local, remote);
  assert.deepEqual(merged.savedAiDraws.map((x) => x.id), ['pc-1', 'tel-1']);
  assert.deepEqual(merged.dayPicks['2'].numbers, [7, 42]);
  assert.deepEqual(merged.dayPicks['4'].numbers, [18, 64]);
  assert.equal(merged.userDraws.length, 2);

  // Vérifie qu'un tirage modifié (updatedAt plus récent) l'emporte lors de la synchro
  const editedMerge = Engine.mergeSyncPayloads(
    { userDraws: [{ id: 'u-1', date: '2026-12-02', game: 'Loto Benz', numbers: [1, 2, 3, 4, 5], updatedAt: '2026-12-03T15:00:00.000Z' }] },
    { userDraws: [{ id: 'u-1', date: '2026-12-02', game: 'Loto Benz', numbers: [10, 20, 30, 40, 50], createdAt: '2026-12-02T14:00:00.000Z' }] }
  );
  assert.deepEqual(editedMerge.userDraws[0].numbers, [1, 2, 3, 4, 5]);
});

test('evaluateAiDraws calcule reussites, echecs, en attente et taux % (y compris Double Chance)', () => {
  const aiDraws = [
    { id: 'ai-win', date: '2026-12-03', game: 'Loto Million', modeId: 'nap2', modeLabel: 'NAP 2 / Two Sure', numbers: [10, 20] },
    { id: 'ai-lose', date: '2026-12-03', game: 'Loto Million', modeId: 'nap2', modeLabel: 'NAP 2 / Two Sure', numbers: [10, 90] },
    { id: 'ai-dc', date: '2026-11-29', game: 'Loto Détente', modeLabel: 'NAP 2 / Two Sure (2 numéros)', numbers: [1, 77] },
    { id: 'ai-wait', date: '2026-12-04', game: 'Loto Kadoo', modeId: 'nap2', modeLabel: 'NAP 2 / Two Sure', numbers: [7, 42] }
  ];
  const officialDraws = [
    { id: 'off-1', date: '2026-12-03', game: 'Loto Million', numbers: [10, 20, 30, 40, 50] },
    { id: 'off-2', date: '2026-11-29', game: 'Loto Détente', numbers: [60, 44, 19, 67, 63], secondNumbers: [77, 72, 1, 29, 41] }
  ];

  const report = Engine.evaluateAiDraws(aiDraws, officialDraws);
  assert.equal(report.totalAiDraws, 4);
  assert.equal(report.verifiedCount, 3);
  assert.equal(report.winCount, 2);
  assert.equal(report.loseCount, 1);
  assert.equal(report.pendingCount, 1);
  assert.equal(report.winRate, 66.7);
  assert.equal(report.loseRate, 33.3);
  assert.equal(report.evaluations[0].status, 'win');
  assert.equal(report.evaluations[1].status, 'lose');
  assert.equal(report.evaluations[2].status, 'win');
  assert.equal(report.evaluations[3].status, 'pending');
});

test('removePendingAiDraws supprime uniquement les tirages IA en attente', () => {
  const aiDraws = [
    { id: 'ai-win', date: '2026-12-03', game: 'Loto Million', modeId: 'nap2', numbers: [10, 20] },
    { id: 'ai-wait-1', date: '2026-12-04', game: 'Loto Kadoo', modeId: 'nap2', numbers: [7, 42] },
    { id: 'ai-wait-2', date: '2026-12-08', game: 'Loto Cash', modeId: 'nap2', numbers: [32, 61] }
  ];
  const officialDraws = [
    { id: 'off-1', date: '2026-12-03', game: 'Loto Million', numbers: [10, 20, 30, 40, 50] }
  ];

  const { kept, removedIds } = Engine.removePendingAiDraws(aiDraws, officialDraws);
  assert.deepEqual(kept.map((x) => x.id), ['ai-win']);
  assert.deepEqual(removedIds, ['ai-wait-1', 'ai-wait-2']);
});
