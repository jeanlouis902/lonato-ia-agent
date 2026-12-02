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
    { id: 'off-cash-179', date: '2026-12-01', game: 'Loto Cash', slot: '13h00', drawNumber: 179, numbers: [61, 40, 89, 34, 22], bonus: null, isDemo: false },
    { id: 'off-cash-178', date: '2026-11-24', game: 'Loto Cash', slot: '13h00', drawNumber: 178, numbers: [45, 30, 36, 47, 49], bonus: null, isDemo: false },
    { id: 'off-cash-177', date: '2026-11-17', game: 'Loto Cash', slot: '13h00', drawNumber: 177, numbers: [38, 81, 36, 34, 8], bonus: null, isDemo: false },
    { id: 'off-cash-176', date: '2026-11-10', game: 'Loto Cash', slot: '13h00', drawNumber: 176, numbers: [66, 32, 48, 61, 52], bonus: null, isDemo: false },
    { id: 'off-cash-175', date: '2026-11-03', game: 'Loto Cash', slot: '13h00', drawNumber: 175, numbers: [82, 23, 24, 73, 72], bonus: null, isDemo: false },
    { id: 'off-cash-174', date: '2026-10-27', game: 'Loto Cash', slot: '13h00', drawNumber: 174, numbers: [9, 1, 44, 65, 6], bonus: null, isDemo: false },
    { id: 'off-cash-173', date: '2026-10-20', game: 'Loto Cash', slot: '13h00', drawNumber: 173, numbers: [26, 64, 80, 77, 8], bonus: null, isDemo: false },
    { id: 'off-cash-172', date: '2026-10-13', game: 'Loto Cash', slot: '13h00', drawNumber: 172, numbers: [73, 72, 19, 32, 1], bonus: null, isDemo: false },
    { id: 'off-cash-171', date: '2026-10-06', game: 'Loto Cash', slot: '13h00', drawNumber: 171, numbers: [78, 15, 43, 4, 11], bonus: null, isDemo: false },
    { id: 'off-cash-170', date: '2026-09-29', game: 'Loto Cash', slot: '13h00', drawNumber: 170, numbers: [89, 6, 40, 32, 18], bonus: null, isDemo: false },
    { id: 'off-cash-169', date: '2026-09-22', game: 'Loto Cash', slot: '13h00', drawNumber: 169, numbers: [29, 14, 30, 87, 56], bonus: null, isDemo: false },
    { id: 'off-cash-168', date: '2026-09-15', game: 'Loto Cash', slot: '13h00', drawNumber: 168, numbers: [23, 69, 19, 38, 26], bonus: null, isDemo: false },
    { id: 'off-cash-167', date: '2026-09-08', game: 'Loto Cash', slot: '13h00', drawNumber: 167, numbers: [57, 12, 64, 44, 63], bonus: null, isDemo: false },
    { id: 'off-cash-166', date: '2026-09-01', game: 'Loto Cash', slot: '13h00', drawNumber: 166, numbers: [25, 57, 13, 63, 66], bonus: null, isDemo: false },
    { id: 'off-cash-165', date: '2026-08-25', game: 'Loto Cash', slot: '13h00', drawNumber: 165, numbers: [26, 21, 15, 12, 1], bonus: null, isDemo: false },
    { id: 'off-cash-164', date: '2026-08-18', game: 'Loto Cash', slot: '13h00', drawNumber: 164, numbers: [61, 57, 13, 33, 85], bonus: null, isDemo: false },
    { id: 'off-cash-163', date: '2026-08-11', game: 'Loto Cash', slot: '13h00', drawNumber: 163, numbers: [69, 87, 23, 83, 35], bonus: null, isDemo: false },
    { id: 'off-cash-162', date: '2026-08-04', game: 'Loto Cash', slot: '13h00', drawNumber: 162, numbers: [34, 68, 77, 10, 87], bonus: null, isDemo: false },
    { id: 'off-cash-161', date: '2026-07-28', game: 'Loto Cash', slot: '13h00', drawNumber: 161, numbers: [82, 35, 48, 20, 72], bonus: null, isDemo: false },
    { id: 'off-cash-160', date: '2026-07-21', game: 'Loto Cash', slot: '13h00', drawNumber: 160, numbers: [25, 65, 82, 70, 52], bonus: null, isDemo: false },
    { id: 'off-cash-159', date: '2026-07-14', game: 'Loto Cash', slot: '13h00', drawNumber: 159, numbers: [86, 43, 82, 79, 76], bonus: null, isDemo: false },
    { id: 'off-cash-158', date: '2026-07-07', game: 'Loto Cash', slot: '13h00', drawNumber: 158, numbers: [62, 85, 83, 32, 51], bonus: null, isDemo: false },
    { id: 'off-cash-157', date: '2026-06-30', game: 'Loto Cash', slot: '13h00', drawNumber: 157, numbers: [4, 11, 65, 68, 46], bonus: null, isDemo: false },
    { id: 'off-cash-156', date: '2026-06-23', game: 'Loto Cash', slot: '13h00', drawNumber: 156, numbers: [34, 55, 69, 23, 61], bonus: null, isDemo: false },
    { id: 'off-cash-155', date: '2026-06-16', game: 'Loto Cash', slot: '13h00', drawNumber: 155, numbers: [24, 54, 43, 80, 64], bonus: null, isDemo: false },
    { id: 'off-cash-154', date: '2026-06-09', game: 'Loto Cash', slot: '13h00', drawNumber: 154, numbers: [28, 22, 88, 74, 43], bonus: null, isDemo: false },
    { id: 'off-cash-153', date: '2026-06-02', game: 'Loto Cash', slot: '13h00', drawNumber: 153, numbers: [77, 24, 41, 30, 6], bonus: null, isDemo: false },
    { id: 'off-cash-152', date: '2026-05-26', game: 'Loto Cash', slot: '13h00', drawNumber: 152, numbers: [67, 45, 51, 72, 33], bonus: null, isDemo: false },
    { id: 'off-cash-151', date: '2026-05-19', game: 'Loto Cash', slot: '13h00', drawNumber: 151, numbers: [81, 89, 23, 85, 54], bonus: null, isDemo: false },
    { id: 'off-cash-150', date: '2026-05-12', game: 'Loto Cash', slot: '13h00', drawNumber: 150, numbers: [42, 30, 72, 76, 26], bonus: null, isDemo: false },
    { id: 'off-cash-149', date: '2026-05-05', game: 'Loto Cash', slot: '13h00', drawNumber: 149, numbers: [25, 5, 46, 49, 42], bonus: null, isDemo: false },
    { id: 'off-cash-148', date: '2026-04-28', game: 'Loto Cash', slot: '13h00', drawNumber: 148, numbers: [86, 11, 5, 37, 16], bonus: null, isDemo: false },
    { id: 'off-cash-147', date: '2026-04-21', game: 'Loto Cash', slot: '13h00', drawNumber: 147, numbers: [69, 82, 10, 19, 43], bonus: null, isDemo: false },
    { id: 'off-cash-146', date: '2026-04-14', game: 'Loto Cash', slot: '13h00', drawNumber: 146, numbers: [8, 13, 88, 42, 16], bonus: null, isDemo: false },
    { id: 'off-cash-145', date: '2026-04-07', game: 'Loto Cash', slot: '13h00', drawNumber: 145, numbers: [2, 42, 60, 78, 5], bonus: null, isDemo: false },
    { id: 'off-cash-144', date: '2026-03-31', game: 'Loto Cash', slot: '13h00', drawNumber: 144, numbers: [11, 32, 64, 21, 10], bonus: null, isDemo: false },
    { id: 'off-cash-143', date: '2026-03-24', game: 'Loto Cash', slot: '13h00', drawNumber: 143, numbers: [15, 35, 51, 74, 41], bonus: null, isDemo: false },
    { id: 'off-cash-142', date: '2026-03-17', game: 'Loto Cash', slot: '13h00', drawNumber: 142, numbers: [56, 85, 33, 36, 60], bonus: null, isDemo: false },
    { id: 'off-cash-141', date: '2026-03-10', game: 'Loto Cash', slot: '13h00', drawNumber: 141, numbers: [46, 16, 58, 84, 49], bonus: null, isDemo: false },
    { id: 'off-cash-140', date: '2026-03-03', game: 'Loto Cash', slot: '13h00', drawNumber: 140, numbers: [25, 81, 71, 11, 10], bonus: null, isDemo: false },
    { id: 'off-cash-139', date: '2026-02-24', game: 'Loto Cash', slot: '13h00', drawNumber: 139, numbers: [85, 79, 48, 39, 19], bonus: null, isDemo: false },
    { id: 'off-cash-138', date: '2026-02-17', game: 'Loto Cash', slot: '13h00', drawNumber: 138, numbers: [5, 45, 9, 52, 39], bonus: null, isDemo: false },
    { id: 'off-cash-137', date: '2026-02-10', game: 'Loto Cash', slot: '13h00', drawNumber: 137, numbers: [37, 50, 56, 12, 38], bonus: null, isDemo: false },
    { id: 'off-cash-136', date: '2026-02-03', game: 'Loto Cash', slot: '13h00', drawNumber: 136, numbers: [11, 77, 32, 18, 55], bonus: null, isDemo: false },
    { id: 'off-cash-135', date: '2026-01-27', game: 'Loto Cash', slot: '13h00', drawNumber: 135, numbers: [4, 17, 31, 68, 86], bonus: null, isDemo: false },
    { id: 'off-cash-134', date: '2026-01-20', game: 'Loto Cash', slot: '13h00', drawNumber: 134, numbers: [9, 45, 40, 71, 14], bonus: null, isDemo: false },
    { id: 'off-cash-133', date: '2026-01-13', game: 'Loto Cash', slot: '13h00', drawNumber: 133, numbers: [73, 18, 82, 81, 20], bonus: null, isDemo: false },
    { id: 'off-cash-132', date: '2026-01-06', game: 'Loto Cash', slot: '13h00', drawNumber: 132, numbers: [16, 69, 86, 2, 19], bonus: null, isDemo: false },
    { id: 'off-cash-131', date: '2025-12-30', game: 'Loto Cash', slot: '13h00', drawNumber: 131, numbers: [24, 44, 37, 67, 65], bonus: null, isDemo: false },
    { id: 'off-cash-130', date: '2025-12-23', game: 'Loto Cash', slot: '13h00', drawNumber: 130, numbers: [10, 23, 33, 88, 52], bonus: null, isDemo: false },
    { id: 'off-cash-129', date: '2025-12-16', game: 'Loto Cash', slot: '13h00', drawNumber: 129, numbers: [87, 64, 59, 85, 70], bonus: null, isDemo: false },
    { id: 'off-cash-128', date: '2025-12-09', game: 'Loto Cash', slot: '13h00', drawNumber: 128, numbers: [10, 23, 31, 68, 39], bonus: null, isDemo: false },
    { id: 'off-cash-127', date: '2025-12-02', game: 'Loto Cash', slot: '13h00', drawNumber: 127, numbers: [11, 38, 22, 31, 36], bonus: null, isDemo: false },
    { id: 'off-cash-126', date: '2025-11-25', game: 'Loto Cash', slot: '13h00', drawNumber: 126, numbers: [28, 14, 48, 76, 35], bonus: null, isDemo: false },
    { id: 'off-cash-125', date: '2025-11-18', game: 'Loto Cash', slot: '13h00', drawNumber: 125, numbers: [64, 2, 40, 54, 80], bonus: null, isDemo: false },
    { id: 'off-cash-124', date: '2025-11-11', game: 'Loto Cash', slot: '13h00', drawNumber: 124, numbers: [49, 39, 62, 1, 28], bonus: null, isDemo: false },
    { id: 'off-cash-123', date: '2025-11-04', game: 'Loto Cash', slot: '13h00', drawNumber: 123, numbers: [4, 67, 32, 39, 41], bonus: null, isDemo: false },
    { id: 'off-cash-122', date: '2025-10-28', game: 'Loto Cash', slot: '13h00', drawNumber: 122, numbers: [9, 88, 4, 35, 74], bonus: null, isDemo: false },
    { id: 'off-cash-121', date: '2025-10-21', game: 'Loto Cash', slot: '13h00', drawNumber: 121, numbers: [31, 25, 8, 57, 76], bonus: null, isDemo: false },
    { id: 'off-cash-120', date: '2025-10-14', game: 'Loto Cash', slot: '13h00', drawNumber: 120, numbers: [53, 11, 23, 51, 34], bonus: null, isDemo: false },
    { id: 'off-cash-119', date: '2025-10-07', game: 'Loto Cash', slot: '13h00', drawNumber: 119, numbers: [44, 85, 35, 28, 84], bonus: null, isDemo: false },
    { id: 'off-cash-118', date: '2025-09-30', game: 'Loto Cash', slot: '13h00', drawNumber: 118, numbers: [54, 80, 68, 76, 36], bonus: null, isDemo: false },
    { id: 'off-cash-117', date: '2025-09-23', game: 'Loto Cash', slot: '13h00', drawNumber: 117, numbers: [75, 71, 67, 7, 49], bonus: null, isDemo: false },
    { id: 'off-cash-116', date: '2025-09-16', game: 'Loto Cash', slot: '13h00', drawNumber: 116, numbers: [3, 63, 36, 29, 16], bonus: null, isDemo: false },
    { id: 'off-cash-115', date: '2025-09-09', game: 'Loto Cash', slot: '13h00', drawNumber: 115, numbers: [55, 86, 74, 15, 84], bonus: null, isDemo: false },
    { id: 'off-cash-114', date: '2025-09-02', game: 'Loto Cash', slot: '13h00', drawNumber: 114, numbers: [24, 39, 16, 6, 1], bonus: null, isDemo: false },
    { id: 'off-cash-113', date: '2025-08-26', game: 'Loto Cash', slot: '13h00', drawNumber: 113, numbers: [22, 34, 55, 81, 71], bonus: null, isDemo: false },
    { id: 'off-cash-112', date: '2025-08-19', game: 'Loto Cash', slot: '13h00', drawNumber: 112, numbers: [82, 6, 47, 62, 80], bonus: null, isDemo: false },
    { id: 'off-cash-111', date: '2025-08-12', game: 'Loto Cash', slot: '13h00', drawNumber: 111, numbers: [55, 64, 3, 71, 8], bonus: null, isDemo: false },
    { id: 'off-cash-110', date: '2025-08-05', game: 'Loto Cash', slot: '13h00', drawNumber: 110, numbers: [7, 40, 80, 46, 74], bonus: null, isDemo: false },
    { id: 'off-cash-109', date: '2025-07-29', game: 'Loto Cash', slot: '13h00', drawNumber: 109, numbers: [80, 27, 5, 6, 20], bonus: null, isDemo: false },
    { id: 'off-cash-108', date: '2025-07-22', game: 'Loto Cash', slot: '13h00', drawNumber: 108, numbers: [78, 48, 69, 11, 53], bonus: null, isDemo: false },
    { id: 'off-cash-107', date: '2025-07-15', game: 'Loto Cash', slot: '13h00', drawNumber: 107, numbers: [28, 56, 70, 8, 18], bonus: null, isDemo: false },
    { id: 'off-cash-106', date: '2025-07-08', game: 'Loto Cash', slot: '13h00', drawNumber: 106, numbers: [33, 59, 6, 1, 25], bonus: null, isDemo: false },
    { id: 'off-cash-105', date: '2025-07-01', game: 'Loto Cash', slot: '13h00', drawNumber: 105, numbers: [7, 48, 88, 4, 36], bonus: null, isDemo: false },
    { id: 'off-cash-104', date: '2025-06-24', game: 'Loto Cash', slot: '13h00', drawNumber: 104, numbers: [8, 78, 32, 47, 54], bonus: null, isDemo: false },
    { id: 'off-cash-103', date: '2025-06-17', game: 'Loto Cash', slot: '13h00', drawNumber: 103, numbers: [65, 3, 5, 45, 11], bonus: null, isDemo: false },
    { id: 'off-cash-102', date: '2025-06-10', game: 'Loto Cash', slot: '13h00', drawNumber: 102, numbers: [76, 48, 46, 55, 84], bonus: null, isDemo: false },
    { id: 'off-cash-101', date: '2025-06-03', game: 'Loto Cash', slot: '13h00', drawNumber: 101, numbers: [78, 52, 5, 41, 33], bonus: null, isDemo: false },
    { id: 'off-cash-100', date: '2025-05-27', game: 'Loto Cash', slot: '13h00', drawNumber: 100, numbers: [76, 74, 72, 80, 6], bonus: null, isDemo: false },
    { id: 'off-cash-99', date: '2025-05-20', game: 'Loto Cash', slot: '13h00', drawNumber: 99, numbers: [4, 89, 82, 6, 5], bonus: null, isDemo: false },
    { id: 'off-cash-98', date: '2025-05-13', game: 'Loto Cash', slot: '13h00', drawNumber: 98, numbers: [88, 81, 33, 78, 50], bonus: null, isDemo: false },
    { id: 'off-cash-97', date: '2025-05-06', game: 'Loto Cash', slot: '13h00', drawNumber: 97, numbers: [56, 61, 15, 38, 64], bonus: null, isDemo: false },
    { id: 'off-cash-96', date: '2025-04-29', game: 'Loto Cash', slot: '13h00', drawNumber: 96, numbers: [70, 59, 12, 74, 45], bonus: null, isDemo: false },
    { id: 'off-cash-95', date: '2025-04-22', game: 'Loto Cash', slot: '13h00', drawNumber: 95, numbers: [58, 22, 21, 19, 87], bonus: null, isDemo: false },
    { id: 'off-cash-94', date: '2025-04-15', game: 'Loto Cash', slot: '13h00', drawNumber: 94, numbers: [64, 23, 89, 59, 20], bonus: null, isDemo: false },
    { id: 'off-cash-93', date: '2025-04-08', game: 'Loto Cash', slot: '13h00', drawNumber: 93, numbers: [59, 57, 2, 81, 70], bonus: null, isDemo: false },
    { id: 'off-cash-92', date: '2025-04-01', game: 'Loto Cash', slot: '13h00', drawNumber: 92, numbers: [87, 32, 14, 41, 86], bonus: null, isDemo: false },
    { id: 'off-cash-91', date: '2025-03-25', game: 'Loto Cash', slot: '13h00', drawNumber: 91, numbers: [85, 12, 36, 24, 45], bonus: null, isDemo: false },
    { id: 'off-cash-90', date: '2025-03-18', game: 'Loto Cash', slot: '13h00', drawNumber: 90, numbers: [50, 60, 26, 66, 18], bonus: null, isDemo: false },
    { id: 'off-cash-89', date: '2025-03-11', game: 'Loto Cash', slot: '13h00', drawNumber: 89, numbers: [63, 85, 48, 27, 34], bonus: null, isDemo: false },
    { id: 'off-cash-88', date: '2025-03-04', game: 'Loto Cash', slot: '13h00', drawNumber: 88, numbers: [8, 11, 1, 20, 75], bonus: null, isDemo: false },
    { id: 'off-cash-87', date: '2025-02-25', game: 'Loto Cash', slot: '13h00', drawNumber: 87, numbers: [8, 35, 1, 55, 90], bonus: null, isDemo: false },
    { id: 'off-cash-86', date: '2025-02-18', game: 'Loto Cash', slot: '13h00', drawNumber: 86, numbers: [19, 83, 67, 55, 9], bonus: null, isDemo: false },
    { id: 'off-cash-85', date: '2025-02-11', game: 'Loto Cash', slot: '13h00', drawNumber: 85, numbers: [61, 41, 8, 47, 71], bonus: null, isDemo: false },
    { id: 'off-cash-84', date: '2025-02-04', game: 'Loto Cash', slot: '13h00', drawNumber: 84, numbers: [50, 62, 17, 71, 77], bonus: null, isDemo: false },
    { id: 'off-cash-83', date: '2025-01-28', game: 'Loto Cash', slot: '13h00', drawNumber: 83, numbers: [16, 43, 65, 27, 79], bonus: null, isDemo: false },
    { id: 'off-cash-82', date: '2025-01-21', game: 'Loto Cash', slot: '13h00', drawNumber: 82, numbers: [70, 85, 25, 46, 78], bonus: null, isDemo: false },
    { id: 'off-cash-81', date: '2025-01-14', game: 'Loto Cash', slot: '13h00', drawNumber: 81, numbers: [53, 29, 64, 47, 77], bonus: null, isDemo: false },
    { id: 'off-cash-80', date: '2025-01-07', game: 'Loto Cash', slot: '13h00', drawNumber: 80, numbers: [40, 22, 24, 68, 47], bonus: null, isDemo: false },
    { id: 'off-cash-79', date: '2024-12-31', game: 'Loto Cash', slot: '13h00', drawNumber: 79, numbers: [66, 67, 11, 53, 77], bonus: null, isDemo: false },
    { id: 'off-cash-78', date: '2024-12-24', game: 'Loto Cash', slot: '13h00', drawNumber: 78, numbers: [80, 5, 8, 23, 4], bonus: null, isDemo: false },
    { id: 'off-cash-77', date: '2024-12-17', game: 'Loto Cash', slot: '13h00', drawNumber: 77, numbers: [1, 20, 32, 56, 18], bonus: null, isDemo: false },
    { id: 'off-cash-76', date: '2024-12-10', game: 'Loto Cash', slot: '13h00', drawNumber: 76, numbers: [86, 2, 8, 43, 1], bonus: null, isDemo: false },
    { id: 'off-cash-75', date: '2024-12-03', game: 'Loto Cash', slot: '13h00', drawNumber: 75, numbers: [66, 58, 75, 64, 89], bonus: null, isDemo: false },
    { id: 'off-cash-74', date: '2024-11-26', game: 'Loto Cash', slot: '13h00', drawNumber: 74, numbers: [25, 14, 13, 53, 73], bonus: null, isDemo: false },
    { id: 'off-cash-73', date: '2024-11-19', game: 'Loto Cash', slot: '13h00', drawNumber: 73, numbers: [32, 17, 55, 64, 20], bonus: null, isDemo: false },
    { id: 'off-cash-72', date: '2024-11-12', game: 'Loto Cash', slot: '13h00', drawNumber: 72, numbers: [70, 58, 2, 17, 55], bonus: null, isDemo: false },
    { id: 'off-cash-71', date: '2024-11-05', game: 'Loto Cash', slot: '13h00', drawNumber: 71, numbers: [71, 89, 18, 3, 48], bonus: null, isDemo: false },
    { id: 'off-cash-70', date: '2024-10-29', game: 'Loto Cash', slot: '13h00', drawNumber: 70, numbers: [53, 30, 71, 82, 47], bonus: null, isDemo: false },
    { id: 'off-cash-69', date: '2024-10-22', game: 'Loto Cash', slot: '13h00', drawNumber: 69, numbers: [18, 20, 25, 78, 33], bonus: null, isDemo: false },
    { id: 'off-cash-68', date: '2024-10-15', game: 'Loto Cash', slot: '13h00', drawNumber: 68, numbers: [73, 2, 64, 29, 26], bonus: null, isDemo: false },
    { id: 'off-cash-67', date: '2024-10-08', game: 'Loto Cash', slot: '13h00', drawNumber: 67, numbers: [88, 77, 69, 73, 80], bonus: null, isDemo: false },
    { id: 'off-cash-66', date: '2024-10-01', game: 'Loto Cash', slot: '13h00', drawNumber: 66, numbers: [77, 2, 80, 22, 44], bonus: null, isDemo: false },
    { id: 'off-cash-65', date: '2024-09-24', game: 'Loto Cash', slot: '13h00', drawNumber: 65, numbers: [79, 3, 29, 24, 28], bonus: null, isDemo: false },
    { id: 'off-cash-64', date: '2024-09-17', game: 'Loto Cash', slot: '13h00', drawNumber: 64, numbers: [69, 23, 47, 78, 7], bonus: null, isDemo: false },
    { id: 'off-cash-63', date: '2024-09-10', game: 'Loto Cash', slot: '13h00', drawNumber: 63, numbers: [77, 38, 73, 66, 88], bonus: null, isDemo: false },
    { id: 'off-cash-62', date: '2024-09-03', game: 'Loto Cash', slot: '13h00', drawNumber: 62, numbers: [34, 77, 31, 84, 68], bonus: null, isDemo: false },
    { id: 'off-cash-61', date: '2024-08-27', game: 'Loto Cash', slot: '13h00', drawNumber: 61, numbers: [31, 23, 16, 35, 72], bonus: null, isDemo: false },
    { id: 'off-cash-60', date: '2024-08-20', game: 'Loto Cash', slot: '13h00', drawNumber: 60, numbers: [8, 62, 75, 32, 40], bonus: null, isDemo: false },
    { id: 'off-cash-59', date: '2024-08-13', game: 'Loto Cash', slot: '13h00', drawNumber: 59, numbers: [13, 24, 30, 16, 6], bonus: null, isDemo: false },
    { id: 'off-cash-58', date: '2024-08-06', game: 'Loto Cash', slot: '13h00', drawNumber: 58, numbers: [34, 10, 90, 69, 3], bonus: null, isDemo: false },
    { id: 'off-cash-57', date: '2024-07-30', game: 'Loto Cash', slot: '13h00', drawNumber: 57, numbers: [39, 46, 1, 31, 73], bonus: null, isDemo: false },
    { id: 'off-cash-56', date: '2024-07-23', game: 'Loto Cash', slot: '13h00', drawNumber: 56, numbers: [12, 77, 60, 24, 6], bonus: null, isDemo: false },
    { id: 'off-cash-55', date: '2024-07-16', game: 'Loto Cash', slot: '13h00', drawNumber: 55, numbers: [9, 14, 83, 18, 84], bonus: null, isDemo: false },
    { id: 'off-cash-54', date: '2024-07-09', game: 'Loto Cash', slot: '13h00', drawNumber: 54, numbers: [64, 3, 24, 15, 27], bonus: null, isDemo: false },
    { id: 'off-cash-53', date: '2024-07-02', game: 'Loto Cash', slot: '13h00', drawNumber: 53, numbers: [5, 86, 38, 49, 6], bonus: null, isDemo: false },
    { id: 'off-cash-52', date: '2024-06-25', game: 'Loto Cash', slot: '13h00', drawNumber: 52, numbers: [37, 19, 47, 9, 7], bonus: null, isDemo: false },
    { id: 'off-cash-51', date: '2024-06-18', game: 'Loto Cash', slot: '13h00', drawNumber: 51, numbers: [56, 77, 67, 88, 29], bonus: null, isDemo: false },
    { id: 'off-cash-50', date: '2024-06-11', game: 'Loto Cash', slot: '13h00', drawNumber: 50, numbers: [16, 12, 52, 27, 84], bonus: null, isDemo: false },
    { id: 'off-cash-49', date: '2024-06-04', game: 'Loto Cash', slot: '13h00', drawNumber: 49, numbers: [79, 5, 11, 76, 87], bonus: null, isDemo: false },
    { id: 'off-cash-48', date: '2024-05-28', game: 'Loto Cash', slot: '13h00', drawNumber: 48, numbers: [70, 11, 72, 20, 18], bonus: null, isDemo: false },
    { id: 'off-cash-47', date: '2024-05-21', game: 'Loto Cash', slot: '13h00', drawNumber: 47, numbers: [50, 27, 28, 21, 8], bonus: null, isDemo: false },
    { id: 'off-cash-46', date: '2024-05-14', game: 'Loto Cash', slot: '13h00', drawNumber: 46, numbers: [20, 82, 5, 69, 28], bonus: null, isDemo: false },
    { id: 'off-cash-45', date: '2024-05-07', game: 'Loto Cash', slot: '13h00', drawNumber: 45, numbers: [76, 46, 61, 19, 59], bonus: null, isDemo: false },
    { id: 'off-cash-44', date: '2024-04-30', game: 'Loto Cash', slot: '13h00', drawNumber: 44, numbers: [82, 85, 79, 1, 52], bonus: null, isDemo: false },
    { id: 'off-cash-43', date: '2024-04-23', game: 'Loto Cash', slot: '13h00', drawNumber: 43, numbers: [23, 15, 35, 14, 3], bonus: null, isDemo: false },
    { id: 'off-cash-42', date: '2024-04-16', game: 'Loto Cash', slot: '13h00', drawNumber: 42, numbers: [78, 11, 26, 12, 66], bonus: null, isDemo: false },
    { id: 'off-cash-41', date: '2024-04-09', game: 'Loto Cash', slot: '13h00', drawNumber: 41, numbers: [10, 2, 12, 83, 82], bonus: null, isDemo: false },
    { id: 'off-cash-40', date: '2024-04-02', game: 'Loto Cash', slot: '13h00', drawNumber: 40, numbers: [83, 77, 40, 47, 51], bonus: null, isDemo: false },
    { id: 'off-cash-39', date: '2024-03-26', game: 'Loto Cash', slot: '13h00', drawNumber: 39, numbers: [40, 37, 5, 47, 44], bonus: null, isDemo: false },
    { id: 'off-cash-38', date: '2024-03-19', game: 'Loto Cash', slot: '13h00', drawNumber: 38, numbers: [77, 36, 29, 75, 20], bonus: null, isDemo: false },
    { id: 'off-cash-37', date: '2024-03-12', game: 'Loto Cash', slot: '13h00', drawNumber: 37, numbers: [57, 33, 45, 16, 17], bonus: null, isDemo: false },
    { id: 'off-cash-36', date: '2024-03-05', game: 'Loto Cash', slot: '13h00', drawNumber: 36, numbers: [48, 38, 69, 37, 13], bonus: null, isDemo: false },
    { id: 'off-cash-35', date: '2024-02-27', game: 'Loto Cash', slot: '13h00', drawNumber: 35, numbers: [27, 41, 50, 65, 77], bonus: null, isDemo: false },
    { id: 'off-cash-34', date: '2024-02-20', game: 'Loto Cash', slot: '13h00', drawNumber: 34, numbers: [89, 10, 88, 41, 22], bonus: null, isDemo: false },
    { id: 'off-cash-33', date: '2024-02-13', game: 'Loto Cash', slot: '13h00', drawNumber: 33, numbers: [83, 21, 13, 61, 12], bonus: null, isDemo: false },
    { id: 'off-cash-32', date: '2024-02-06', game: 'Loto Cash', slot: '13h00', drawNumber: 32, numbers: [8, 69, 24, 59, 4], bonus: null, isDemo: false },
    { id: 'off-cash-31', date: '2024-01-30', game: 'Loto Cash', slot: '13h00', drawNumber: 31, numbers: [49, 84, 55, 17, 23], bonus: null, isDemo: false },
    { id: 'off-cash-30', date: '2024-01-23', game: 'Loto Cash', slot: '13h00', drawNumber: 30, numbers: [53, 69, 19, 57, 15], bonus: null, isDemo: false },
    { id: 'off-cash-29', date: '2024-01-16', game: 'Loto Cash', slot: '13h00', drawNumber: 29, numbers: [12, 54, 22, 53, 42], bonus: null, isDemo: false },
    { id: 'off-cash-28', date: '2024-01-09', game: 'Loto Cash', slot: '13h00', drawNumber: 28, numbers: [18, 40, 79, 28, 87], bonus: null, isDemo: false },
    { id: 'off-cash-27', date: '2024-01-02', game: 'Loto Cash', slot: '13h00', drawNumber: 27, numbers: [69, 45, 56, 53, 22], bonus: null, isDemo: false },
    { id: 'off-cash-26', date: '2023-12-26', game: 'Loto Cash', slot: '13h00', drawNumber: 26, numbers: [29, 77, 6, 39, 76], bonus: null, isDemo: false },
    { id: 'off-cash-25', date: '2023-12-19', game: 'Loto Cash', slot: '13h00', drawNumber: 25, numbers: [9, 35, 63, 42, 54], bonus: null, isDemo: false },
    { id: 'off-cash-24', date: '2023-12-12', game: 'Loto Cash', slot: '13h00', drawNumber: 24, numbers: [48, 83, 43, 23, 86], bonus: null, isDemo: false },
    { id: 'off-cash-23', date: '2023-12-05', game: 'Loto Cash', slot: '13h00', drawNumber: 23, numbers: [1, 71, 20, 53, 89], bonus: null, isDemo: false },
    { id: 'off-cash-22', date: '2023-11-28', game: 'Loto Cash', slot: '13h00', drawNumber: 22, numbers: [32, 68, 83, 80, 47], bonus: null, isDemo: false },
    { id: 'off-cash-21', date: '2023-11-21', game: 'Loto Cash', slot: '13h00', drawNumber: 21, numbers: [22, 33, 3, 50, 49], bonus: null, isDemo: false },
    { id: 'off-cash-20', date: '2023-11-14', game: 'Loto Cash', slot: '13h00', drawNumber: 20, numbers: [11, 64, 88, 67, 31], bonus: null, isDemo: false },
    { id: 'off-cash-19', date: '2023-11-07', game: 'Loto Cash', slot: '13h00', drawNumber: 19, numbers: [17, 75, 73, 67, 8], bonus: null, isDemo: false },
    { id: 'off-cash-18', date: '2023-10-31', game: 'Loto Cash', slot: '13h00', drawNumber: 18, numbers: [31, 21, 37, 33, 49], bonus: null, isDemo: false },
    { id: 'off-cash-17', date: '2023-10-24', game: 'Loto Cash', slot: '13h00', drawNumber: 17, numbers: [31, 13, 63, 20, 33], bonus: null, isDemo: false },
    { id: 'off-cash-16', date: '2023-10-17', game: 'Loto Cash', slot: '13h00', drawNumber: 16, numbers: [11, 62, 2, 81, 20], bonus: null, isDemo: false },
    { id: 'off-cash-15', date: '2023-10-10', game: 'Loto Cash', slot: '13h00', drawNumber: 15, numbers: [46, 71, 56, 74, 2], bonus: null, isDemo: false },
    { id: 'off-cash-14', date: '2023-10-03', game: 'Loto Cash', slot: '13h00', drawNumber: 14, numbers: [17, 35, 12, 13, 4], bonus: null, isDemo: false },
    { id: 'off-cash-13', date: '2023-09-26', game: 'Loto Cash', slot: '13h00', drawNumber: 13, numbers: [56, 30, 44, 88, 59], bonus: null, isDemo: false },
    { id: 'off-cash-12', date: '2023-09-19', game: 'Loto Cash', slot: '13h00', drawNumber: 12, numbers: [76, 31, 69, 26, 13], bonus: null, isDemo: false },
    { id: 'off-cash-11', date: '2023-09-12', game: 'Loto Cash', slot: '13h00', drawNumber: 11, numbers: [75, 63, 6, 89, 76], bonus: null, isDemo: false },
    { id: 'off-cash-10', date: '2023-09-05', game: 'Loto Cash', slot: '13h00', drawNumber: 10, numbers: [58, 76, 31, 89, 10], bonus: null, isDemo: false },
    { id: 'off-cash-9', date: '2023-08-29', game: 'Loto Cash', slot: '13h00', drawNumber: 9, numbers: [51, 62, 40, 87, 37], bonus: null, isDemo: false },
    { id: 'off-cash-8', date: '2023-08-22', game: 'Loto Cash', slot: '13h00', drawNumber: 8, numbers: [66, 47, 45, 24, 75], bonus: null, isDemo: false },
    { id: 'off-cash-7', date: '2023-08-15', game: 'Loto Cash', slot: '13h00', drawNumber: 7, numbers: [66, 89, 60, 8, 57], bonus: null, isDemo: false },
    { id: 'off-cash-6', date: '2023-08-08', game: 'Loto Cash', slot: '13h00', drawNumber: 6, numbers: [66, 69, 51, 47, 45], bonus: null, isDemo: false },
    { id: 'off-cash-5', date: '2023-08-01', game: 'Loto Cash', slot: '13h00', drawNumber: 5, numbers: [58, 77, 44, 34, 83], bonus: null, isDemo: false },
    { id: 'off-cash-4', date: '2023-07-25', game: 'Loto Cash', slot: '13h00', drawNumber: 4, numbers: [15, 82, 32, 61, 53], bonus: null, isDemo: false },
    { id: 'off-cash-3', date: '2023-07-18', game: 'Loto Cash', slot: '13h00', drawNumber: 3, numbers: [54, 40, 18, 77, 17], bonus: null, isDemo: false },
    { id: 'off-cash-2', date: '2023-07-11', game: 'Loto Cash', slot: '13h00', drawNumber: 2, numbers: [79, 42, 37, 49, 84], bonus: null, isDemo: false },
    { id: 'off-cash-1', date: '2023-07-04', game: 'Loto Cash', slot: '13h00', drawNumber: 1, numbers: [47, 4, 69, 12, 50], bonus: null, isDemo: false }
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
