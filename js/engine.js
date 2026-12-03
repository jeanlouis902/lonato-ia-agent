(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.LonatoEngine = factory(root.LonatoData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (LonatoData) {
  'use strict';

  const MAX_BALL = 90;
  const MIN_BALL = 1;

  /**
   * Entier aléatoire uniforme cryptographique dans [0, maxExclusive - 1].
   */
  function secureRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
      const arr = new Uint32Array(1);
      while (true) {
        crypto.getRandomValues(arr);
        if (arr[0] < limit) {
          return arr[0] % maxExclusive;
        }
      }
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  function secureRandomFloat() {
    return secureRandomInt(1000000) / 1000000;
  }

  /**
   * Coefficient binomial C(n, k).
   */
  function combinationsCount(n, k) {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    const m = Math.min(k, n - k);
    let result = 1;
    for (let i = 1; i <= m; i++) {
      result = (result * (n - m + i)) / i;
    }
    return Math.round(result);
  }

  /**
   * Calcule le nombre de grilles simples et le coût total en FCFA selon le mode LONATO.
   */
  function computeBetCost(modeId, selectedCount, unitStake = 100) {
    const stake = Math.max(100, Number(unitStake) || 100);
    let lines = 1;
    if (modeId === 'perm2') {
      lines = combinationsCount(selectedCount, 2);
    } else if (modeId === 'perm3') {
      lines = combinationsCount(selectedCount, 3);
    } else if (modeId === 'banker') {
      lines = Math.max(0, selectedCount - 1);
    }
    return {
      lines,
      unitStake: stake,
      totalCost: lines * stake
    };
  }

  /**
   * Valide et nettoie un tableau de numéros entre 1 et 90.
   */
  function sanitizeNumbers(arr) {
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const clean = [];
    for (const raw of arr) {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= MIN_BALL && n <= MAX_BALL && !seen.has(n)) {
        seen.add(n);
        clean.push(n);
      }
    }
    return clean;
  }

  /**
   * Trie les tirages du plus récent au plus ancien sans muter l'entrée.
   */
  function sortDrawsDesc(draws) {
    return [...(draws || [])].sort((a, b) => {
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (db !== da) return db.localeCompare(da);
      const na = Number(a.drawNumber) || 0;
      const nb = Number(b.drawNumber) || 0;
      if (nb !== na) return nb - na;
      return String(b.slot || '').localeCompare(String(a.slot || ''));
    });
  }

  /**
   * Retourne l'indice du jour de la semaine (0=Dimanche .. 6=Samedi) pour une date YYYY-MM-DD.
   */
  function getDayOfWeekIndex(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return -1;
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return -1;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(dt.getTime()) ? -1 : dt.getDay();
  }

  /**
   * Calcule les statistiques complètes pour les boules 1..90 à partir d'un historique de tirages.
   */
  function computeStatistics(draws, gameFilter = 'all', dayFilter = 'all') {
    const targetDay = dayFilter !== undefined && dayFilter !== null && dayFilter !== 'all' && dayFilter !== ''
      ? Number(dayFilter)
      : null;

    const filtered = sortDrawsDesc(draws).filter((d) => {
      if (!d || !Array.isArray(d.numbers) || d.numbers.length === 0) return false;
      if (gameFilter && gameFilter !== 'all' && d.game !== gameFilter) {
        return false;
      }
      if (targetDay !== null && !Number.isNaN(targetDay)) {
        return getDayOfWeekIndex(d.date) === targetDay;
      }
      return true;
    });

    const totalDraws = filtered.length;
    const freq = new Array(MAX_BALL + 1).fill(0);
    const weightedFreq = new Array(MAX_BALL + 1).fill(0);
    const lastSeenIdx = new Array(MAX_BALL + 1).fill(-1);
    const pairCounts = new Map();
    const decadeCounts = new Array(9).fill(0); // 1-10 .. 81-90
    let evenTotal = 0;
    let oddTotal = 0;
    let sumTotal = 0;
    let ballsCount = 0;

    filtered.forEach((draw, idx) => {
      const seriesList = [sanitizeNumbers(draw.numbers)];
      if (Array.isArray(draw.secondNumbers) && draw.secondNumbers.length > 0) {
        seriesList.push(sanitizeNumbers(draw.secondNumbers));
      }
      const recencyWeight = Math.exp(-idx / 12); // donne plus de poids aux tirages récents
      const seenInDraw = new Set();

      for (const nums of seriesList) {
        let drawSum = 0;
        for (let i = 0; i < nums.length; i++) {
          const n = nums[i];
          if (!seenInDraw.has(n)) {
            seenInDraw.add(n);
            freq[n] += 1;
            weightedFreq[n] += recencyWeight;
            if (lastSeenIdx[n] === -1) {
              lastSeenIdx[n] = idx;
            }
          }
          if (n % 2 === 0) evenTotal += 1;
          else oddTotal += 1;

          const decadeIdx = Math.min(8, Math.floor((n - 1) / 10));
          decadeCounts[decadeIdx] += 1;
          drawSum += n;
          ballsCount += 1;

          for (let j = i + 1; j < nums.length; j++) {
            const a = Math.min(n, nums[j]);
            const b = Math.max(n, nums[j]);
            const key = `${a}-${b}`;
            pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
          }
        }
        if (nums.length > 0) {
          sumTotal += drawSum;
        }
      }
    });

    const ballStats = [];
    const maxFreq = Math.max(1, ...freq.slice(1));
    const maxWeighted = Math.max(0.001, ...weightedFreq.slice(1));

    for (let n = MIN_BALL; n <= MAX_BALL; n++) {
      const gap = lastSeenIdx[n] === -1 ? totalDraws : lastSeenIdx[n];
      const count = freq[n];
      const rate = totalDraws > 0 ? (count / totalDraws) * 100 : 0;
      ballStats.push({
        number: n,
        count,
        weightedScore: weightedFreq[n] / maxWeighted,
        freqRatio: count / maxFreq,
        gap,
        rate: Number(rate.toFixed(1)),
        lastSeenDate: lastSeenIdx[n] >= 0 ? filtered[lastSeenIdx[n]].date : null,
        decade: Math.min(8, Math.floor((n - 1) / 10))
      });
    }

    const hotTop = [...ballStats].sort((a, b) => b.weightedScore - a.weightedScore || b.count - a.count || a.gap - b.gap);
    const coldTop = [...ballStats].sort((a, b) => b.gap - a.gap || a.count - b.count);

    const topPairs = [];
    pairCounts.forEach((count, key) => {
      const [a, b] = key.split('-').map(Number);
      topPairs.push({ a, b, count });
    });
    topPairs.sort((x, y) => y.count - x.count || x.a - y.a);

    return {
      totalDraws,
      ballStats,
      hotTop,
      coldTop,
      topPairs,
      pairCounts,
      decadeCounts,
      evenTotal,
      oddTotal,
      evenRatio: ballsCount > 0 ? evenTotal / ballsCount : 0.5,
      avgDrawSum: totalDraws > 0 ? Math.round(sumTotal / totalDraws) : 227
    };
  }

  /**
   * Calcule le score d'affinité d'un candidat avec des numéros déjà sélectionnés.
   */
  function affinityWithSelected(candidate, selected, pairCounts) {
    if (!selected || selected.length === 0) return 0;
    let total = 0;
    for (const s of selected) {
      const a = Math.min(candidate, s);
      const b = Math.max(candidate, s);
      total += pairCounts.get(`${a}-${b}`) || 0;
    }
    return total;
  }

  /**
   * Calcule un score stratégique pour un numéro donné (1..90) selon la stratégie.
   */
  function scoreBall(stat, strategy, stats, selected) {
    const maxGap = Math.max(1, stats.totalDraws);
    const normGap = stat.gap / maxGap;
    const normHot = stat.weightedScore;
    const aff = affinityWithSelected(stat.number, selected, stats.pairCounts);
    const maxPair = stats.topPairs.length > 0 ? Math.max(1, stats.topPairs[0].count) : 1;
    const normAff = Math.min(1, aff / (maxPair * Math.max(1, selected.length * 0.6)));

    // Petit bruit contrôlé pour éviter de proposer exactement la même grille à chaque clic
    const jitter = secureRandomFloat() * 0.14;

    switch (strategy) {
      case 'hot':
        return normHot * 0.78 + normAff * 0.12 + jitter;
      case 'cold':
        return normGap * 0.80 + (1 - normHot) * 0.10 + jitter;
      case 'affinity':
        if (selected.length === 0) {
          return normHot * 0.55 + normGap * 0.25 + jitter;
        }
        return normAff * 0.70 + normHot * 0.20 + jitter;
      case 'random':
        return secureRandomFloat();
      case 'balanced':
      default:
        // Mix équilibré : chaud récent + retard modéré + affinité
        return normHot * 0.42 + normGap * 0.30 + normAff * 0.18 + jitter;
    }
  }

  /**
   * Vérifie si l'ajout d'un candidat respecte les filtres doux (parité, dizaines, consécutifs).
   */
  function passesSoftFilters(candidate, selected, targetCount, options) {
    if (options.avoidConsecutive) {
      for (const s of selected) {
        if (Math.abs(candidate - s) === 1) return false;
      }
    }

    if (options.spreadDecades && targetCount >= 3) {
      const candidateDecade = Math.floor((candidate - 1) / 10);
      const sameDecadeCount = selected.filter((s) => Math.floor((s - 1) / 10) === candidateDecade).length;
      const maxPerDecade = targetCount <= 5 ? 1 : 2;
      if (sameDecadeCount >= maxPerDecade) return false;
    }

    if (options.balanceParity && targetCount >= 2) {
      const evenCount = selected.filter((s) => s % 2 === 0).length;
      const oddCount = selected.length - evenCount;
      const maxEven = Math.ceil(targetCount / 2) + (targetCount % 2 === 0 ? 0 : 0);
      const maxOdd = Math.ceil(targetCount / 2);
      if (candidate % 2 === 0 && evenCount >= maxEven) return false;
      if (candidate % 2 !== 0 && oddCount >= maxOdd) return false;
    }

    return true;
  }

  /**
   * Génère une combinaison IA intelligente pour la LONATO 5/90.
   */
  function generateSelection(draws, config = {}) {
    const modeId = config.modeId && LonatoData.BET_MODES[config.modeId] ? config.modeId : 'nap2';
    const mode = LonatoData.BET_MODES[modeId];
    const strategy = config.strategy && LonatoData.STRATEGIES[config.strategy] ? config.strategy : 'balanced';
    const gameFilter = config.gameFilter || 'all';
    const dayFilter = config.dayFilter !== undefined && config.dayFilter !== null ? config.dayFilter : 'all';

    let targetCount = Number(config.count) || mode.defaultCount;
    targetCount = Math.max(mode.minNumbers, Math.min(mode.maxNumbers, targetCount));

    const excludedSet = new Set(sanitizeNumbers(config.excludeNumbers || []));
    const requiredList = sanitizeNumbers(config.includeNumbers || []).filter((n) => !excludedSet.has(n));

    const options = {
      balanceParity: config.balanceParity !== false,
      spreadDecades: config.spreadDecades !== false,
      avoidConsecutive: Boolean(config.avoidConsecutive),
      unitStake: Number(config.unitStake) || 100
    };

    const stats = computeStatistics(draws, gameFilter, dayFilter);
    const statMap = new Map(stats.ballStats.map((s) => [s.number, s]));

    // Initialisation avec les numéros obligatoires (ex: Banker choisi par le joueur)
    const selected = [];
    for (const req of requiredList) {
      if (selected.length < targetCount) {
        selected.push(req);
      }
    }

    // Si hasard pur, on tire uniformément parmi les numéros disponibles
    if (strategy === 'random') {
      const pool = [];
      for (let n = MIN_BALL; n <= MAX_BALL; n++) {
        if (!excludedSet.has(n) && !selected.includes(n)) {
          pool.push(n);
        }
      }
      while (selected.length < targetCount && pool.length > 0) {
        const idx = secureRandomInt(pool.length);
        selected.push(pool.splice(idx, 1)[0]);
      }
    } else {
      // Sélection itérative guidée par score + filtres doux + relaxation si nécessaire
      while (selected.length < targetCount) {
        const candidates = [];
        for (let n = MIN_BALL; n <= MAX_BALL; n++) {
          if (excludedSet.has(n) || selected.includes(n)) continue;
          const st = statMap.get(n);
          candidates.push({
            number: n,
            score: scoreBall(st, strategy, stats, selected)
          });
        }
        if (candidates.length === 0) break;

        candidates.sort((a, b) => b.score - a.score);

        let chosen = candidates.find((c) => passesSoftFilters(c.number, selected, targetCount, options));
        if (!chosen) {
          // Relaxation : si les contraintes sont trop strictes, on prend le meilleur candidat disponible
          chosen = candidates[0];
        }
        selected.push(chosen.number);
      }
    }

    // Pour le mode Banker, le 1er numéro reste le pivot (obligatoire en tête), les autres sont triés.
    let finalNumbers;
    let bankerNumber = null;
    if (modeId === 'banker' && selected.length > 0) {
      bankerNumber = requiredList.length > 0 ? requiredList[0] : selected[0];
      const supports = selected.filter((n) => n !== bankerNumber).sort((a, b) => a - b);
      finalNumbers = [bankerNumber, ...supports];
    } else if (modeId === 'turbo2') {
      finalNumbers = [...selected];
    } else {
      finalNumbers = [...selected].sort((a, b) => a - b);
    }

    const betCost = computeBetCost(modeId, finalNumbers.length, options.unitStake);
    const reasoning = buildReasoning(finalNumbers, {
      mode,
      strategy,
      stats,
      statMap,
      bankerNumber,
      requiredList,
      dayFilter,
      gameName: config.gameName,
      options
    });

    return {
      id: `gen-${Date.now()}-${secureRandomInt(9999)}`,
      timestamp: new Date().toISOString(),
      modeId,
      modeLabel: mode.label,
      strategy,
      strategyLabel: LonatoData.STRATEGIES[strategy].label,
      game: config.gameName || 'Tous tirages LONATO',
      dayFilter,
      numbers: finalNumbers,
      bankerNumber,
      betCost,
      details: finalNumbers.map((n) => statMap.get(n)),
      reasoning
    };
  }

  /**
   * Construit une explication claire et pédagogique en français des choix de l'Agent IA.
   */
  function buildReasoning(numbers, ctx) {
    const { strategy, stats, statMap, bankerNumber, requiredList, dayFilter, gameName } = ctx;
    const evenCount = numbers.filter((n) => n % 2 === 0).length;
    const oddCount = numbers.length - evenCount;
    const decades = new Set(numbers.map((n) => `${Math.floor((n - 1) / 10) * 10 + 1}-${Math.floor((n - 1) / 10) * 10 + 10}`));
    const sum = numbers.reduce((acc, n) => acc + n, 0);

    const dayInfo = dayFilter !== undefined && dayFilter !== null && dayFilter !== 'all'
      ? (LonatoData.DAYS_OF_WEEK || []).find((d) => String(d.dayIndex) === String(dayFilter))
      : null;
    const scopeLabel = gameName && gameName !== 'Tous tirages LONATO'
      ? gameName
      : (dayInfo ? dayInfo.defaultGame : '');

    const reasons = [];
    if (strategy === 'random') {
      reasons.push('Tirage 100 % équiprobable via générateur cryptographique sans biais historique.');
    } else if (stats.totalDraws === 0) {
      reasons.push(dayInfo
        ? `Aucun tirage enregistré pour le ${dayInfo.name} : sélection générée de façon équilibrée.`
        : 'Aucun tirage dans l’historique local : sélection générée de façon équilibrée et aléatoire.');
    } else {
      reasons.push(dayInfo
        ? `Analyse filtrée sur ${stats.totalDraws} tirage(s) du **${dayInfo.name}** (${scopeLabel}).`
        : `Analyse basée sur ${stats.totalDraws} tirage(s) enregistré(s) dans votre base locale.`);
    }

    if (bankerNumber !== null) {
      const bStat = statMap.get(bankerNumber);
      reasons.push(`Pivot (Banker) : le ${bankerNumber} (${bStat ? `${bStat.count} sortie(s), écart ${bStat.gap}` : ''}) est associé aux ${numbers.length - 1} numéros de support.`);
    } else if (requiredList.length > 0) {
      reasons.push(`Numéro(s) imposé(s) conservé(s) : ${requiredList.join(', ')}.`);
    }

    const ballNotes = numbers.map((n) => {
      const st = statMap.get(n);
      if (!st || stats.totalDraws === 0) return `#${n}`;
      if (st.gap >= Math.max(6, Math.floor(stats.totalDraws * 0.4))) {
        return `**${n}** (en retard : ${st.gap} tirages d'absence)`;
      }
      if (st.count >= Math.max(2, Math.round(stats.totalDraws * 0.15))) {
        return `**${n}** (chaud : ${st.count} sorties)`;
      }
      return `**${n}** (${st.count} sorties, écart ${st.gap})`;
    });

    reasons.push(`Profil des boules : ${ballNotes.join(' · ')}.`);
    reasons.push(`Équilibre : ${evenCount} pair(s) / ${oddCount} impair(s) · ${decades.size} dizaine(s) couverte(s) · somme = ${sum}.`);

    return reasons;
  }

  /**
   * Vérifie un ticket joué contre les 5 boules officielles d'un tirage LONATO.
   */
  function verifyTicket(ticket, drawNumbers) {
    const official = sanitizeNumbers(drawNumbers);
    const officialSet = new Set(official);
    const picked = sanitizeNumbers(ticket.numbers);
    const matched = picked.filter((n) => officialSet.has(n));

    const modeId = ticket.modeId || 'nap2';
    let won = false;
    let statusText = '';

    if (modeId === 'nap1') {
      won = matched.length >= 1;
      statusText = won ? 'Gagnant (NAP 1 touché)' : 'Perdant (0/1)';
    } else if (modeId === 'nap2' || modeId === 'turbo2') {
      won = matched.length >= 2;
      statusText = won
        ? modeId === 'turbo2'
          ? '2 boules présentes (vérifier l’ordre Turbo sur le ticket officiel)'
          : 'Gagnant (Two Sure / NAP 2 complet)'
        : `${matched.length}/2 boule(s) trouvée(s)`;
    } else if (modeId === 'nap3') {
      won = matched.length >= 3;
      statusText = won ? 'Gagnant (NAP 3 complet)' : `${matched.length}/3 boule(s) trouvée(s)`;
    } else if (modeId === 'nap4') {
      won = matched.length >= 4;
      statusText = won ? 'Gagnant (NAP 4 complet)' : `${matched.length}/4 boule(s) trouvée(s)`;
    } else if (modeId === 'nap5') {
      won = matched.length >= 5;
      statusText = won ? 'JACKPOT NAP 5 !' : `${matched.length}/5 boule(s) trouvée(s)`;
    } else if (modeId === 'perm2') {
      const winningPairs = combinationsCount(matched.length, 2);
      won = winningPairs > 0;
      statusText = won ? `Gagnant : ${winningPairs} paire(s) NAP 2 validée(s)` : `${matched.length} boule(s) trouvée(s) (minimum 2 requises)`;
    } else if (modeId === 'perm3') {
      const winningTrios = combinationsCount(matched.length, 3);
      won = winningTrios > 0;
      statusText = won ? `Gagnant : ${winningTrios} trio(s) NAP 3 validé(s)` : `${matched.length} boule(s) trouvée(s) (minimum 3 requises)`;
    } else if (modeId === 'banker') {
      const banker = ticket.bankerNumber || picked[0];
      const bankerHit = officialSet.has(banker);
      const supportHits = matched.filter((n) => n !== banker).length;
      won = bankerHit && supportHits >= 1;
      statusText = won
        ? `Gagnant : Banker (${banker}) sorti + ${supportHits} support(s)`
        : !bankerHit
          ? `Perdant : le Banker (${banker}) n'est pas sorti`
          : `Perdant : Banker (${banker}) sorti, mais 0 support trouvé`;
    }

    return {
      matched,
      matchCount: matched.length,
      won,
      statusText
    };
  }

  /**
   * Parse une ligne ou un bloc de texte importé (ex: "2026-11-30;Loto Cash;18h00;5 12 34 56 78").
   */
  function parseImportedDraws(rawText) {
    if (!rawText || typeof rawText !== 'string') return [];
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.replace(/[*`]/g, '').trim())
      .filter(Boolean);
    const parsed = [];
    let currentGame = 'Loto LONATO';

    for (const line of lines) {
      // Ignore les entêtes CSV
      if (/^(date|jeu|game|tirage)/i.test(line) && !/\d{1,2}\D+\d{1,2}\D+\d{1,2}\D+\d{1,2}\D+\d{1,2}/.test(line)) {
        continue;
      }

      // Détecte une ligne titre mentionnant un jeu LONATO (ex: "RÉSULTATS COMPLETS LOTO CASH")
      let matchedHeaderGame = null;
      for (const g of LonatoData.LONATO_GAMES) {
        if (line.toLowerCase().includes(g.name.toLowerCase())) {
          matchedHeaderGame = g.name;
          break;
        }
      }
      if (matchedHeaderGame && !/\d{1,2}\D+\d{1,2}\D+\d{1,2}\D+\d{1,2}\D+\d{1,2}/.test(line)) {
        currentGame = matchedHeaderGame;
        continue;
      }

      // Ignore une ligne d'année seule (ex: "2026" ou "2️⃣0️⃣2️⃣6️⃣")
      const digitsOnly = line.replace(/[\uFE0F\u20E3\s⤵️⬇️]/g, '');
      if (/^\d{4}$/.test(digitsOnly)) {
        continue;
      }

      const dateMatch = line.match(/(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/);
      let date = new Date().toISOString().slice(0, 10);
      let rest = line;

      if (dateMatch) {
        const rawDate = dateMatch[1];
        if (rawDate.includes('/')) {
          const [dd, mm, yyyy] = rawDate.split('/');
          date = `${yyyy}-${mm}-${dd}`;
        } else {
          date = rawDate;
        }
        rest = rest.replace(rawDate, ' ');
      }

      // Extrait un éventuel numéro de tirage en début de ligne (ex: "001: 47-04-69-12-50" ou "065  79-03-29-24-28")
      let drawNumber = null;
      const prefixMatch = rest.match(/^\s*(\d{1,4})\s*(?::|\s{2,})\s*(.+)$/);
      if (prefixMatch) {
        drawNumber = Number(prefixMatch[1]);
        rest = prefixMatch[2];
      }

      const slotMatch = rest.match(/\b(0?9h00|13h00|18h00|9h|13h|18h)\b/i);
      const slot = slotMatch ? slotMatch[1].toLowerCase().replace(/^9h$/, '09h00').replace(/^(\d{2})h$/, '$1h00') : '13h00';
      if (slotMatch) {
        rest = rest.replace(slotMatch[0], ' ');
      }

      let game = currentGame;
      for (const g of LonatoData.LONATO_GAMES) {
        if (rest.toLowerCase().includes(g.name.toLowerCase())) {
          game = g.name;
          rest = rest.replace(new RegExp(g.name, 'i'), ' ');
          break;
        }
      }

      const nums = (rest.match(/\d+/g) || [])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= MIN_BALL && n <= MAX_BALL);

      const uniqueNums = sanitizeNumbers(nums);
      if (uniqueNums.length >= 5) {
        parsed.push({
          id: `imp-${Date.now()}-${secureRandomInt(99999)}`,
          date,
          game,
          slot,
          drawNumber,
          numbers: uniqueNums.slice(0, 5),
          bonus: uniqueNums.length >= 6 ? uniqueNums[5] : null,
          isDemo: false
        });
      }
    }

    return parsed;
  }

  /**
   * Interprète une requête en français naturel pour l'Agent IA conversationnel hors-ligne.
   */
  function handleAgentMessage(message, draws, contextConfig = {}) {
    const text = (message || '').trim();
    const lower = text.toLowerCase();

    let detectedDay = contextConfig.dayFilter !== undefined ? contextConfig.dayFilter : 'all';
    let detectedDayInfo = null;
    for (const d of LonatoData.DAYS_OF_WEEK || []) {
      if (new RegExp(`\\b${d.name.toLowerCase()}\\b`, 'i').test(lower)) {
        detectedDay = String(d.dayIndex);
        detectedDayInfo = d;
        break;
      }
    }

    const stats = computeStatistics(draws, contextConfig.gameFilter || 'all', detectedDay);

    // Extraction d'éventuels numéros mentionnés (avec / inclure)
    const explicitNums = sanitizeNumbers((lower.match(/\b([1-8]?\d|90)\b/g) || []).map(Number))
      .filter((n) => {
        // Éviter de confondre "perm 6" ou "nap 3" ou "100 fcfa" avec des boules si précédé par ces mots-clés
        const isModeArg = new RegExp(`(?:nap|perm|permutation|turbo|top|mise|fcfa|boules?)\\s*${n}\\b`, 'i').test(lower);
        return !isModeArg;
      });

    // Questions purement statistiques
    if (/(retard|froid|sorti depuis|absent)/i.test(lower) && !/(tire|génère|genere|donne|propose|fais|joue|two sure|nap|perm|banker)/i.test(lower)) {
      const topCold = stats.coldTop.slice(0, 8);
      return {
        type: 'analysis',
        reply: `Voici les **8 numéros les plus en retard** sur vos ${stats.totalDraws} tirage(s) :\n` +
          topCold.map((b) => `• **${b.number}** (absent depuis ${b.gap} tirages, ${b.count} sortie(s) au total)`).join('\n'),
        suggestedNumbers: topCold.slice(0, 5).map((b) => b.number)
      };
    }

    if (/(chaud|fréquent|frequent|sortent le plus|tendance)/i.test(lower) && !/(tire|génère|genere|donne|propose|fais|joue|two sure|nap|perm|banker)/i.test(lower)) {
      const topHot = stats.hotTop.slice(0, 8);
      return {
        type: 'analysis',
        reply: `Voici les **8 numéros les plus chauds** actuellement :\n` +
          topHot.map((b) => `• **${b.number}** (${b.count} sortie(s), taux ${b.rate}%, écart ${b.gap})`).join('\n'),
        suggestedNumbers: topHot.slice(0, 5).map((b) => b.number)
      };
    }

    if (/(paire|ensemble|affinit|couple)/i.test(lower) && !/(tire|génère|genere|donne|propose|fais|joue)/i.test(lower)) {
      const pairs = stats.topPairs.slice(0, 6);
      if (pairs.length === 0) {
        return {
          type: 'analysis',
          reply: 'Aucune paire récurrente détectée pour le moment. Ajoutez ou importez davantage de tirages dans l’onglet Historique.'
        };
      }
      return {
        type: 'analysis',
        reply: `Voici les **paires les plus fréquentes** (idéales pour un Two Sure / NAP 2) :\n` +
          pairs.map((p) => `• **${p.a} & ${p.b}** (sortis ensemble ${p.count} fois)`).join('\n')
      };
    }

    if (/(probabilit|chances|garanti|sûr|sur à 100|prédire|predire)/i.test(lower) && !/(two sure)/i.test(lower)) {
      return {
        type: 'info',
        reply: 'Les tirages officiels de la LONATO (5/90) sont aléatoires et indépendants : **aucune IA ne peut garantir des numéros gagnants**. Mon rôle est d’analyser votre historique local (fréquences, écarts, affinités) et d’optimiser la structure de vos tickets (NAP, Permutations, Banker) tout en gérant votre budget en FCFA.'
      };
    }

    // Détection d'une intention de tirage
    let modeId = 'nap2';
    let count = undefined;

    if (/banker|pivot/i.test(lower)) {
      modeId = 'banker';
      const m = lower.match(/(\d+)\s*(?:supports?|numéros?|boules?)/);
      count = m ? Number(m[1]) + (/support/i.test(m[0]) ? 1 : 0) : 5;
    } else if (/perm\s*3|permutation\s*3|perm3/i.test(lower)) {
      modeId = 'perm3';
      const m = lower.match(/(\d+)\s*(?:numéros?|boules?)/);
      count = m ? Number(m[1]) : 5;
    } else if (/perm|permutation/i.test(lower)) {
      modeId = 'perm2';
      const m = lower.match(/(?:perm(?:utation)?\s*(?:de)?\s*|avec\s*)(\d+)/);
      count = m ? Number(m[1]) : 5;
    } else if (/turbo/i.test(lower)) {
      modeId = 'turbo2';
    } else if (/nap\s*5|5\s*numéros?|gros lot/i.test(lower)) {
      modeId = 'nap5';
    } else if (/nap\s*4|4\s*numéros?/i.test(lower)) {
      modeId = 'nap4';
    } else if (/nap\s*3|triple|3\s*numéros?/i.test(lower)) {
      modeId = 'nap3';
    } else if (/nap\s*1|1\s*numéro/i.test(lower)) {
      modeId = 'nap1';
    } else if (/two\s*sure|nap\s*2|2\s*numéros?/i.test(lower)) {
      modeId = 'nap2';
    }

    let strategy = contextConfig.strategy || 'balanced';
    if (/chaud|tendance/i.test(lower)) strategy = 'hot';
    else if (/retard|froid|écart|ecart/i.test(lower)) strategy = 'cold';
    else if (/paire|affinit/i.test(lower)) strategy = 'affinity';
    else if (/hasard|aléatoire|aleatoire|random/i.test(lower)) strategy = 'random';
    else if (/équilibr|equilibr/i.test(lower)) strategy = 'balanced';

    const selection = generateSelection(draws, {
      modeId,
      count,
      strategy,
      includeNumbers: explicitNums,
      gameFilter: contextConfig.gameFilter || 'all',
      dayFilter: detectedDay,
      gameName: detectedDayInfo ? detectedDayInfo.defaultGame : (contextConfig.gameName || 'Tirage LONATO'),
      unitStake: contextConfig.unitStake || 100
    });

    const numsFormatted = selection.numbers.join(' - ');
    return {
      type: 'generation',
      selection,
      reply: `Voici votre sélection **${selection.modeLabel}** (stratégie *${selection.strategyLabel}*) :\n\n` +
        `🎱 **Numéros : ${numsFormatted}**\n` +
        `💰 **Coût estimé :** ${selection.betCost.totalCost.toLocaleString('fr-FR')} FCFA (${selection.betCost.lines} combinaison(s) × ${selection.betCost.unitStake} FCFA)\n\n` +
        selection.reasoning.map((r) => `• ${r}`).join('\n')
    };
  }

  /**
   * Fusionne deux états locaux/distants sans perte (offline-first).
   */
  function normalizeDayPicksMap(rawPicks) {
    const out = {};
    if (!rawPicks || typeof rawPicks !== 'object') return out;
    for (const [k, v] of Object.entries(rawPicks)) {
      if (Array.isArray(v)) {
        out[k] = { numbers: sanitizeNumbers(v), updatedAt: '1970-01-01T00:00:00.000Z' };
      } else if (v && typeof v === 'object' && Array.isArray(v.numbers)) {
        out[k] = {
          numbers: sanitizeNumbers(v.numbers),
          updatedAt: String(v.updatedAt || '1970-01-01T00:00:00.000Z')
        };
      }
    }
    return out;
  }

  function mergeSyncPayloads(localPayload = {}, remotePayload = {}) {
    const deletedIds = {};
    const collectDeleted = (src) => {
      if (!src || typeof src !== 'object') return;
      for (const [id, ts] of Object.entries(src)) {
        const prev = deletedIds[id];
        if (!prev || String(ts) > String(prev)) {
          deletedIds[id] = String(ts);
        }
      }
    };
    collectDeleted(localPayload.deletedIds);
    collectDeleted(remotePayload.deletedIds);

    const mergeById = (arrA = [], arrB = [], getTime) => {
      const map = new Map();
      for (const item of [...(arrA || []), ...(arrB || [])]) {
        if (!item || !item.id) continue;
        const delTs = deletedIds[item.id];
        const itemTs = String(getTime(item) || '');
        if (delTs && (!itemTs || delTs >= itemTs)) {
          continue;
        }
        const existing = map.get(item.id);
        if (!existing || itemTs > String(getTime(existing) || '')) {
          map.set(item.id, item);
        }
      }
      return Array.from(map.values());
    };

    const savedAiDraws = mergeById(
      localPayload.savedAiDraws,
      remotePayload.savedAiDraws,
      (x) => x.createdAt || x.date || ''
    ).sort((a, b) => String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || '')));

    const userDraws = sortDrawsDesc(
      mergeById(
        localPayload.userDraws,
        remotePayload.userDraws,
        (x) => x.updatedAt || x.createdAt || x.date || ''
      )
    );

    const picksA = normalizeDayPicksMap(localPayload.dayPicks);
    const picksB = normalizeDayPicksMap(remotePayload.dayPicks);
    const dayPicks = {};
    const allKeys = new Set([...Object.keys(picksA), ...Object.keys(picksB)]);
    for (const k of allKeys) {
      const a = picksA[k];
      const b = picksB[k];
      if (!a) dayPicks[k] = b;
      else if (!b) dayPicks[k] = a;
      else dayPicks[k] = String(b.updatedAt) > String(a.updatedAt) ? b : a;
    }

    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      savedAiDraws,
      userDraws,
      dayPicks,
      deletedIds
    };
  }

  function inferModeId(item) {
    if (item && item.modeId && LonatoData.BET_MODES[item.modeId]) {
      return item.modeId;
    }
    const label = String((item && item.modeLabel) || '').toLowerCase();
    if (/perm.*3/.test(label)) return 'perm3';
    if (/perm/.test(label)) return 'perm2';
    if (/banker/.test(label)) return 'banker';
    if (/turbo/.test(label)) return 'turbo2';
    if (/nap\s*5/.test(label)) return 'nap5';
    if (/nap\s*4/.test(label)) return 'nap4';
    if (/nap\s*3/.test(label)) return 'nap3';
    if (/nap\s*1/.test(label)) return 'nap1';
    return 'nap2';
  }

  /**
   * Vérifie un tirage IA face à un tirage officiel (y compris Double Chance si présent).
   */
  function verifyDrawAgainstOfficial(item, officialDraw) {
    const modeId = inferModeId(item);
    const ticket = { ...item, modeId };
    const mainRes = verifyTicket(ticket, officialDraw.numbers || []);

    if (Array.isArray(officialDraw.secondNumbers) && officialDraw.secondNumbers.length > 0) {
      const secRes = verifyTicket(ticket, officialDraw.secondNumbers);
      if ((secRes.won && !mainRes.won) || (secRes.won === mainRes.won && secRes.matchCount > mainRes.matchCount)) {
        return { ...secRes, seriesLabel: '2e série (Double Chance)' };
      }
      return { ...mainRes, seriesLabel: '1re série' };
    }

    return { ...mainRes, seriesLabel: null };
  }

  /**
   * Évalue tous les tirages IA enregistrés face aux résultats officiels saisis,
   * et calcule les taux globaux de réussite (%) et d'échec (%).
   */
  function evaluateAiDraws(savedAiDraws = [], officialDraws = []) {
    const byDate = new Map();
    for (const d of officialDraws || []) {
      if (!d || !d.date || !Array.isArray(d.numbers) || d.numbers.length === 0) continue;
      if (!byDate.has(d.date)) byDate.set(d.date, []);
      byDate.get(d.date).push(d);
    }

    let winCount = 0;
    let loseCount = 0;
    let pendingCount = 0;
    const gameStatsMap = new Map();

    const evaluations = (savedAiDraws || []).map((item) => {
      const sameDayDraws = byDate.get(item.date) || [];
      const isGenericGame = !item.game || item.game === 'Tous tirages LONATO' || item.game === 'Tirage LONATO';
      const candidates = isGenericGame
        ? sameDayDraws
        : sameDayDraws.filter((d) => d.game === item.game);

      if (candidates.length === 0) {
        pendingCount += 1;
        return {
          item,
          status: 'pending',
          won: null,
          matched: [],
          matchCount: 0,
          officialDraw: null,
          statusText: isGenericGame
            ? `En attente d'un résultat officiel pour le ${item.date}`
            : `En attente du résultat officiel de ${item.game} (${item.date})`
        };
      }

      let best = null;
      let bestDraw = null;
      for (const cand of candidates) {
        const res = verifyDrawAgainstOfficial(item, cand);
        if (!best || (res.won && !best.won) || (res.won === best.won && res.matchCount > best.matchCount)) {
          best = res;
          bestDraw = cand;
        }
      }

      const status = best.won ? 'win' : 'lose';
      if (best.won) winCount += 1;
      else loseCount += 1;

      const gKey = bestDraw.game || item.game || 'Loto LONATO';
      if (!gameStatsMap.has(gKey)) {
        gameStatsMap.set(gKey, { game: gKey, verified: 0, wins: 0, losses: 0 });
      }
      const gs = gameStatsMap.get(gKey);
      gs.verified += 1;
      if (best.won) gs.wins += 1;
      else gs.losses += 1;

      return {
        item,
        status,
        won: best.won,
        matched: best.matched,
        matchCount: best.matchCount,
        officialDraw: bestDraw,
        seriesLabel: best.seriesLabel,
        statusText: best.statusText
      };
    });

    const verifiedCount = winCount + loseCount;
    const winRate = verifiedCount > 0 ? Number(((winCount / verifiedCount) * 100).toFixed(1)) : 0;
    const loseRate = verifiedCount > 0 ? Number(((loseCount / verifiedCount) * 100).toFixed(1)) : 0;

    const byGame = Array.from(gameStatsMap.values()).map((g) => ({
      ...g,
      winRate: g.verified > 0 ? Number(((g.wins / g.verified) * 100).toFixed(1)) : 0,
      loseRate: g.verified > 0 ? Number(((g.losses / g.verified) * 100).toFixed(1)) : 0
    })).sort((a, b) => b.verified - a.verified);

    return {
      totalAiDraws: (savedAiDraws || []).length,
      verifiedCount,
      winCount,
      loseCount,
      pendingCount,
      winRate,
      loseRate,
      byGame,
      evaluations
    };
  }

  /**
   * Sépare les tirages IA déjà vérifiés de ceux encore en attente de résultat officiel.
   */
  function removePendingAiDraws(savedAiDraws = [], officialDraws = []) {
    const summary = evaluateAiDraws(savedAiDraws, officialDraws);
    const pendingItems = new Set(
      summary.evaluations
        .filter((ev) => ev.status === 'pending')
        .map((ev) => ev.item)
    );
    const kept = [];
    const removedIds = [];
    for (const item of savedAiDraws || []) {
      if (pendingItems.has(item)) {
        if (item && item.id) removedIds.push(item.id);
      } else {
        kept.push(item);
      }
    }
    return { kept, removedIds };
  }

  return {
    MIN_BALL,
    MAX_BALL,
    getDayOfWeekIndex,
    combinationsCount,
    computeBetCost,
    sanitizeNumbers,
    sortDrawsDesc,
    computeStatistics,
    generateSelection,
    verifyTicket,
    parseImportedDraws,
    handleAgentMessage,
    normalizeDayPicksMap,
    mergeSyncPayloads,
    inferModeId,
    verifyDrawAgainstOfficial,
    evaluateAiDraws,
    removePendingAiDraws
  };
});
