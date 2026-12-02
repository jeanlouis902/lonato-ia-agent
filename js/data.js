(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LonatoData = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Catalogue des principaux tirages Loto 5/90 de la LONATO (Togo).
   * Note : Les jours et horaires peuvent évoluer selon le calendrier officiel de la LONATO.
   */
  const LONATO_GAMES = [
    { id: 'loto-matinal', name: 'Loto Matinal', schedule: 'Quotidien · 09h00', type: '5/90 (Double Chance possible)' },
    { id: 'loto-detente', name: 'Loto Détente', schedule: 'Quotidien · 13h00', type: '5/90 (Double Chance possible)' },
    { id: 'loto-gold', name: 'Loto Gold', schedule: 'Lundi · 18h00', type: '5/90 Classique' },
    { id: 'loto-cash', name: 'Loto Cash', schedule: 'Mardi · 13h00', type: '5/90 Classique' },
    { id: 'loto-benz', name: 'Loto Benz', schedule: 'Mercredi · 13h00', type: '5/90 Classique' },
    { id: 'loto-super', name: 'Loto Super', schedule: 'Jeudi · 18h00', type: '5/90 Classique' },
    { id: 'loto-kadoo', name: 'Loto Kadoo', schedule: 'Vendredi · 13h00', type: '5/90 (+ Bonus possible)' },
    { id: 'loto-sam', name: 'Loto Sam', schedule: 'Samedi · 13h00', type: '5/90 Classique' },
    { id: 'loto-bingo', name: 'Loto Bingo', schedule: 'Samedi / Dimanche · 18h00', type: '5/90 Classique' },
    { id: 'loto-diamant', name: 'Lotto Diamant', schedule: 'Tirages spéciaux · 18h00', type: '5/90 (+ Bonus possible)' }
  ];

  /**
   * Modes de paris supportés sur le Loto 5/90 LONATO.
   */
  const BET_MODES = {
    nap1: {
      id: 'nap1',
      label: 'NAP 1 (1 numéro)',
      shortLabel: 'NAP 1',
      minNumbers: 1,
      maxNumbers: 1,
      defaultCount: 1,
      description: '1 numéro doit sortir parmi les 5 boules gagnantes.'
    },
    nap2: {
      id: 'nap2',
      label: 'NAP 2 / Two Sure (2 numéros)',
      shortLabel: 'NAP 2',
      minNumbers: 2,
      maxNumbers: 2,
      defaultCount: 2,
      description: 'Les 2 numéros choisis doivent sortir dans le tirage.'
    },
    nap3: {
      id: 'nap3',
      label: 'NAP 3 / Triple (3 numéros)',
      shortLabel: 'NAP 3',
      minNumbers: 3,
      maxNumbers: 3,
      defaultCount: 3,
      description: 'Les 3 numéros choisis doivent tous sortir dans le tirage.'
    },
    nap4: {
      id: 'nap4',
      label: 'NAP 4 (4 numéros)',
      shortLabel: 'NAP 4',
      minNumbers: 4,
      maxNumbers: 4,
      defaultCount: 4,
      description: 'Les 4 numéros choisis doivent sortir parmi les 5 gagnants.'
    },
    nap5: {
      id: 'nap5',
      label: 'NAP 5 (5 numéros exacts)',
      shortLabel: 'NAP 5',
      minNumbers: 5,
      maxNumbers: 5,
      defaultCount: 5,
      description: 'Le gros lot : les 5 numéros gagnants exacts du tirage.'
    },
    perm2: {
      id: 'perm2',
      label: 'Permutation NAP 2 (Perm 2)',
      shortLabel: 'Perm 2',
      minNumbers: 3,
      maxNumbers: 12,
      defaultCount: 5,
      description: 'Génère toutes les paires (NAP 2) possibles parmi votre sélection.'
    },
    perm3: {
      id: 'perm3',
      label: 'Permutation NAP 3 (Perm 3)',
      shortLabel: 'Perm 3',
      minNumbers: 4,
      maxNumbers: 10,
      defaultCount: 5,
      description: 'Génère tous les trios (NAP 3) possibles parmi votre sélection.'
    },
    banker: {
      id: 'banker',
      label: 'Banker (1 pivot + supports)',
      shortLabel: 'Banker',
      minNumbers: 3,
      maxNumbers: 12,
      defaultCount: 5,
      description: '1 numéro pivot (Banker) combiné avec chacun des numéros de support.'
    },
    turbo2: {
      id: 'turbo2',
      label: 'Turbo (2 numéros en tête)',
      shortLabel: 'Turbo',
      minNumbers: 2,
      maxNumbers: 2,
      defaultCount: 2,
      description: '2 numéros devant apparaître dans les premières boules tirées.'
    }
  };

  const STRATEGIES = {
    balanced: {
      id: 'balanced',
      label: 'Équilibrée IA (Recommandée)',
      description: 'Combine numéros chauds, retards modérés, affinités, parité et répartition des dizaines.'
    },
    hot: {
      id: 'hot',
      label: 'Numéros Chauds (Tendances)',
      description: 'Privilégie les numéros les plus fréquents sur les tirages récents.'
    },
    cold: {
      id: 'cold',
      label: 'Numéros en Retard (Écarts)',
      description: 'Cible les numéros absents depuis le plus grand nombre de tirages.'
    },
    affinity: {
      id: 'affinity',
      label: 'Affinités & Paires',
      description: 'Sélectionne des numéros qui apparaissent souvent ensemble dans l’historique.'
    },
    random: {
      id: 'random',
      label: 'Hasard Pur (Uniforme)',
      description: 'Tirage équiprobable cryptographique sans biais historique (conforme au hasard réel).'
    }
  };

  /**
   * Jeu de démonstration initial (clairement marqué isDemo: true)
   * afin de permettre à l'utilisateur de tester l'analyse immédiatement
   * avant d'importer ou saisir ses propres tirages officiels LONATO.
   */
  const DEMO_DRAWS = [
    { id: 'demo-1', date: '2026-11-30', game: 'Loto Bingo', slot: '18h00', numbers: [7, 23, 42, 68, 84], bonus: null, isDemo: true },
    { id: 'demo-2', date: '2026-11-29', game: 'Loto Super', slot: '18h00', numbers: [12, 23, 35, 51, 77], bonus: null, isDemo: true },
    { id: 'demo-3', date: '2026-11-28', game: 'Loto Gold', slot: '18h00', numbers: [4, 19, 42, 61, 89], bonus: null, isDemo: true },
    { id: 'demo-4', date: '2026-11-27', game: 'Loto Sam', slot: '18h00', numbers: [15, 28, 44, 70, 84], bonus: null, isDemo: true },
    { id: 'demo-5', date: '2026-11-26', game: 'Loto Kadoo', slot: '18h00', numbers: [7, 31, 49, 63, 78], bonus: 11, isDemo: true },
    { id: 'demo-6', date: '2026-11-25', game: 'Loto Benz', slot: '18h00', numbers: [9, 23, 38, 56, 81], bonus: null, isDemo: true },
    { id: 'demo-7', date: '2026-11-24', game: 'Loto Cash', slot: '18h00', numbers: [2, 17, 42, 64, 77], bonus: null, isDemo: true },
    { id: 'demo-8', date: '2026-11-23', game: 'Loto Bingo', slot: '18h00', numbers: [14, 29, 45, 68, 86], bonus: null, isDemo: true },
    { id: 'demo-9', date: '2026-11-22', game: 'Loto Super', slot: '18h00', numbers: [7, 21, 35, 58, 72], bonus: null, isDemo: true },
    { id: 'demo-10', date: '2026-11-21', game: 'Loto Gold', slot: '18h00', numbers: [11, 25, 42, 53, 84], bonus: null, isDemo: true },
    { id: 'demo-11', date: '2026-11-20', game: 'Loto Sam', slot: '18h00', numbers: [6, 18, 33, 61, 79], bonus: null, isDemo: true },
    { id: 'demo-12', date: '2026-11-19', game: 'Loto Kadoo', slot: '18h00', numbers: [12, 27, 49, 67, 88], bonus: 35, isDemo: true },
    { id: 'demo-13', date: '2026-11-18', game: 'Loto Benz', slot: '18h00', numbers: [3, 23, 41, 59, 74], bonus: null, isDemo: true },
    { id: 'demo-14', date: '2026-11-17', game: 'Loto Cash', slot: '18h00', numbers: [8, 19, 36, 68, 82], bonus: null, isDemo: true },
    { id: 'demo-15', date: '2026-11-16', game: 'Loto Bingo', slot: '18h00', numbers: [10, 26, 44, 57, 90], bonus: null, isDemo: true },
    { id: 'demo-16', date: '2026-11-15', game: 'Loto Super', slot: '18h00', numbers: [5, 22, 39, 64, 77], bonus: null, isDemo: true },
    { id: 'demo-17', date: '2026-11-14', game: 'Loto Gold', slot: '18h00', numbers: [13, 30, 42, 55, 85], bonus: null, isDemo: true },
    { id: 'demo-18', date: '2026-11-13', game: 'Loto Sam', slot: '18h00', numbers: [7, 24, 48, 62, 76], bonus: null, isDemo: true },
    { id: 'demo-19', date: '2026-11-12', game: 'Loto Kadoo', slot: '18h00', numbers: [16, 32, 51, 69, 83], bonus: 4, isDemo: true },
    { id: 'demo-20', date: '2026-11-11', game: 'Loto Benz', slot: '18h00', numbers: [1, 20, 35, 60, 80], bonus: null, isDemo: true }
  ];

  /**
   * Tirages officiels LONATO ajoutés depuis les résultats vérifiés.
   */
  const OFFICIAL_DRAWS = [
    { id: 'off-cash-179', date: '2026-12-01', game: 'Loto Cash', slot: '13h00', drawNumber: 179, numbers: [61, 40, 89, 34, 22], bonus: null, isDemo: false }
  ];

  const DAYS_OF_WEEK = [
    { dayIndex: 1, short: 'Lun', name: 'Lundi', defaultGame: 'Loto Gold' },
    { dayIndex: 2, short: 'Mar', name: 'Mardi', defaultGame: 'Loto Cash' },
    { dayIndex: 3, short: 'Mer', name: 'Mercredi', defaultGame: 'Loto Benz' },
    { dayIndex: 4, short: 'Jeu', name: 'Jeudi', defaultGame: 'Loto Super' },
    { dayIndex: 5, short: 'Ven', name: 'Vendredi', defaultGame: 'Loto Kadoo' },
    { dayIndex: 6, short: 'Sam', name: 'Samedi', defaultGame: 'Loto Sam' },
    { dayIndex: 0, short: 'Dim', name: 'Dimanche', defaultGame: 'Loto Bingo' }
  ];

  return {
    LONATO_GAMES,
    DAYS_OF_WEEK,
    BET_MODES,
    STRATEGIES,
    OFFICIAL_DRAWS,
    DEMO_DRAWS
  };
});
