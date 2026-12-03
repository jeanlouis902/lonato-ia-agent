(function () {
  'use strict';

  const { LONATO_GAMES, DAYS_OF_WEEK, BET_MODES, STRATEGIES, OFFICIAL_DRAWS = [], DEMO_DRAWS } = window.LonatoData;
  const Engine = window.LonatoEngine;

  const STORAGE_DRAWS = 'lonato_ia_draws_v1';
  const STORAGE_SEEDED_OFFICIAL = 'lonato_ia_seeded_official_v7';
  const STORAGE_DAY_PICKS = 'lonato_ia_day_picks_v1';
  const STORAGE_SAVED_AI = 'lonato_ia_saved_ai_draws_v1';
  const STORAGE_DELETED_IDS = 'lonato_ia_deleted_ids_v1';
  const STORAGE_SYNC_CFG = 'lonato_ia_sync_cfg_v1';
  const STORAGE_API_KEY = 'lonato_ia_gemini_key';
  const OFFICIAL_ID_SET = new Set(OFFICIAL_DRAWS.map((d) => d.id));

  function toLocalYmd(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatFrDate(ymd) {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '';
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
  }

  const now = new Date();
  const state = {
    draws: [],
    dayPicks: {},
    savedAiDraws: [],
    deletedIds: {},
    syncCfg: { token: '', gistId: '', lastSyncAt: null, pending: false },
    isSyncing: false,
    savedAiScope: 'day',
    perfFilter: 'all',
    selectedDate: toLocalYmd(now),
    calendarYear: now.getFullYear(),
    calendarMonth: now.getMonth(),
    selectedDay: String(now.getDay()),
    editingDrawId: null,
    lastResults: []
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineMarkdown(str) {
    return escapeHtml(str).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  }

  function showToast(msg) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3000);
  }

  function loadState() {
    try {
      const savedDraws = localStorage.getItem(STORAGE_DRAWS);
      state.draws = savedDraws ? JSON.parse(savedDraws) : [...OFFICIAL_DRAWS];
    } catch {
      state.draws = [...OFFICIAL_DRAWS];
    }

    // Injecte les tirages officiels fournis et retire les faux tirages de démo lors de la migration
    try {
      const seededIds = new Set(JSON.parse(localStorage.getItem(STORAGE_SEEDED_OFFICIAL) || '[]'));
      const hadSeedV2 = seededIds.size > 0;
      if (!hadSeedV2 && state.draws.some((d) => d.isDemo)) {
        state.draws = state.draws.filter((d) => !d.isDemo);
      }
      const existingIds = new Set(state.draws.map((d) => d.id));
      let added = !hadSeedV2;
      for (const off of OFFICIAL_DRAWS) {
        if (!seededIds.has(off.id)) {
          if (!existingIds.has(off.id)) {
            state.draws.push(off);
          }
          seededIds.add(off.id);
          added = true;
        }
      }
      if (added) {
        localStorage.setItem(STORAGE_SEEDED_OFFICIAL, JSON.stringify([...seededIds]));
        saveDraws();
      }
    } catch {
      // ignore
    }

    try {
      const savedPicks = localStorage.getItem(STORAGE_DAY_PICKS);
      state.dayPicks = Engine.normalizeDayPicksMap(savedPicks ? JSON.parse(savedPicks) : {});
    } catch {
      state.dayPicks = {};
    }

    try {
      const savedAi = localStorage.getItem(STORAGE_SAVED_AI);
      state.savedAiDraws = savedAi ? JSON.parse(savedAi) : [];
    } catch {
      state.savedAiDraws = [];
    }

    try {
      const savedDel = localStorage.getItem(STORAGE_DELETED_IDS);
      state.deletedIds = savedDel ? JSON.parse(savedDel) : {};
    } catch {
      state.deletedIds = {};
    }

    try {
      const savedCfg = localStorage.getItem(STORAGE_SYNC_CFG);
      if (savedCfg) {
        state.syncCfg = { token: '', gistId: '', lastSyncAt: null, pending: false, ...JSON.parse(savedCfg) };
      }
    } catch {
      // ignore
    }
  }

  function saveDraws() {
    localStorage.setItem(STORAGE_DRAWS, JSON.stringify(state.draws));
  }

  function saveDayPicks() {
    localStorage.setItem(STORAGE_DAY_PICKS, JSON.stringify(state.dayPicks));
  }

  function saveAiDrawsStorage() {
    localStorage.setItem(STORAGE_SAVED_AI, JSON.stringify(state.savedAiDraws));
  }

  function saveDeletedIds() {
    localStorage.setItem(STORAGE_DELETED_IDS, JSON.stringify(state.deletedIds));
  }

  function saveSyncCfg() {
    localStorage.setItem(STORAGE_SYNC_CFG, JSON.stringify(state.syncCfg));
  }

  function getDayPicksNumbers(key) {
    const entry = state.dayPicks[key];
    if (Array.isArray(entry)) return Engine.sanitizeNumbers(entry);
    if (entry && Array.isArray(entry.numbers)) return Engine.sanitizeNumbers(entry.numbers);
    return [];
  }

  function setDayPicksNumbers(key, nums) {
    state.dayPicks[key] = {
      numbers: Engine.sanitizeNumbers(nums),
      updatedAt: new Date().toISOString()
    };
    saveDayPicks();
    markPendingSync();
  }

  function recordDeletedId(id) {
    if (!id) return;
    state.deletedIds[id] = new Date().toISOString();
    saveDeletedIds();
  }

  function buildSyncPayload() {
    const userDraws = state.draws.filter((d) => !d.isDemo && (!OFFICIAL_ID_SET.has(d.id) || Boolean(d.updatedAt)));
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      savedAiDraws: state.savedAiDraws,
      userDraws,
      dayPicks: Engine.normalizeDayPicksMap(state.dayPicks),
      deletedIds: state.deletedIds
    };
  }

  function applyMergedPayload(merged) {
    const delIds = merged.deletedIds || {};
    const overrideMap = new Map();
    for (const d of merged.userDraws || []) {
      if (!delIds[d.id]) overrideMap.set(d.id, d);
    }
    const baseOfficial = OFFICIAL_DRAWS
      .filter((d) => !delIds[d.id] && !overrideMap.has(d.id));
    const userDraws = Array.from(overrideMap.values());
    state.draws = Engine.sortDrawsDesc([...userDraws, ...baseOfficial]);
    state.savedAiDraws = merged.savedAiDraws || [];
    state.dayPicks = Engine.normalizeDayPicksMap(merged.dayPicks || {});
    state.deletedIds = delIds;

    saveDraws();
    saveAiDrawsStorage();
    saveDayPicks();
    saveDeletedIds();

    renderCalendar();
    renderManualDayPicks();
    renderSavedAiDraws();
    refreshAllViews();
  }

  function renderSyncStatus(errorMsg = '') {
    const pill = $('syncStatusBadge');
    const netBadge = $('syncNetBadge');
    const detail = $('syncDetailBox');
    const summary = $('syncSummaryStats');
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (netBadge) {
      netBadge.textContent = online ? 'En ligne' : 'Hors-ligne';
    }

    if (pill) {
      pill.classList.remove('is-real', 'is-pending');
      if (state.isSyncing) {
        pill.textContent = '🔄 Synchro…';
        pill.classList.add('is-pending');
      } else if (!state.syncCfg.token) {
        pill.textContent = state.syncCfg.pending ? '☁️ Local (non relié)' : '☁️ Synchro locale';
      } else if (!online || state.syncCfg.pending) {
        pill.textContent = online ? '☁️ En attente' : '📴 Hors-ligne (en attente)';
        pill.classList.add('is-pending');
      } else {
        pill.textContent = '☁️ Synchronisé';
        pill.classList.add('is-real');
      }
    }

    if (detail) {
      if (errorMsg) {
        detail.textContent = `⚠️ ${errorMsg}`;
      } else if (!state.syncCfg.token) {
        detail.textContent = 'Synchro GitHub non configurée. Vos tirages restent sauvegardés localement sur cet appareil.';
      } else {
        const last = state.syncCfg.lastSyncAt
          ? new Date(state.syncCfg.lastSyncAt).toLocaleString('fr-FR')
          : 'Jamais';
        const pendingNote = state.syncCfg.pending ? ' · Modifications en attente d’envoi' : ' · À jour';
        detail.textContent = `Connecté au Gist privé (${state.syncCfg.gistId || 'auto'}) · Dernière synchro : ${last}${pendingNote}`;
      }
    }

    if (summary) {
      const userCount = state.draws.filter((d) => !d.isDemo && !OFFICIAL_ID_SET.has(d.id)).length;
      const daysWithPicks = Object.keys(state.dayPicks).filter((k) => getDayPicksNumbers(k).length > 0).length;
      summary.innerHTML = `
        <strong>Contenu prêt à synchroniser :</strong><br/>
        • ${state.savedAiDraws.length} tirage(s) IA enregistrés dans le calendrier<br/>
        • ${daysWithPicks} jour(s) avec boules manuelles choisies<br/>
        • ${userCount} tirage(s) officiel(s) saisi(s) manuellement (+ ${OFFICIAL_DRAWS.length} intégrés)
      `;
    }
  }

  let autoSyncTimer = null;
  function markPendingSync() {
    state.syncCfg.pending = true;
    saveSyncCfg();
    renderSyncStatus();
    if (state.syncCfg.token && navigator.onLine) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        runSync(false);
      }, 1400);
    }
  }

  async function runSync(isManual = false) {
    if (state.isSyncing || !window.LonatoSync) return;
    const token = (state.syncCfg.token || '').trim();
    if (!token) {
      if (isManual) showToast('Saisissez d’abord votre jeton GitHub (scope gist).');
      return;
    }
    if (!navigator.onLine) {
      renderSyncStatus();
      if (isManual) showToast('Vous êtes hors-ligne : la synchro démarrera dès le retour d’internet.');
      return;
    }

    state.isSyncing = true;
    renderSyncStatus();
    try {
      const res = await window.LonatoSync.syncWithGitHub(
        token,
        state.syncCfg.gistId,
        buildSyncPayload(),
        Engine.mergeSyncPayloads
      );
      state.syncCfg.gistId = res.gistId;
      state.syncCfg.lastSyncAt = new Date().toISOString();
      state.syncCfg.pending = false;
      saveSyncCfg();

      if ($('syncGistIdInput')) $('syncGistIdInput').value = res.gistId;
      applyMergedPayload(res.merged);
      state.isSyncing = false;
      renderSyncStatus();
      if (isManual) {
        showToast(res.created ? 'Gist privé créé et synchronisé !' : 'Synchronisation réussie entre vos appareils !');
      }
    } catch (err) {
      state.isSyncing = false;
      renderSyncStatus(err && err.message ? err.message : 'Erreur de synchronisation.');
      if (isManual) showToast('Échec de la synchronisation (vérifiez le jeton ou la connexion).');
    }
  }

  function parseNumberList(str) {
    if (!str) return [];
    const raw = (str.match(/\d+/g) || []).map(Number);
    return Engine.sanitizeNumbers(raw);
  }

  function ballColorClass(n) {
    if (n <= 30) return 'd-low';
    if (n <= 60) return 'd-mid';
    return 'd-high';
  }

  function renderBallsHtml(numbers, opts = {}) {
    const banker = opts.bankerNumber || null;
    const hitSet = new Set(opts.hitNumbers || []);
    const small = opts.small ? 'ball-sm' : '';

    return `<div class="balls-row">${numbers
      .map((n, idx) => {
        const isBanker = banker !== null && n === banker && idx === 0;
        const isHit = hitSet.has(n);
        const cls = ['ball', small, ballColorClass(n), isBanker ? 'is-banker' : '', isHit ? 'is-hit' : '']
          .filter(Boolean)
          .join(' ');
        const tag = isBanker ? '<span class="ball-tag">Banker</span>' : '';
        return `<div class="ball-wrap"><span class="${cls}" style="animation-delay:${idx * 55}ms">${n}</span>${tag}</div>`;
      })
      .join('')}</div>`;
  }

  function updateGlobalBadges() {
    const badge = $('dbStatusBadge');
    const total = state.draws.length;
    const hasDemo = state.draws.some((d) => d.isDemo);
    const hasReal = state.draws.some((d) => !d.isDemo);

    badge.classList.remove('is-demo', 'is-real');
    if (total === 0) {
      badge.textContent = 'Base vide (0 tirage)';
    } else if (hasDemo && !hasReal) {
      badge.textContent = `${total} tirages (Démonstration)`;
      badge.classList.add('is-demo');
    } else if (hasDemo && hasReal) {
      badge.textContent = `${total} tirages (Démo + Perso)`;
      badge.classList.add('is-real');
    } else {
      badge.textContent = `${total} tirage(s) personnel(s)`;
      badge.classList.add('is-real');
    }

    $('historyCount').textContent = String(total);
  }

  function populateSelects() {
    const genGame = $('genGame');
    const drawGame = $('drawGame');

    genGame.innerHTML = `<option value="all">Tous les tirages LONATO (5/90)</option>` +
      LONATO_GAMES.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)} (${escapeHtml(g.schedule)})</option>`).join('');

    drawGame.innerHTML = LONATO_GAMES.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join('');

    const genMode = $('genMode');
    genMode.innerHTML = Object.values(BET_MODES)
      .map((m) => `<option value="${m.id}">${escapeHtml(m.label)}</option>`)
      .join('');
    genMode.value = 'nap2';

    const genStrategy = $('genStrategy');
    genStrategy.innerHTML = Object.values(STRATEGIES)
      .map((s) => `<option value="${s.id}">${escapeHtml(s.label)}</option>`)
      .join('');
    genStrategy.value = 'balanced';

    $('drawDate').value = new Date().toISOString().slice(0, 10);
  }

  function syncGeneratorControls() {
    const mode = BET_MODES[$('genMode').value];
    const strategy = STRATEGIES[$('genStrategy').value];
    $('genModeDesc').textContent = mode.description;
    $('genStrategyDesc').textContent = strategy.description;

    const countGroup = $('countGroup');
    const countInput = $('genCount');
    if (mode.minNumbers === mode.maxNumbers) {
      countGroup.classList.add('hidden');
      countInput.value = String(mode.defaultCount);
    } else {
      countGroup.classList.remove('hidden');
      countInput.min = String(mode.minNumbers);
      countInput.max = String(mode.maxNumbers);
      const cur = Number(countInput.value);
      if (cur < mode.minNumbers || cur > mode.maxNumbers) {
        countInput.value = String(mode.defaultCount);
      }
    }
    $('genCountVal').textContent = countInput.value;

    const cost = Engine.computeBetCost(mode.id, Number(countInput.value), Number($('genStake').value));
    $('previewLines').textContent = String(cost.lines);
    $('previewCost').textContent = `${cost.totalCost.toLocaleString('fr-FR')} FCFA`;
  }

  function getActiveDayKey() {
    return state.selectedDay === 'all' ? 'all' : String(state.selectedDay);
  }

  function getActiveDayInfo() {
    return DAYS_OF_WEEK.find((d) => String(d.dayIndex) === String(state.selectedDay)) || null;
  }

  function renderCalendar() {
    const grid = $('calendarGrid');
    const monthTitle = $('calMonthTitle');
    const year = state.calendarYear;
    const month = state.calendarMonth;

    const monthDate = new Date(year, month, 1);
    monthTitle.textContent = monthDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

    const todayYmd = toLocalYmd(new Date());
    const savedDatesSet = new Set(state.savedAiDraws.map((item) => item.date));

    // Lundi = 0 .. Dimanche = 6
    const firstWeekday = (monthDate.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push('<span class="cal-cell is-empty" aria-hidden="true"></span>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isSelected = state.selectedDate === ymd;
      const isToday = todayYmd === ymd;
      const hasSaved = savedDatesSet.has(ymd);
      const cls = ['cal-cell', isSelected ? 'is-selected' : '', isToday ? 'is-today' : '']
        .filter(Boolean)
        .join(' ');
      const dot = hasSaved ? '<span class="cal-dot" title="Tirage(s) IA enregistré(s)"></span>' : '';
      cells.push(`<button type="button" class="${cls}" data-cal-date="${ymd}" aria-pressed="${isSelected}">${day}${dot}</button>`);
    }

    grid.innerHTML = cells.join('');

    const info = getActiveDayInfo();
    const activeGame = $('genGame') ? $('genGame').value : (info ? info.defaultGame : 'all');
    const gameLabel = activeGame !== 'all' ? activeGame : (info ? info.defaultGame : 'Tous les jeux');
    if (state.selectedDate && info) {
      $('selectedDayInfo').textContent = `${info.short} ${formatFrDate(state.selectedDate)} · ${gameLabel}`;
    } else if (info) {
      $('selectedDayInfo').textContent = `${info.name} · ${gameLabel}`;
    } else {
      $('selectedDayInfo').textContent = 'Tous les jours';
    }

    $('btnCalAllDays').classList.toggle('btn-secondary', state.selectedDate === null);
    $('btnCalAllDays').classList.toggle('btn-ghost', state.selectedDate !== null);

    grid.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectDate(btn.dataset.calDate);
      });
    });

    renderDaySlots();
  }

  function renderDaySlots() {
    const box = $('daySlotsBox');
    const pills = $('daySlotsPills');
    const label = $('daySlotsLabel');
    const info = getActiveDayInfo();

    if (!info || !Array.isArray(info.slots)) {
      box.classList.add('hidden');
      return;
    }

    box.classList.remove('hidden');
    const currentGame = $('genGame').value;

    if (info.dayIndex === 0) {
      label.textContent = 'Dimanche : pas de tirage à 13h00 ni 18h00 (tirage unique à 16h00)';
    } else {
      label.textContent = `Créneaux du ${info.name} (09h00 · 13h00 · 18h00) :`;
    }

    pills.innerHTML = info.slots
      .map((s) => {
        const isActive = currentGame === s.game;
        return `<button type="button" class="slot-pill ${isActive ? 'active' : ''}" data-slot-game="${escapeHtml(s.game)}" data-slot-time="${escapeHtml(s.slot)}">
          <span>${escapeHtml(s.slot)}</span>
          <small>${escapeHtml(s.game)}</small>
        </button>`;
      })
      .join('');

    pills.querySelectorAll('[data-slot-game]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.preferredSlot = btn.dataset.slotTime;
        $('genGame').value = btn.dataset.slotGame;
        renderCalendar();
        renderManualDayPicks();
      });
    });
  }

  function selectDate(ymd) {
    state.selectedDate = ymd;
    const [y, m] = ymd.split('-').map(Number);
    state.calendarYear = y;
    state.calendarMonth = m - 1;
    const dayIdx = Engine.getDayOfWeekIndex(ymd);
    state.selectedDay = dayIdx >= 0 ? String(dayIdx) : 'all';

    const info = getActiveDayInfo();
    if (info) {
      const slotMatch = state.preferredSlot && info.slots
        ? info.slots.find((s) => s.slot === state.preferredSlot)
        : null;
      $('genGame').value = slotMatch ? slotMatch.game : info.defaultGame;
      $('optFilterByDay').checked = true;
    } else {
      $('genGame').value = 'all';
      $('optFilterByDay').checked = false;
    }

    renderCalendar();
    renderManualDayPicks();
    renderSavedAiDraws();
  }

  function selectAllDays() {
    state.selectedDate = null;
    state.selectedDay = 'all';
    $('genGame').value = 'all';
    $('optFilterByDay').checked = false;
    renderCalendar();
    renderManualDayPicks();
    renderSavedAiDraws();
  }

  function renderManualDayPicks() {
    const key = getActiveDayKey();
    const info = getActiveDayInfo();
    const picks = getDayPicksNumbers(key);

    $('manualDayTitle').textContent = info
      ? `Mes boules choisies · ${info.name} (${info.defaultGame})`
      : 'Mes boules choisies · Tous les jours';
    $('manualDaySubtitle').textContent = picks.length > 0
      ? `${picks.length} boule(s) sélectionnée(s) et sauvegardée(s) pour ${info ? info.name : 'ce profil'}`
      : 'Cliquez sur "Grille 1–90" pour choisir vos boules manuellement pour ce jour';

    const ballsBox = $('manualDayBalls');
    ballsBox.innerHTML = picks.length > 0
      ? renderBallsHtml(picks, { small: true })
      : '<p class="muted" style="font-size:0.8rem;">Aucune boule choisie pour ce jour.</p>';

    const grid = $('manualBallGrid');
    if (!grid.classList.contains('hidden')) {
      const selectedSet = new Set(picks);
      let html = '';
      for (let n = 1; n <= 90; n++) {
        html += `<button type="button" class="pick-ball-btn ${selectedSet.has(n) ? 'selected' : ''}" data-pick="${n}">${n}</button>`;
      }
      grid.innerHTML = html;
      grid.querySelectorAll('[data-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const num = Number(btn.dataset.pick);
          const cur = new Set(getDayPicksNumbers(key));
          if (cur.has(num)) cur.delete(num);
          else cur.add(num);
          setDayPicksNumbers(key, Array.from(cur).sort((a, b) => a - b));
          renderManualDayPicks();
        });
      });
    }
  }

  function buildGeneratorConfig() {
    const selectedGame = $('genGame').value;
    const modeId = $('genMode').value;
    const mode = BET_MODES[modeId];
    const count = mode.minNumbers === mode.maxNumbers ? mode.defaultCount : Number($('genCount').value);

    return {
      modeId,
      count,
      strategy: $('genStrategy').value,
      gameFilter: $('optFilterByGame').checked && selectedGame !== 'all' ? selectedGame : 'all',
      dayFilter: $('optFilterByDay').checked && state.selectedDay !== 'all' ? state.selectedDay : 'all',
      gameName: selectedGame === 'all' ? 'Tous tirages LONATO' : selectedGame,
      includeNumbers: parseNumberList($('genInclude').value),
      excludeNumbers: parseNumberList($('genExclude').value),
      balanceParity: $('optParity').checked,
      spreadDecades: $('optDecades').checked,
      avoidConsecutive: $('optConsecutive').checked,
      unitStake: Number($('genStake').value) || 100
    };
  }

  function saveAiSelections(selections, customDate = null) {
    if (!Array.isArray(selections) || selections.length === 0) return;
    const targetDate = customDate || state.selectedDate || toLocalYmd(new Date());
    const entries = selections.map((sel) => ({
      id: sel.id || `saved-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: targetDate,
      createdAt: sel.timestamp || new Date().toISOString(),
      game: sel.game || 'Tirage LONATO',
      modeId: sel.modeId || Engine.inferModeId(sel),
      modeLabel: sel.modeLabel,
      strategyLabel: sel.strategyLabel || '',
      numbers: sel.numbers,
      bankerNumber: sel.bankerNumber || null,
      betCost: sel.betCost
    }));
    state.savedAiDraws = [...entries.reverse(), ...state.savedAiDraws];
    saveAiDrawsStorage();
    renderCalendar();
    renderSavedAiDraws();
    renderPerformance();
    markPendingSync();
  }

  function deleteSavedAiDrawById(id) {
    if (!id) return;
    recordDeletedId(id);
    state.savedAiDraws = state.savedAiDraws.filter((x) => x.id !== id);
    saveAiDrawsStorage();
    renderCalendar();
    renderSavedAiDraws();
    renderPerformance();
    markPendingSync();
  }

  function renderSavedAiDraws() {
    const list = $('savedAiList');
    const scopeDayBtn = $('btnSavedScopeDay');
    const scopeAllBtn = $('btnSavedScopeAll');
    const useDayScope = state.savedAiScope === 'day' && Boolean(state.selectedDate);

    scopeDayBtn.classList.toggle('btn-secondary', useDayScope);
    scopeDayBtn.classList.toggle('btn-ghost', !useDayScope);
    scopeAllBtn.classList.toggle('btn-secondary', !useDayScope);
    scopeAllBtn.classList.toggle('btn-ghost', useDayScope);

    const items = useDayScope
      ? state.savedAiDraws.filter((item) => item.date === state.selectedDate)
      : state.savedAiDraws;

    $('savedAiTitle').textContent = `📌 Tirages IA enregistrés (${items.length})`;
    $('savedAiSubtitle').textContent = useDayScope
      ? `Tirages enregistrés pour le ${formatFrDate(state.selectedDate)}`
      : 'Tous vos tirages IA enregistrés';

    if (items.length === 0) {
      list.innerHTML = useDayScope
        ? `<p class="muted" style="font-size:0.82rem;">Aucun tirage IA enregistré pour le ${escapeHtml(formatFrDate(state.selectedDate))}. Cliquez sur <strong>Tirer mes numéros</strong> pour en enregistrer un.</p>`
        : '<p class="muted" style="font-size:0.82rem;">Aucun tirage IA enregistré pour le moment.</p>';
      return;
    }

    list.innerHTML = items
      .map((item) => {
        const timeStr = item.createdAt
          ? new Date(item.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
          : '';
        const costText = item.betCost ? `${item.betCost.totalCost.toLocaleString('fr-FR')} FCFA` : '';
        return `
          <div class="saved-ai-item">
            <div class="history-top">
              <span><strong>${escapeHtml(formatFrDate(item.date))}</strong> ${timeStr ? `(${escapeHtml(timeStr)})` : ''} · ${escapeHtml(item.game)}</span>
              <div class="btn-group">
                <button type="button" class="btn btn-ghost btn-sm" data-copy-saved="${escapeHtml(item.id)}" title="Copier">📋</button>
                <button type="button" class="btn btn-ghost btn-sm" data-del-saved="${escapeHtml(item.id)}" title="Supprimer">✕</button>
              </div>
            </div>
            <div class="muted" style="font-size:0.78rem;">${escapeHtml(item.modeLabel)}${costText ? ` · ${escapeHtml(costText)}` : ''}</div>
            ${renderBallsHtml(item.numbers, { bankerNumber: item.bankerNumber, small: true })}
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-copy-saved]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.savedAiDraws.find((x) => x.id === btn.dataset.copySaved);
        if (found) copySelectionText(`${formatFrDate(found.date)} · ${found.game} (${found.modeLabel}) : ${found.numbers.join(' - ')}`);
      });
    });

    list.querySelectorAll('[data-del-saved]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteSavedAiDrawById(btn.dataset.delSaved);
      });
    });
  }

  function runGeneration(countProposals) {
    const cfg = buildGeneratorConfig();
    const results = [];
    for (let i = 0; i < countProposals; i++) {
      results.push(Engine.generateSelection(state.draws, cfg));
    }
    state.lastResults = results;
    saveAiSelections(results);
    renderGeneratorResults();
    const dateLabel = state.selectedDate ? formatFrDate(state.selectedDate) : formatFrDate(toLocalYmd(new Date()));
    showToast(`${results.length} tirage(s) enregistré(s) pour le ${dateLabel} !`);
  }

  async function copySelectionText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Numéros copiés dans le presse-papiers !');
    } catch {
      showToast('Copie impossible : sélectionnez le texte manuellement.');
    }
  }

  function renderGeneratorResults() {
    const container = $('generatorResults');
    const btnCopy = $('btnCopyLast');

    if (state.lastResults.length === 0) {
      btnCopy.disabled = true;
      return;
    }
    btnCopy.disabled = false;

    container.innerHTML = state.lastResults
      .map((res, idx) => {
        const balls = renderBallsHtml(res.numbers, { bankerNumber: res.bankerNumber });
        const reasons = res.reasoning.map((r) => `<li>${formatInlineMarkdown(r)}</li>`).join('');
        return `
          <div class="result-item">
            <div class="result-meta">
              <span><strong>Proposition #${idx + 1}</strong> · ${escapeHtml(res.modeLabel)}</span>
              <span>${escapeHtml(res.betCost.totalCost.toLocaleString('fr-FR'))} FCFA (${res.betCost.lines} grille${res.betCost.lines > 1 ? 's' : ''})</span>
            </div>
            ${balls}
            <ul class="reasoning-list">${reasons}</ul>
            <div class="actions-row" style="margin-top:0.5rem;">
              <button class="btn btn-ghost btn-sm" data-copy-idx="${idx}">📋 Copier ces numéros</button>
            </div>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('[data-copy-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = state.lastResults[Number(btn.dataset.copyIdx)];
        if (item) copySelectionText(`${item.modeLabel} : ${item.numbers.join(' - ')}`);
      });
    });
  }

  // ==================== CHAT IA ====================
  function appendChatMessage(role, text, selection = null) {
    const box = $('chatMessages');
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = `<div>${formatInlineMarkdown(text)}</div>`;

    if (selection) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderBallsHtml(selection.numbers, { bankerNumber: selection.bankerNumber, small: true });
      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn btn-ghost btn-sm';
      copyBtn.textContent = '📋 Copier ces numéros';
      copyBtn.addEventListener('click', () => copySelectionText(`${selection.modeLabel} : ${selection.numbers.join(' - ')}`));
      wrap.appendChild(copyBtn);
      div.appendChild(wrap);
    }

    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  async function callGeminiOptional(apiKey, userPrompt, localResult) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const sys = `Tu es LotoMind TG, un assistant courtois et rigoureux pour la LONATO (Loto 5/90 du Togo). Réponds brièvement en français. Rappelle qu'aucun tirage ne peut garantir de gain. Voici le résultat exact calculé par le moteur local : ${localResult.reply}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${sys}\n\nQuestion utilisateur : ${userPrompt}` }] }]
      })
    });
    if (!res.ok) throw new Error('Erreur API Gemini');
    const data = await res.json();
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return out || null;
  }

  async function submitChatPrompt(promptText) {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    appendChatMessage('user', trimmed);
    $('chatInput').value = '';

    const localResult = Engine.handleAgentMessage(trimmed, state.draws, {
      gameFilter: 'all',
      dayFilter: state.selectedDay,
      unitStake: Number($('genStake').value) || 100
    });

    if (localResult.selection) {
      saveAiSelections([localResult.selection]);
    }

    const apiKey = localStorage.getItem(STORAGE_API_KEY);
    if (apiKey) {
      try {
        const aiText = await callGeminiOptional(apiKey, trimmed, localResult);
        appendChatMessage('bot', aiText || localResult.reply, localResult.selection || null);
        return;
      } catch {
        // Repli silencieux sur le moteur local 100 % fiable
      }
    }

    appendChatMessage('bot', localResult.reply, localResult.selection || null);
  }

  // ==================== HISTORIQUE ====================
  function renderHistory() {
    const sorted = Engine.sortDrawsDesc(state.draws);
    const list = $('historyList');

    if (sorted.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>Aucun tirage enregistré. Ajoutez vos tirages officiels LONATO à gauche.</p></div>';
      return;
    }

    list.innerHTML = sorted
      .map((d) => {
        const tag = d.isDemo
          ? '<span class="chip" style="border-color:rgba(245,158,11,.45);color:#fcd34d;">Démo</span>'
          : '<span class="chip">Officiel</span>';
        const numLabel = d.drawNumber ? ` · Tirage N° ${escapeHtml(d.drawNumber)}` : '';
        const bonusText = Array.isArray(d.bonusNumbers) && d.bonusNumbers.length > 0
          ? `<span class="muted">Bonus : <strong>${d.bonusNumbers.join(' - ')}</strong></span>`
          : (d.bonus ? `<span class="muted">Bonus : <strong>${d.bonus}</strong></span>` : '');
        const secondRow = Array.isArray(d.secondNumbers) && d.secondNumbers.length > 0
          ? `<div class="muted" style="font-size:0.74rem;margin-top:0.2rem;">Double Chance :</div>${renderBallsHtml(d.secondNumbers, { small: true })}`
          : '';
        return `
          <div class="history-row">
            <div class="history-top">
              <span><strong>${escapeHtml(d.game)}</strong> · ${escapeHtml(d.date)} (${escapeHtml(d.slot || '18h00')})${numLabel} ${tag}</span>
              <div class="btn-group">
                <button class="btn btn-ghost btn-sm" data-edit-draw="${escapeHtml(d.id)}" title="Modifier">✏️</button>
                <button class="btn btn-ghost btn-sm" data-del-draw="${escapeHtml(d.id)}" title="Supprimer">✕</button>
              </div>
            </div>
            ${renderBallsHtml(d.numbers, { small: true })}
            ${secondRow}
            ${bonusText}
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-edit-draw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startEditDraw(btn.dataset.editDraw);
      });
    });

    list.querySelectorAll('[data-del-draw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.editingDrawId === btn.dataset.delDraw) {
          resetDrawForm();
        }
        recordDeletedId(btn.dataset.delDraw);
        state.draws = state.draws.filter((d) => d.id !== btn.dataset.delDraw);
        saveDraws();
        refreshAllViews();
        markPendingSync();
      });
    });
  }

  function startEditDraw(drawId) {
    const draw = state.draws.find((d) => d.id === drawId);
    if (!draw) return;
    state.editingDrawId = drawId;
    $('drawFormTitle').textContent = `✏️ Modifier : ${draw.game} (${draw.date})`;
    $('btnCancelEditDraw').classList.remove('hidden');
    $('btnSubmitDraw').textContent = '💾 Enregistrer la modification';

    $('drawDate').value = draw.date || toLocalYmd(new Date());
    if (Array.from($('drawGame').options).some((opt) => opt.value === draw.game)) {
      $('drawGame').value = draw.game;
    }
    $('drawSlot').value = draw.slot || '18h00';
    $('drawBonus').value = draw.bonus ? String(draw.bonus) : '';
    $('drawNumbers').value = (draw.numbers || []).join(' ');
    $('drawSecondNumbers').value = Array.isArray(draw.secondNumbers) ? draw.secondNumbers.join(' ') : '';

    const formEl = $('addDrawForm');
    if (formEl && formEl.scrollIntoView) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    $('drawNumbers').focus();
  }

  function resetDrawForm() {
    state.editingDrawId = null;
    $('drawFormTitle').textContent = 'Ajouter un tirage officiel LONATO';
    $('btnCancelEditDraw').classList.add('hidden');
    $('btnSubmitDraw').textContent = '➕ Enregistrer ce tirage';
    $('drawDate').value = toLocalYmd(new Date());
    $('drawBonus').value = '';
    $('drawNumbers').value = '';
    $('drawSecondNumbers').value = '';
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderPerformance() {
    const summary = Engine.evaluateAiDraws(state.savedAiDraws, state.draws);
    const badge = $('perfWinBadge');
    if (badge) {
      if (summary.verifiedCount > 0) {
        badge.textContent = `${summary.winRate}%`;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    $('perfKpis').innerHTML = `
      <div class="kpi-box">
        <div class="kpi-label">Taux de réussite</div>
        <div class="kpi-value" style="color:#34d399;">${summary.winRate} %</div>
        <div class="muted" style="font-size:0.76rem;">${summary.winCount} / ${summary.verifiedCount} vérifié(s)</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Taux d'échec</div>
        <div class="kpi-value" style="color:#f87171;">${summary.loseRate} %</div>
        <div class="muted" style="font-size:0.76rem;">${summary.loseCount} / ${summary.verifiedCount} vérifié(s)</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">En attente</div>
        <div class="kpi-value">${summary.pendingCount}</div>
        <div class="muted" style="font-size:0.76rem;">Résultat non saisi</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Total tirages IA</div>
        <div class="kpi-value">${summary.totalAiDraws}</div>
        <div class="muted" style="font-size:0.76rem;">Enregistrés au calendrier</div>
      </div>
    `;

    $('perfWinLabel').textContent = `✅ Réussite : ${summary.winRate} % (${summary.winCount})`;
    $('perfLoseLabel').textContent = `❌ Échec : ${summary.loseRate} % (${summary.loseCount})`;
    $('perfWinBar').style.width = `${summary.winRate}%`;
    $('perfLoseBar').style.width = `${summary.loseRate}%`;

    const byGameBox = $('perfByGameBox');
    if (summary.byGame.length > 0) {
      byGameBox.classList.remove('hidden');
      $('perfByGameList').innerHTML = summary.byGame
        .map((g) => `<div class="rank-row">
          <span><strong>${escapeHtml(g.game)}</strong> (${g.verified} vérifié${g.verified > 1 ? 's' : ''})</span>
          <span><strong style="color:#34d399;">${g.winRate}% réussite</strong> · <span style="color:#f87171;">${g.loseRate}% échec</span></span>
        </div>`)
        .join('');
    } else {
      byGameBox.classList.add('hidden');
    }

    const clearPendingBtn = $('btnClearPendingAi');
    if (clearPendingBtn) {
      clearPendingBtn.classList.toggle('hidden', summary.pendingCount === 0);
      clearPendingBtn.textContent = `🗑️ Annuler les en attente (${summary.pendingCount})`;
    }

    document.querySelectorAll('.perf-filter-btn').forEach((btn) => {
      const active = btn.dataset.perfFilter === state.perfFilter;
      btn.classList.toggle('btn-secondary', active);
      btn.classList.toggle('btn-ghost', !active);
    });

    const filtered = state.perfFilter === 'all'
      ? summary.evaluations
      : summary.evaluations.filter((ev) => ev.status === state.perfFilter);

    const list = $('perfList');
    if (filtered.length === 0) {
      list.innerHTML = summary.totalAiDraws === 0
        ? '<div class="empty-state"><p>Aucun tirage IA enregistré pour le moment.</p><p class="muted">Tirez des boules dans <strong>🎯 Générateur IA</strong> puis ajoutez le résultat officiel dans <strong>🗂️ Historique</strong> pour voir si elles ont marché.</p></div>'
        : '<div class="empty-state"><p>Aucun tirage dans cette catégorie.</p></div>';
      return;
    }

    list.innerHTML = filtered
      .map((ev) => {
        const it = ev.item;
        const cardCls = ev.status === 'win' ? 'is-win' : (ev.status === 'lose' ? 'is-lose' : '');
        const verdictBadge = ev.status === 'win'
          ? `<span class="chip">✅ A marché${ev.seriesLabel ? ` · ${escapeHtml(ev.seriesLabel)}` : ''}</span>`
          : ev.status === 'lose'
            ? '<span class="chip" style="border-color:rgba(239,68,68,.5);color:#fca5a5;background:rgba(239,68,68,.12);">❌ Échec</span>'
            : '<span class="chip" style="border-color:rgba(245,158,11,.45);color:#fcd34d;">⏳ En attente</span>';

        const officialHtml = ev.officialDraw
          ? `<div>
              <div class="muted" style="font-size:0.78rem;">Tirage officiel (${escapeHtml(ev.officialDraw.game)} · ${escapeHtml(ev.officialDraw.slot || '18h00')}) :</div>
              ${renderBallsHtml(ev.officialDraw.numbers, { hitNumbers: ev.matched, small: true })}
              ${Array.isArray(ev.officialDraw.secondNumbers) && ev.officialDraw.secondNumbers.length > 0
                ? `<div class="muted" style="font-size:0.72rem;">Double Chance :</div>${renderBallsHtml(ev.officialDraw.secondNumbers, { hitNumbers: ev.matched, small: true })}`
                : ''}
            </div>`
          : `<div><p class="muted" style="font-size:0.8rem;margin-top:0.5rem;">${escapeHtml(ev.statusText)}</p></div>`;

        return `
          <div class="perf-card ${cardCls}">
            <div class="history-top">
              <span><strong>${escapeHtml(formatFrDate(it.date))}</strong> · ${escapeHtml(it.game)} · ${escapeHtml(it.modeLabel)}</span>
              <div class="btn-group">
                ${verdictBadge}
                <button type="button" class="btn btn-ghost btn-sm" data-del-perf-ai="${escapeHtml(it.id)}" title="Annuler ce tirage IA">✕</button>
              </div>
            </div>
            <div class="perf-compare">
              <div>
                <div class="muted" style="font-size:0.78rem;">Vos boules IA :</div>
                ${renderBallsHtml(it.numbers, { bankerNumber: it.bankerNumber, hitNumbers: ev.matched, small: true })}
                ${ev.officialDraw ? `<div class="muted" style="font-size:0.78rem;">${escapeHtml(ev.statusText)}</div>` : ''}
              </div>
              ${officialHtml}
            </div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-del-perf-ai]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteSavedAiDrawById(btn.dataset.delPerfAi);
        showToast('Tirage IA annulé.');
      });
    });
  }

  function refreshAllViews() {
    updateGlobalBadges();
    renderHistory();
    renderPerformance();
    renderSyncStatus();
  }

  // ==================== ÉVÉNEMENTS ====================
  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        $(`tab-${btn.dataset.tab}`).classList.add('active');
      });
    });

    ['genMode', 'genStrategy', 'genCount', 'genStake'].forEach((id) => {
      $(id).addEventListener('input', syncGeneratorControls);
      $(id).addEventListener('change', syncGeneratorControls);
    });

    $('genGame').addEventListener('change', () => {
      renderCalendar();
      renderManualDayPicks();
    });

    $('btnGenerateOne').addEventListener('click', () => runGeneration(1));
    $('btnGenerateBatch').addEventListener('click', () => runGeneration(3));

    $('calPrevMonth').addEventListener('click', () => {
      state.calendarMonth -= 1;
      if (state.calendarMonth < 0) {
        state.calendarMonth = 11;
        state.calendarYear -= 1;
      }
      renderCalendar();
    });

    $('calNextMonth').addEventListener('click', () => {
      state.calendarMonth += 1;
      if (state.calendarMonth > 11) {
        state.calendarMonth = 0;
        state.calendarYear += 1;
      }
      renderCalendar();
    });

    $('btnCalToday').addEventListener('click', () => {
      selectDate(toLocalYmd(new Date()));
    });

    $('btnCalAllDays').addEventListener('click', () => {
      selectAllDays();
    });

    $('btnSavedScopeDay').addEventListener('click', () => {
      state.savedAiScope = 'day';
      renderSavedAiDraws();
    });

    $('btnSavedScopeAll').addEventListener('click', () => {
      state.savedAiScope = 'all';
      renderSavedAiDraws();
    });

    document.querySelectorAll('.perf-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.perfFilter = btn.dataset.perfFilter;
        renderPerformance();
      });
    });

    $('btnClearPendingAi').addEventListener('click', () => {
      const { kept, removedIds } = Engine.removePendingAiDraws(state.savedAiDraws, state.draws);
      const removedCount = state.savedAiDraws.length - kept.length;
      if (removedCount === 0) {
        showToast('Aucun tirage IA en attente à annuler.');
        return;
      }
      for (const id of removedIds) {
        recordDeletedId(id);
      }
      state.savedAiDraws = kept;
      saveAiDrawsStorage();
      renderCalendar();
      renderSavedAiDraws();
      renderPerformance();
      markPendingSync();
      showToast(`${removedCount} tirage(s) IA en attente annulé(s).`);
    });

    $('btnClearSavedAi').addEventListener('click', () => {
      if (state.savedAiScope === 'day' && state.selectedDate) {
        state.savedAiDraws.filter((x) => x.date === state.selectedDate).forEach((x) => recordDeletedId(x.id));
        state.savedAiDraws = state.savedAiDraws.filter((x) => x.date !== state.selectedDate);
        showToast(`Tirages IA du ${formatFrDate(state.selectedDate)} effacés.`);
      } else {
        state.savedAiDraws.forEach((x) => recordDeletedId(x.id));
        state.savedAiDraws = [];
        showToast('Tous les tirages IA enregistrés ont été effacés.');
      }
      saveAiDrawsStorage();
      renderCalendar();
      renderSavedAiDraws();
      renderPerformance();
      markPendingSync();
    });

    $('btnToggleManualGrid').addEventListener('click', () => {
      $('manualBallGrid').classList.toggle('hidden');
      renderManualDayPicks();
    });

    $('btnUseDayPicksInAi').addEventListener('click', () => {
      const key = getActiveDayKey();
      const picks = getDayPicksNumbers(key);
      if (picks.length === 0) {
        showToast('Choisissez d’abord des boules pour ce jour via la Grille 1–90.');
        return;
      }
      $('genInclude').value = picks.join(', ');
      showToast(`${picks.length} boule(s) placée(s) en numéros obligatoires !`);
    });

    $('btnClearDayPicks').addEventListener('click', () => {
      const key = getActiveDayKey();
      setDayPicksNumbers(key, []);
      renderManualDayPicks();
      showToast('Sélection du jour effacée.');
    });

    $('btnCopyLast').addEventListener('click', async () => {
      if (state.lastResults.length === 0) return;
      const text = state.lastResults
        .map((r, i) => `Prop #${i + 1} (${r.modeLabel}) : ${r.numbers.join(' - ')} [${r.betCost.totalCost} FCFA]`)
        .join('\n');
      try {
        await navigator.clipboard.writeText(text);
        showToast('Numéros copiés dans le presse-papiers !');
      } catch {
        showToast('Copie impossible : sélectionnez le texte manuellement.');
      }
    });

    // Chat IA
    $('chatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      submitChatPrompt($('chatInput').value);
    });

    document.querySelectorAll('.prompt-chip').forEach((chip) => {
      chip.addEventListener('click', () => submitChatPrompt(chip.dataset.prompt));
    });

    $('btnToggleApiSettings').addEventListener('click', () => {
      $('apiSettingsPanel').classList.toggle('hidden');
    });

    $('btnSaveApiKey').addEventListener('click', () => {
      const val = $('geminiApiKeyInput').value.trim();
      if (!val) return;
      localStorage.setItem(STORAGE_API_KEY, val);
      $('apiKeyStatus').textContent = 'Clé enregistrée localement. Mode Gemini activé en complément du moteur local.';
      showToast('Clé API Gemini enregistrée');
    });

    $('btnClearApiKey').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_API_KEY);
      $('geminiApiKeyInput').value = '';
      $('apiKeyStatus').textContent = 'Clé effacée. Mode 100 % hors-ligne actif.';
    });

    // Historique
    $('btnCancelEditDraw').addEventListener('click', resetDrawForm);

    $('addDrawForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const nums = parseNumberList($('drawNumbers').value);
      if (nums.length !== 5) {
        showToast('Veuillez saisir exactement 5 numéros distincts entre 1 et 90.');
        return;
      }
      const secondRaw = $('drawSecondNumbers').value.trim();
      let secondNumbers = null;
      if (secondRaw) {
        secondNumbers = parseNumberList(secondRaw);
        if (secondNumbers.length !== 5) {
          showToast('La 2e série Double Chance doit contenir exactement 5 numéros distincts (ou rester vide).');
          return;
        }
      }

      const bonusRaw = $('drawBonus').value ? Number($('drawBonus').value) : null;
      const bonus = bonusRaw && bonusRaw >= 1 && bonusRaw <= 90 && !nums.includes(bonusRaw) ? bonusRaw : null;

      const savedDate = $('drawDate').value;
      const savedGame = $('drawGame').value;

      if (state.editingDrawId) {
        const idx = state.draws.findIndex((d) => d.id === state.editingDrawId);
        if (idx !== -1) {
          const existing = state.draws[idx];
          state.draws[idx] = {
            ...existing,
            date: savedDate,
            game: savedGame,
            slot: $('drawSlot').value,
            numbers: nums,
            secondNumbers: secondNumbers || undefined,
            bonus,
            updatedAt: new Date().toISOString(),
            isDemo: false
          };
          if (!secondNumbers) delete state.draws[idx].secondNumbers;
        }
        saveDraws();
        resetDrawForm();
        refreshAllViews();
        markPendingSync();
        showToast('Tirage modifié et enregistré !');
        return;
      }

      state.draws.unshift({
        id: `draw-${Date.now()}`,
        date: savedDate,
        game: savedGame,
        slot: $('drawSlot').value,
        numbers: nums,
        ...(secondNumbers ? { secondNumbers } : {}),
        bonus,
        createdAt: new Date().toISOString(),
        isDemo: false
      });
      saveDraws();
      resetDrawForm();
      refreshAllViews();
      markPendingSync();

      // Feedback immédiat sur les tirages IA du même jour / jeu
      const dayEvaluations = Engine.evaluateAiDraws(
        state.savedAiDraws.filter((x) => x.date === savedDate),
        state.draws
      );
      if (dayEvaluations.verifiedCount > 0) {
        showToast(`Tirage enregistré ! Suivi IA : ${dayEvaluations.winCount} réussite(s), ${dayEvaluations.loseCount} échec(s) (${dayEvaluations.winRate}%).`);
      } else {
        showToast('Tirage ajouté à la base locale !');
      }
    });

    $('btnImportText').addEventListener('click', () => {
      const text = $('importTextArea').value;
      const parsed = Engine.parseImportedDraws(text);
      if (parsed.length === 0) {
        showToast('Aucun tirage valide détecté (5 numéros de 1 à 90 par ligne).');
        return;
      }
      state.draws = [...parsed, ...state.draws];
      saveDraws();
      $('importTextArea').value = '';
      refreshAllViews();
      markPendingSync();
      showToast(`${parsed.length} tirage(s) importé(s) avec succès !`);
    });

    $('importFileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const content = String(reader.result || '');
        let imported = [];
        if (file.name.endsWith('.json')) {
          try {
            const arr = JSON.parse(content);
            if (Array.isArray(arr)) {
              imported = arr
                .filter((d) => Array.isArray(d.numbers) && Engine.sanitizeNumbers(d.numbers).length >= 5)
                .map((d, i) => ({
                  id: d.id || `json-${Date.now()}-${i}`,
                  date: d.date || new Date().toISOString().slice(0, 10),
                  game: d.game || 'Loto LONATO',
                  slot: d.slot || '18h00',
                  numbers: Engine.sanitizeNumbers(d.numbers).slice(0, 5),
                  bonus: d.bonus || null,
                  isDemo: false
                }));
            }
          } catch {
            showToast('Fichier JSON invalide.');
            return;
          }
        } else {
          imported = Engine.parseImportedDraws(content);
        }

        if (imported.length === 0) {
          showToast('Aucun tirage valide trouvé dans le fichier.');
          return;
        }
        state.draws = [...imported, ...state.draws];
        saveDraws();
        refreshAllViews();
        markPendingSync();
        showToast(`${imported.length} tirage(s) importé(s) depuis ${file.name} !`);
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('btnExportCsv').addEventListener('click', () => {
      const header = 'date;jeu;heure;b1;b2;b3;b4;b5;bonus\n';
      const rows = Engine.sortDrawsDesc(state.draws)
        .map((d) => `${d.date};${d.game};${d.slot || '18h00'};${d.numbers.join(';')};${d.bonus || ''}`)
        .join('\n');
      downloadFile('lonato-historique.csv', header + rows, 'text/csv;charset=utf-8');
    });

    $('btnExportJson').addEventListener('click', () => {
      downloadFile('lonato-historique.json', JSON.stringify(state.draws, null, 2), 'application/json');
    });

    $('btnLoadDemo').addEventListener('click', () => {
      state.draws = [...DEMO_DRAWS];
      saveDraws();
      refreshAllViews();
      showToast('20 tirages de démonstration rechargés.');
    });

    $('btnClearHistory').addEventListener('click', () => {
      state.draws = [];
      saveDraws();
      refreshAllViews();
      showToast('Historique vidé. Vous pouvez saisir vos vrais tirages LONATO.');
    });

    // Synchronisation & Sauvegarde complète
    $('syncStatusBadge').addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      const syncBtn = document.querySelector('.nav-btn[data-tab="sync"]');
      if (syncBtn) syncBtn.classList.add('active');
      $('tab-sync').classList.add('active');
    });

    $('btnSyncConnect').addEventListener('click', () => {
      const token = $('syncTokenInput').value.trim();
      const gistId = $('syncGistIdInput').value.trim();
      if (!token) {
        showToast('Collez votre jeton GitHub (scope gist) avant de connecter.');
        return;
      }
      state.syncCfg.token = token;
      state.syncCfg.gistId = gistId;
      saveSyncCfg();
      runSync(true);
    });

    $('btnSyncNow').addEventListener('click', () => {
      const token = $('syncTokenInput').value.trim();
      if (token && token !== state.syncCfg.token) {
        state.syncCfg.token = token;
        saveSyncCfg();
      }
      runSync(true);
    });

    $('btnSyncDisconnect').addEventListener('click', () => {
      state.syncCfg = { token: '', gistId: '', lastSyncAt: null, pending: false };
      saveSyncCfg();
      $('syncTokenInput').value = '';
      $('syncGistIdInput').value = '';
      renderSyncStatus();
      showToast('Synchronisation GitHub déconnectée sur cet appareil.');
    });

    $('btnBackupExportAll').addEventListener('click', () => {
      const payload = buildSyncPayload();
      downloadFile(
        `lonato-ia-sauvegarde-${toLocalYmd(new Date())}.json`,
        JSON.stringify(payload, null, 2),
        'application/json'
      );
      showToast('Sauvegarde complète exportée !');
    });

    $('backupImportAllInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const incoming = JSON.parse(String(reader.result || '{}'));
          const merged = Engine.mergeSyncPayloads(buildSyncPayload(), incoming);
          applyMergedPayload(merged);
          markPendingSync();
          showToast('Sauvegarde fusionnée avec succès !');
        } catch {
          showToast('Fichier de sauvegarde JSON invalide.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    window.addEventListener('online', () => {
      renderSyncStatus();
      if (state.syncCfg.token) {
        runSync(false);
      }
    });

    window.addEventListener('offline', () => {
      renderSyncStatus();
    });
  }

  function init() {
    loadState();
    populateSelects();
    selectDate(state.selectedDate);
    syncGeneratorControls();
    bindEvents();
    refreshAllViews();

    if (state.syncCfg.token) {
      $('syncTokenInput').value = state.syncCfg.token;
    }
    if (state.syncCfg.gistId) {
      $('syncGistIdInput').value = state.syncCfg.gistId;
    }
    renderSyncStatus();
    if (state.syncCfg.token && navigator.onLine) {
      runSync(false);
    }

    const savedKey = localStorage.getItem(STORAGE_API_KEY);
    if (savedKey) {
      $('geminiApiKeyInput').value = savedKey;
      $('apiKeyStatus').textContent = 'Clé API Gemini active.';
    }

    appendChatMessage(
      'bot',
      'Bonjour ! Je suis **LotoMind TG**, votre assistant LONATO 5/90.\n\nDemandez-moi par exemple :\n• *"Tire-moi un Two Sure équilibré"*\n• *"Génère une permutation de 6 numéros chauds"*\n• *"Donne-moi un Banker avec le 42 et 4 supports"*\n• *"Quels sont les numéros en retard ?"*'
    );
  }

  document.addEventListener('DOMContentLoaded', init);
})();
