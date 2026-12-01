(function () {
  'use strict';

  const { LONATO_GAMES, DAYS_OF_WEEK, BET_MODES, STRATEGIES, DEMO_DRAWS } = window.LonatoData;
  const Engine = window.LonatoEngine;

  const STORAGE_DRAWS = 'lonato_ia_draws_v1';
  const STORAGE_TICKETS = 'lonato_ia_tickets_v1';
  const STORAGE_DAY_PICKS = 'lonato_ia_day_picks_v1';
  const STORAGE_API_KEY = 'lonato_ia_gemini_key';

  const state = {
    draws: [],
    tickets: [],
    dayPicks: {},
    selectedDay: String(new Date().getDay()),
    lastResults: [],
    verifyNumbers: null,
    selectedInspectBall: null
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
      state.draws = savedDraws ? JSON.parse(savedDraws) : [...DEMO_DRAWS];
    } catch {
      state.draws = [...DEMO_DRAWS];
    }

    try {
      const savedTickets = localStorage.getItem(STORAGE_TICKETS);
      state.tickets = savedTickets ? JSON.parse(savedTickets) : [];
    } catch {
      state.tickets = [];
    }

    try {
      const savedPicks = localStorage.getItem(STORAGE_DAY_PICKS);
      state.dayPicks = savedPicks ? JSON.parse(savedPicks) : {};
    } catch {
      state.dayPicks = {};
    }
  }

  function saveDraws() {
    localStorage.setItem(STORAGE_DRAWS, JSON.stringify(state.draws));
  }

  function saveTickets() {
    localStorage.setItem(STORAGE_TICKETS, JSON.stringify(state.tickets));
  }

  function saveDayPicks() {
    localStorage.setItem(STORAGE_DAY_PICKS, JSON.stringify(state.dayPicks));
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

    $('ticketsCountBadge').textContent = String(state.tickets.length);
    $('ticketsTotalCount').textContent = String(state.tickets.length);
    $('historyCount').textContent = String(total);
  }

  function populateSelects() {
    const genGame = $('genGame');
    const drawGame = $('drawGame');
    const statsGame = $('statsGameFilter');

    genGame.innerHTML = `<option value="all">Tous les tirages LONATO (5/90)</option>` +
      LONATO_GAMES.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)} (${escapeHtml(g.schedule)})</option>`).join('');

    drawGame.innerHTML = LONATO_GAMES.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join('');

    statsGame.innerHTML = `<option value="all">Tous les jeux</option>` +
      LONATO_GAMES.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join('');

    const statsDay = $('statsDayFilter');
    statsDay.innerHTML = `<option value="all">Tous les jours</option>` +
      DAYS_OF_WEEK.map((d) => `<option value="${d.dayIndex}">${escapeHtml(d.name)} (${escapeHtml(d.defaultGame)})</option>`).join('');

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

  function renderDaySelector() {
    const container = $('daySelector');
    const todayIdx = String(new Date().getDay());

    const pills = [
      `<button type="button" class="day-pill ${state.selectedDay === 'all' ? 'active' : ''}" data-day="all">Tous<small>5/90</small></button>`,
      ...DAYS_OF_WEEK.map((d) => {
        const isActive = String(d.dayIndex) === String(state.selectedDay);
        const isToday = String(d.dayIndex) === todayIdx;
        const shortGame = d.defaultGame.replace('Loto ', '');
        return `<button type="button" class="day-pill ${isActive ? 'active' : ''} ${isToday ? 'is-today' : ''}" data-day="${d.dayIndex}" title="${escapeHtml(d.name)} · ${escapeHtml(d.defaultGame)}">${escapeHtml(d.short)}<small>${escapeHtml(shortGame)}</small></button>`;
      })
    ];
    container.innerHTML = pills.join('');

    const info = getActiveDayInfo();
    $('selectedDayInfo').textContent = info ? `${info.name} · ${info.defaultGame}` : 'Tous les jours';

    container.querySelectorAll('[data-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectDay(btn.dataset.day);
      });
    });
  }

  function selectDay(dayVal) {
    state.selectedDay = String(dayVal);
    const info = getActiveDayInfo();
    if (info) {
      $('genGame').value = info.defaultGame;
      $('optFilterByDay').checked = true;
    } else {
      $('genGame').value = 'all';
      $('optFilterByDay').checked = false;
    }
    renderDaySelector();
    renderManualDayPicks();
  }

  function renderManualDayPicks() {
    const key = getActiveDayKey();
    const info = getActiveDayInfo();
    const picks = Engine.sanitizeNumbers(state.dayPicks[key] || []);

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
          const cur = new Set(Engine.sanitizeNumbers(state.dayPicks[key] || []));
          if (cur.has(num)) cur.delete(num);
          else cur.add(num);
          state.dayPicks[key] = Array.from(cur).sort((a, b) => a - b);
          saveDayPicks();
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

  function runGeneration(countProposals) {
    const cfg = buildGeneratorConfig();
    const results = [];
    for (let i = 0; i < countProposals; i++) {
      results.push(Engine.generateSelection(state.draws, cfg));
    }
    state.lastResults = results;
    renderGeneratorResults();
  }

  function saveResultAsTicket(selection) {
    const ticket = {
      id: `tkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString(),
      game: selection.game,
      modeId: selection.modeId,
      modeLabel: selection.modeLabel,
      numbers: selection.numbers,
      bankerNumber: selection.bankerNumber,
      betCost: selection.betCost
    };
    state.tickets.unshift(ticket);
    saveTickets();
    updateGlobalBadges();
    renderTickets();
    showToast('Ticket enregistré dans "Mes Tickets" !');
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
              <button class="btn btn-secondary btn-sm" data-save-idx="${idx}">🎟️ Enregistrer ce ticket</button>
            </div>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('[data-save-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = state.lastResults[Number(btn.dataset.saveIdx)];
        if (item) saveResultAsTicket(item);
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
      const saveBtn = document.createElement('button');
      saveBtn.className = 'btn btn-secondary btn-sm';
      saveBtn.textContent = '🎟️ Enregistrer ce ticket';
      saveBtn.addEventListener('click', () => saveResultAsTicket(selection));
      wrap.appendChild(saveBtn);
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
      unitStake: Number($('genStake').value) || 100
    });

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

  // ==================== STATISTIQUES ====================
  function renderStatistics() {
    const gameFilter = $('statsGameFilter').value || 'all';
    const dayFilter = $('statsDayFilter').value || 'all';
    const stats = Engine.computeStatistics(state.draws, gameFilter, dayFilter);

    const dayInfo = DAYS_OF_WEEK.find((d) => String(d.dayIndex) === String(dayFilter));
    const scopeParts = [
      dayInfo ? dayInfo.name : 'tous les jours',
      gameFilter === 'all' ? 'tous les jeux' : gameFilter
    ];

    $('statsSubtitle').textContent = stats.totalDraws > 0
      ? `Analyse calculée sur ${stats.totalDraws} tirage(s) (${scopeParts.join(' · ')})`
      : `Aucun tirage disponible pour ce filtre (${scopeParts.join(' · ')}).`;

    const evenPct = Math.round(stats.evenRatio * 100);
    $('statsKpis').innerHTML = `
      <div class="kpi-box"><div class="kpi-label">Tirages analysés</div><div class="kpi-value">${stats.totalDraws}</div></div>
      <div class="kpi-box"><div class="kpi-label">Somme moyenne (5 boules)</div><div class="kpi-value">${stats.avgDrawSum}</div></div>
      <div class="kpi-box"><div class="kpi-label">Parité Pairs / Impairs</div><div class="kpi-value">${evenPct}% / ${100 - evenPct}%</div></div>
      <div class="kpi-box"><div class="kpi-label">N° le plus chaud</div><div class="kpi-value">${stats.totalDraws > 0 ? `#${stats.hotTop[0].number} (${stats.hotTop[0].count}×)` : '—'}</div></div>
    `;

    const grid = $('heatmapGrid');
    grid.innerHTML = stats.ballStats
      .map((b) => {
        const heat = b.weightedScore;
        let bg = 'rgba(56, 189, 248, 0.14)';
        let border = 'rgba(56, 189, 248, 0.35)';
        if (heat >= 0.65) {
          bg = 'rgba(239, 68, 68, 0.25)';
          border = 'rgba(239, 68, 68, 0.6)';
        } else if (heat >= 0.33) {
          bg = 'rgba(245, 158, 11, 0.2)';
          border = 'rgba(245, 158, 11, 0.48)';
        }
        return `<button class="heat-cell" data-ball="${b.number}" style="background:${bg};border-color:${border};">
          <span class="heat-num">${b.number}</span>
          <span class="heat-cnt">${b.count}×</span>
        </button>`;
      })
      .join('');

    grid.querySelectorAll('[data-ball]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.ball);
        const stat = stats.ballStats[num - 1];
        renderBallInspector(stat);
      });
    });

    $('hotList').innerHTML = stats.hotTop.slice(0, 10)
      .map((b, i) => `<div class="rank-row"><span>${i + 1}. Boule <strong>#${b.number}</strong></span><span>${b.count} sortie(s) · ${b.rate}%</span></div>`)
      .join('');

    $('coldList').innerHTML = stats.coldTop.slice(0, 10)
      .map((b, i) => `<div class="rank-row"><span>${i + 1}. Boule <strong>#${b.number}</strong></span><span>Écart : ${b.gap} tirage(s)</span></div>`)
      .join('');

    $('pairsList').innerHTML = stats.topPairs.length
      ? stats.topPairs.slice(0, 10)
          .map((p, i) => `<div class="rank-row"><span>${i + 1}. <strong>${p.a} &amp; ${p.b}</strong></span><span>${p.count} fois ensemble</span></div>`)
          .join('')
      : '<p class="muted">Pas encore assez de tirages.</p>';

    const maxDecade = Math.max(1, ...stats.decadeCounts);
    $('decadesBars').innerHTML = stats.decadeCounts
      .map((cnt, idx) => {
        const pct = Math.round((cnt / maxDecade) * 100);
        const label = `${idx * 10 + 1}-${idx * 10 + 10}`;
        return `<div class="decade-col">
          <span>${cnt}</span>
          <div class="decade-bar-wrap"><div class="decade-bar-fill" style="height:${pct}%"></div></div>
          <span class="muted">${label}</span>
        </div>`;
      })
      .join('');
  }

  function renderBallInspector(stat) {
    const box = $('ballInspector');
    box.classList.remove('hidden');
    box.innerHTML = `
      <div>
        <strong>Boule #${stat.number}</strong> · Sorties : <strong>${stat.count}</strong> (${stat.rate}%) · Écart actuel : <strong>${stat.gap}</strong> tirage(s) · Dernière sortie : ${stat.lastSeenDate || 'Jamais dans la base'}
      </div>
      <div class="btn-group">
        <button id="btnPinBall" class="btn btn-secondary btn-sm">+ Obligatoire / Banker</button>
        <button id="btnExclBall" class="btn btn-danger-ghost btn-sm">− Exclure</button>
      </div>
    `;

    $('btnPinBall').addEventListener('click', () => {
      const cur = parseNumberList($('genInclude').value);
      if (!cur.includes(stat.number)) cur.push(stat.number);
      $('genInclude').value = cur.join(', ');
      showToast(`Boule #${stat.number} ajoutée aux numéros obligatoires`);
    });

    $('btnExclBall').addEventListener('click', () => {
      const cur = parseNumberList($('genExclude').value);
      if (!cur.includes(stat.number)) cur.push(stat.number);
      $('genExclude').value = cur.join(', ');
      showToast(`Boule #${stat.number} ajoutée aux exclusions`);
    });
  }

  // ==================== HISTORIQUE ====================
  function renderHistory() {
    const sorted = Engine.sortDrawsDesc(state.draws);
    const list = $('historyList');
    const verifySelect = $('verifyDrawSelect');

    if (sorted.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>Aucun tirage enregistré. Ajoutez vos tirages officiels LONATO à gauche.</p></div>';
      verifySelect.innerHTML = '<option value="">Aucun tirage disponible</option>';
      return;
    }

    list.innerHTML = sorted
      .map((d) => {
        const tag = d.isDemo ? '<span class="chip" style="border-color:rgba(245,158,11,.45);color:#fcd34d;">Démo</span>' : '';
        const bonus = d.bonus ? `<span class="muted">Bonus : <strong>${d.bonus}</strong></span>` : '';
        return `
          <div class="history-row">
            <div class="history-top">
              <span><strong>${escapeHtml(d.game)}</strong> · ${escapeHtml(d.date)} (${escapeHtml(d.slot || '18h00')}) ${tag}</span>
              <button class="btn btn-ghost btn-sm" data-del-draw="${escapeHtml(d.id)}" title="Supprimer">✕</button>
            </div>
            ${renderBallsHtml(d.numbers, { small: true })}
            ${bonus}
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-del-draw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draws = state.draws.filter((d) => d.id !== btn.dataset.delDraw);
        saveDraws();
        refreshAllViews();
      });
    });

    verifySelect.innerHTML = `<option value="">-- Sélectionner un tirage --</option>` +
      sorted.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.date)} · ${escapeHtml(d.game)} (${d.numbers.join('-')})</option>`).join('');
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

  // ==================== TICKETS & VÉRIFICATEUR ====================
  function renderTickets() {
    const list = $('ticketsList');
    if (state.tickets.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>Aucun ticket enregistré. Générez une sélection et cliquez sur "Enregistrer ce ticket".</p></div>';
      return;
    }

    list.innerHTML = state.tickets
      .map((t) => {
        let verificationHtml = '';
        let hitNumbers = [];
        if (state.verifyNumbers && state.verifyNumbers.length >= 5) {
          const check = Engine.verifyTicket(t, state.verifyNumbers);
          hitNumbers = check.matched;
          verificationHtml = `<div class="ticket-status ${check.won ? 'win' : 'lose'}">${check.won ? '✅ ' : '❌ '}${escapeHtml(check.statusText)}</div>`;
        }

        return `
          <div class="ticket-row">
            <div class="history-top">
              <span><strong>${escapeHtml(t.modeLabel)}</strong> · ${escapeHtml(t.game)}</span>
              <button class="btn btn-ghost btn-sm" data-del-ticket="${escapeHtml(t.id)}">✕</button>
            </div>
            <div class="muted" style="font-size:0.78rem;">Mise : ${t.betCost.totalCost.toLocaleString('fr-FR')} FCFA · ${new Date(t.createdAt).toLocaleString('fr-FR')}</div>
            ${renderBallsHtml(t.numbers, { bankerNumber: t.bankerNumber, hitNumbers, small: true })}
            ${verificationHtml}
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-del-ticket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tickets = state.tickets.filter((t) => t.id !== btn.dataset.delTicket);
        saveTickets();
        updateGlobalBadges();
        renderTickets();
      });
    });
  }

  function refreshAllViews() {
    updateGlobalBadges();
    renderStatistics();
    renderHistory();
    renderTickets();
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

    $('btnGenerateOne').addEventListener('click', () => runGeneration(1));
    $('btnGenerateBatch').addEventListener('click', () => runGeneration(3));

    $('btnToggleManualGrid').addEventListener('click', () => {
      $('manualBallGrid').classList.toggle('hidden');
      renderManualDayPicks();
    });

    $('btnUseDayPicksInAi').addEventListener('click', () => {
      const key = getActiveDayKey();
      const picks = Engine.sanitizeNumbers(state.dayPicks[key] || []);
      if (picks.length === 0) {
        showToast('Choisissez d’abord des boules pour ce jour via la Grille 1–90.');
        return;
      }
      $('genInclude').value = picks.join(', ');
      showToast(`${picks.length} boule(s) placée(s) en numéros obligatoires !`);
    });

    $('btnSaveDayPicksTicket').addEventListener('click', () => {
      const key = getActiveDayKey();
      const picks = Engine.sanitizeNumbers(state.dayPicks[key] || []);
      if (picks.length === 0) {
        showToast('Choisissez d’abord vos boules pour ce jour.');
        return;
      }
      const modeId = $('genMode').value;
      const mode = BET_MODES[modeId];
      if (picks.length < mode.minNumbers || picks.length > mode.maxNumbers) {
        showToast(`Le mode ${mode.shortLabel} demande entre ${mode.minNumbers} et ${mode.maxNumbers} boule(s) (vous en avez ${picks.length}).`);
        return;
      }
      const info = getActiveDayInfo();
      const unitStake = Number($('genStake').value) || 100;
      const betCost = Engine.computeBetCost(modeId, picks.length, unitStake);
      saveResultAsTicket({
        game: info ? `${info.name} (${info.defaultGame})` : $('genGame').value,
        modeId,
        modeLabel: `${mode.label} · Choix manuel`,
        numbers: picks,
        bankerNumber: modeId === 'banker' ? picks[0] : null,
        betCost
      });
    });

    $('btnClearDayPicks').addEventListener('click', () => {
      const key = getActiveDayKey();
      delete state.dayPicks[key];
      saveDayPicks();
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

    // Stats filtre
    $('statsGameFilter').addEventListener('change', renderStatistics);
    $('statsDayFilter').addEventListener('change', renderStatistics);

    // Historique
    $('addDrawForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const nums = parseNumberList($('drawNumbers').value);
      if (nums.length !== 5) {
        showToast('Veuillez saisir exactement 5 numéros distincts entre 1 et 90.');
        return;
      }
      const bonusRaw = $('drawBonus').value ? Number($('drawBonus').value) : null;
      const bonus = bonusRaw && bonusRaw >= 1 && bonusRaw <= 90 && !nums.includes(bonusRaw) ? bonusRaw : null;

      state.draws.unshift({
        id: `draw-${Date.now()}`,
        date: $('drawDate').value,
        game: $('drawGame').value,
        slot: $('drawSlot').value,
        numbers: nums,
        bonus,
        isDemo: false
      });
      saveDraws();
      $('drawNumbers').value = '';
      $('drawBonus').value = '';
      refreshAllViews();
      showToast('Tirage ajouté à la base locale !');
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

    // Vérificateur
    $('verifyDrawSelect').addEventListener('change', (e) => {
      const draw = state.draws.find((d) => d.id === e.target.value);
      if (draw) {
        $('verifyManualNumbers').value = draw.numbers.join(' ');
        runVerification(draw.numbers);
      }
    });

    $('btnRunVerify').addEventListener('click', () => {
      const nums = parseNumberList($('verifyManualNumbers').value);
      if (nums.length !== 5) {
        showToast('Saisissez 5 numéros officiels (1 à 90) pour vérifier.');
        return;
      }
      runVerification(nums);
    });

    $('btnClearTickets').addEventListener('click', () => {
      state.tickets = [];
      saveTickets();
      updateGlobalBadges();
      renderTickets();
      showToast('Liste des tickets vidée.');
    });
  }

  function runVerification(officialNumbers) {
    state.verifyNumbers = officialNumbers;
    const banner = $('verifyBanner');
    banner.classList.remove('hidden');
    banner.innerHTML = `Tirage vérifié : <strong>${officialNumbers.join(' - ')}</strong>`;
    renderTickets();
  }

  function init() {
    loadState();
    populateSelects();
    selectDay(state.selectedDay);
    syncGeneratorControls();
    bindEvents();
    refreshAllViews();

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
