// Zabbix NOC Alerter - Popup

const SEV = { 5: ['DIS', 'dis'], 4: ['HIGH', 'high'], 3: ['AVG', 'avg'], 2: ['WARN', 'warn'], 1: ['INFO', 'info'], 0: ['NC', 'info'] };
const MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000; // janelas do "ha quanto tempo"
let cfg = {};
let lang = 'pt';
let allProblems = []; // lista completa do ultimo status (base pro filtro client-side)
let sevFilter = null;  // filtro por severidade ao clicar numa stat (null | 5 | 4 | 3 | 2 | 'info')
const RENDER_CAP = 300; // teto de linhas desenhadas na lista JA filtrada/ordenada (performance do DOM)
const VIEW_KEY = 'popupView'; // filtro/ordenacao/agrupamento lembrados entre aberturas do popup

// le a ultima visao salva (filtro de texto, severidade, ordenacao, agrupamento) e chama cb com ela
function loadView(cb) {
  chrome.storage.local.get([VIEW_KEY], (r) => cb((r && r[VIEW_KEY]) || {}));
}
function saveView() {
  chrome.storage.local.set({ [VIEW_KEY]: {
    filterText: document.getElementById('filterBox').value || '',
    sevFilter,
    sortBy: document.getElementById('sortBy').value,
    groupBy: document.getElementById('groupBy').value,
  } });
}

document.addEventListener('DOMContentLoaded', () => {
  lang = resolveLang(); applyI18n(lang); // idioma na hora: global + estaticos juntos (sem mistura PT/EN)
  const pv = document.getElementById('popVer');
  if (pv) pv.textContent = 'v' + chrome.runtime.getManifest().version;
  document.getElementById('settingsBtn').addEventListener('click', () => chrome.runtime.openOptionsPage());
  document.getElementById('refreshBtn').addEventListener('click', () => {
    setStatusText(t('checking', lang));
    chrome.runtime.sendMessage({ action: 'pollNow' }, () => load());
  });
  document.getElementById('muteBtn').addEventListener('click', toggleMute);
  const fb = document.getElementById('filterBox');
  fb.addEventListener('input', () => { applyFilter(); saveView(); });
  fb.addEventListener('keydown', (e) => { if (e.key === 'Escape') { fb.value = ''; applyFilter(); saveView(); } });
  document.querySelectorAll('.stats-row .stat').forEach(s => s.addEventListener('click', () => {
    const v = s.dataset.sev === 'info' ? 'info' : Number(s.dataset.sev);
    sevFilter = (sevFilter === v) ? null : v; // clica de novo = limpa
    applyFilter(); saveView();
  }));
  document.getElementById('sortBy').addEventListener('change', () => { applyFilter(); saveView(); });
  document.getElementById('groupBy').addEventListener('change', () => { applyFilter(); saveView(); });
  loadView((view) => {
    if (view.filterText) fb.value = view.filterText;
    if (view.sortBy) document.getElementById('sortBy').value = view.sortBy;
    if (view.groupBy) document.getElementById('groupBy').value = view.groupBy;
    if (view.sevFilter !== undefined && view.sevFilter !== null) sevFilter = view.sevFilter;
    load();
  });
});

function load() {
  chrome.runtime.sendMessage({ action: 'getConfig' }, (r) => {
    cfg = r?.config || {};
    disp = displayOpts(cfg);
    applyDisplay();
    lang = resolveLang(cfg.lang);
    applyI18n(lang);
    renderMute();
    chrome.runtime.sendMessage({ action: 'getStatus' }, (s) => {
      // estado do mudo vem do background ja avaliado (mudo com tempo vencido = nao mutado)
      if (s && s.muted !== undefined) { cfg.muted = !!s.muted; cfg.mutedUntil = Number(s.mutedUntil) || 0; renderMute(); }
      render(s?.status || {});
      // status vencido (navegador recem-aberto, service worker dormiu, 1o poll falhou):
      // re-consulta sozinho em vez de esperar o usuario clicar em "checar agora".
      const ts = s?.status?.ts || 0;
      const staleMs = Math.max(5, Number(cfg.pollInterval) || 15) * 2 * 1000;
      if (Date.now() - ts > staleMs) {
        chrome.runtime.sendMessage({ action: 'pollNow' }, (r) => { if (r?.status) render(r.status); });
      }
    });
  });
}

// Mudo: ja mutado -> um clique reativa; senao abre os presets (15 min / 1 h / 4 h / fim do turno /
// ate reativar). Mudo esquecido "pra sempre" e como um NOC fica mudo o fim de semana inteiro.
function toggleMute() {
  const menu = document.getElementById('muteMenu');
  if (cfg.muted) { setMuted({ muted: false }); return; }
  if (menu.style.display !== 'none') { menu.style.display = 'none'; return; }
  const opts = [[15, '15 min'], [60, '1 h'], [240, '4 h']];
  const draw = (shiftTs) => {
    menu.innerHTML = `<span class="mute-label">${esc(t('mute_for', lang))}</span>`
      + opts.map(([m, l]) => `<button class="muteopt" data-min="${m}">${l}</button>`).join('')
      + (shiftTs ? `<button class="muteopt" data-until="${shiftTs}">${esc(t('mute_shift', lang).replace('{t}', hhmm(shiftTs)))}</button>` : '')
      + `<button class="muteopt" data-forever="1">${esc(t('mute_forever', lang))}</button>`
      + `<button class="mutex" title="${esc(t('cancel', lang))}">&#x2715;</button>`;
    menu.querySelectorAll('.muteopt').forEach(b => b.addEventListener('click', () => {
      menu.style.display = 'none';
      if (b.dataset.min) setMuted({ muted: true, minutes: Number(b.dataset.min) });
      else if (b.dataset.until) setMuted({ muted: true, untilTs: Number(b.dataset.until) });
      else setMuted({ muted: true });
    }));
    menu.querySelector('.mutex').addEventListener('click', () => { menu.style.display = 'none'; });
  };
  draw(null);
  menu.style.display = '';
  // "fim do turno" so aparece se o work_period do servidor for legivel e agora estiver dentro dele
  chrome.runtime.sendMessage({ action: 'getShiftEnd' }, (r) => { if (r?.untilTs && menu.style.display !== 'none') draw(r.untilTs); });
}

function setMuted(msg) {
  chrome.runtime.sendMessage({ action: 'setMuted', ...msg }, (r) => {
    cfg.muted = !!r?.muted; cfg.mutedUntil = Number(r?.mutedUntil) || 0; renderMute();
  });
}

function hhmm(ts) { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

// tempo restante, curto: 42m, 1h 20m
function fmtLeft(ms) {
  const m = Math.max(1, Math.ceil(ms / MIN_MS));
  return m < 60 ? m + 'm' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
}

function renderMute() {
  const b = document.getElementById('muteBtn');
  b.innerHTML = `<span aria-hidden="true">${cfg.muted ? '&#x1f507;' : '&#x1f50a;'}</span>`;
  b.title = cfg.muted ? t('t_unmute', lang) : t('t_mute', lang);
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-pressed', String(!!cfg.muted)); // estado on/off pra leitor de tela
  b.classList.toggle('muted', !!cfg.muted);
  // silencio tem que ser explicavel: faixa dizendo ate quando, senao vira "bug, parou de alertar"
  const info = document.getElementById('muteInfo');
  if (!cfg.muted) { info.style.display = 'none'; return; }
  const until = Number(cfg.mutedUntil) || 0;
  info.textContent = '\u{1f507} ' + (until > Date.now()
    ? t('muted_left', lang).replace('{t}', fmtLeft(until - Date.now())).replace('{h}', hhmm(until))
    : t('muted_forever', lang));
  info.style.display = '';
}
// contagem do mudo andando enquanto o popup fica aberto
setInterval(() => { if (cfg.muted && cfg.mutedUntil) { if (Date.now() >= cfg.mutedUntil) load(); else renderMute(); } }, 30000);

function setStatusText(txt) { document.getElementById('statusBar').textContent = txt; }

function render(st) {
  const bar = document.getElementById('statusBar');
  bar.className = 'status-bar';
  const fr = document.getElementById('filterRow');
  const note = document.getElementById('truncNote');
  if (!st || st.state === 'unconfigured') {
    bar.classList.add('warn'); bar.textContent = t('cfg_url', lang);
    setCounts({}); fr.style.display = 'none'; note.style.display = 'none'; renderEmptyState(); return;
  }
  if (st.state === 'no-session') {
    bar.classList.add('warn'); bar.textContent = t('no_session', lang);
    setCounts({}); fr.style.display = 'none'; note.style.display = 'none'; renderEmptyState(); return;
  }
  if (st.state === 'error') {
    bar.classList.add('err'); bar.textContent = t('err', lang) + ': ' + (st.error || '?');
    setCounts({}); fr.style.display = 'none'; note.style.display = 'none'; allProblems = []; renderList([]); return;
  }
  // ok - multi-instance status. O agregado e sempre 'ok', entao a falha POR instancia (sem sessao,
  // erro, backoff) tem que aparecer aqui: senao a lista mostra o ultimo estado conhecido como se
  // estivesse tudo bem e um Zabbix que a extensao parou de enxergar parece um Zabbix quieto.
  const failing = Object.values(st.instStatus || {}).filter(s => s && s.label && s.state && s.state !== 'ok');
  bar.classList.add(!failing.length ? 'ok' : (failing.some(e => e.state === 'error') ? 'err' : 'warn'));
  const instInfo = buildInstInfo(st.instStatus);
  // "Alertar so no horario de trabalho" ligado mas settings.get comecou a falhar: o fail-open
  // continua alertando normalmente, mas o usuario precisa saber que a opcao parou de filtrar
  // (hardening do IDEAS.md - antes isso era invisivel fora da tela de Opcoes).
  const wtNote = st.workingTimeError ? ' - ' + t('working_time_broken', lang) : '';
  bar.textContent = `${st.total} ${t('active', lang)} ${instInfo}${wtNote} - ${ago(st.ts)}`;
  setCounts(st.bySev || {});
  allProblems = st.problems || [];
  fr.style.display = allProblems.length ? '' : 'none'; // so mostra o filtro quando ha o que filtrar
  applyFilter();
}

// filtro client-side por host OU nome do problema (instantaneo, sem novo poll)
function applyFilter() {
  const term = (document.getElementById('filterBox').value || '').trim().toLowerCase();
  let list = allProblems;
  if (sevFilter !== null) list = list.filter(p => sevFilter === 'info' ? Number(p.severity) <= 1 : Number(p.severity) === sevFilter);
  // o texto casa host, nome e as tags ("service:web"), entao clicar num chip de tag e so preencher o filtro
  if (term) list = list.filter(p => ((p.host || '') + ' ' + (p.name || '') + ' ' + tagText(p)).toLowerCase().includes(term));
  // destaca a stat de severidade ativa
  document.querySelectorAll('.stats-row .stat').forEach(s => {
    const v = s.dataset.sev === 'info' ? 'info' : Number(s.dataset.sev);
    s.classList.toggle('active', sevFilter === v);
  });
  // ordenacao: severidade (padrao), idade (mais antigos primeiro) ou host (A-Z)
  const sortBy = document.getElementById('sortBy').value;
  list = list.slice().sort((a, b) =>
    sortBy === 'host' ? ((a.host || '').localeCompare(b.host || '') || Number(b.severity) - Number(a.severity))
    : sortBy === 'age' ? (Number(a.clock) - Number(b.clock))
    : sortBy === 'newest' ? (Number(b.clock) - Number(a.clock))
    : (Number(b.severity) - Number(a.severity) || Number(b.clock) - Number(a.clock)));
  // corte de renderizacao aplicado DEPOIS do filtro/ordenacao, nunca antes: assim a contagem por
  // severidade (stats-row) e o resultado do filtro clicado sempre batem com o que a lista mostra.
  const totalMatched = list.length;
  const truncated = totalMatched > RENDER_CAP;
  const note = document.getElementById('truncNote');
  if (truncated) {
    note.textContent = t('showing_of', lang).replace('{n}', RENDER_CAP).replace('{total}', totalMatched);
    note.style.display = '';
    list = list.slice(0, RENDER_CAP);
  } else {
    note.style.display = 'none';
  }
  renderList(list, !!term || sevFilter !== null, document.getElementById('groupBy').value);
}

// tags como texto "tag:valor" (o formato do filtro; o chip pode mostrar menos, ver tagChipText)
function tagLabel(tg) { return tg.value ? tg.tag + ':' + tg.value : tg.tag; }
function tagText(p) { return (p.tags || []).map(tagLabel).join(' '); }

// Opcoes de exibicao do config, normalizadas: ausente ou invalido = o visual de antes.
function displayOpts(c) {
  c = c || {};
  const n = (c.showTags == null || c.showTags === '') ? 3 : Number(c.showTags);
  return {
    showTags: [0, 1, 2, 3].includes(n) ? n : 3,
    tagNameFormat: ['full', 'short', 'none'].includes(c.tagNameFormat) ? c.tagNameFormat : 'full',
    tagPriority: String(c.tagPriority || '').split(/[,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean),
    opdataMode: ['none', 'separate', 'name'].includes(c.opdataMode) ? c.opdataMode : 'separate',
    showAckMsg: c.showAckMsg !== false,
    showRowActions: c.showRowActions !== false,
    showSevCounts: c.showSevCounts !== false,
    compactRows: c.compactRows === true,
  };
}
let disp = displayOpts({});

// partes fixas do popup que dependem da exibicao (a barra de contadores por severidade)
function applyDisplay() {
  const sr = document.querySelector('.stats-row');
  if (sr) sr.style.display = disp.showSevCounts ? '' : 'none';
  // a barra e tambem o filtro por severidade: escondida, um filtro salvo nao teria como ser
  // desfeito e a lista ficaria filtrada sem o usuario ver por que. Limpa (e salva: religar a barra
  // depois nao pode ressuscitar o filtro antigo).
  if (!disp.showSevCounts && sevFilter !== null) { sevFilter = null; saveView(); }
}

// tags na ordem de exibicao: as da prioridade primeiro (na ordem da lista), o resto na ordem do Zabbix
function orderTags(tags, priority) {
  if (!priority.length) return tags.slice();
  const rank = (tg) => { const i = priority.indexOf(String(tg.tag || '').toLowerCase()); return i < 0 ? priority.length : i; };
  return tags.map((tg, i) => ({ tg, i })).sort((a, b) => rank(a.tg) - rank(b.tg) || a.i - b.i).map(x => x.tg);
}
// texto do chip conforme "Nome da tag" (igual ao Zabbix): completo, abreviado (3 letras) ou so o valor.
// Tag sem valor mostra sempre o nome: e tudo o que ela tem.
function tagChipText(tg, fmt) {
  if (!tg.value) return tg.tag;
  if (fmt === 'none') return tg.value;
  if (fmt === 'short') return Array.from(String(tg.tag)).slice(0, 3).join('') + ':' + tg.value;
  return tg.tag + ':' + tg.value;
}
function tagRowHtml(p) {
  const tags = p.tags || [];
  if (!tags.length || !disp.showTags || disp.compactRows) return '';
  const ordered = orderTags(tags, disp.tagPriority);
  const shown = ordered.slice(0, disp.showTags), rest = ordered.slice(disp.showTags);
  // data-tag sempre "tag:valor" completo: o clique filtra igual, mostre o chip o que mostrar
  return `<div class="tagrow">${shown.map(tg => `<button class="tagchip" data-tag="${esc(tagLabel(tg))}" title="${esc(tagLabel(tg) + ' - ' + t('tag_filter', lang))}">${esc(tagChipText(tg, disp.tagNameFormat))}</button>`).join('')}${rest.length ? `<span class="tagmore" title="${esc(rest.map(tagLabel).join(', '))}">+${rest.length}</span>` : ''}</div>`;
}

function buildInstInfo(instStatus) {
  if (!instStatus) return '';
  const entries = Object.values(instStatus).filter(s => s && s.label);
  // trigger.get falhou nesta instancia: os hosts sumiram das linhas sem aviso nenhum, entao
  // avisa aqui em vez de deixar parecendo um bug do Zabbix (hardening do IDEAS.md).
  const degraded = entries.filter(e => e.degraded);
  const degradedNote = degraded.length
    ? ' - ' + t('degraded_hosts', lang) + (entries.length > 1 ? ' (' + degraded.map(e => e.label).join(', ') + ')' : '')
    : '';
  if (entries.length <= 1) {
    const e = entries[0];
    if (!e) return '';
    const fail = e.state === 'no-session' ? ' - ' + t('no_session', lang)
      : (e.state === 'error' ? ' - ' + t('err', lang) + ': ' + (e.error || '?') : '');
    return `(${t('via_' + (e.via || 'session'), lang)})${fail}${degradedNote}`;
  }
  // multi: quantas OK + QUAL caiu e por que (antes "2/3 OK" deixava a falha anonima)
  const ok = entries.filter(e => e.state === 'ok').length;
  const failed = entries.filter(e => e.state && e.state !== 'ok')
    .map(e => e.label + ': ' + (e.state === 'no-session' ? t('inst_nosess', lang) : String(e.error || t('err', lang)).slice(0, 60)));
  return `(${ok}/${entries.length} OK)${failed.length ? ' - ' + failed.join('; ') : ''}${degradedNote}`;
}

// Estado vazio acionavel (sem URL / sem sessao): botao primario que abre as Opcoes.
function renderEmptyState() {
  const el = document.getElementById('list');
  el.innerHTML = `<div class="empty"><button class="open-btn" id="openSettings">${esc(t('open_settings', lang))}</button></div>`;
  const b = document.getElementById('openSettings');
  if (b) b.addEventListener('click', () => chrome.runtime.openOptionsPage());
}

function setCounts(bySev) {
  const n = { 5: bySev[5] || 0, 4: bySev[4] || 0, 3: bySev[3] || 0, 2: bySev[2] || 0, info: (bySev[1] || 0) + (bySev[0] || 0) };
  document.getElementById('cDis').textContent = n[5];
  document.getElementById('cHigh').textContent = n[4];
  document.getElementById('cAvg').textContent = n[3];
  document.getElementById('cWarn').textContent = n[2];
  document.getElementById('cInfo').textContent = n.info;
  // A severidade minima corta no servidor e no cliente: abaixo dela o contador e zero por construcao
  // e so ocupa espaco (GitHub #31). Some, e os outros esticam (flex:1). Contador com problema na
  // lista nunca some (lista reaproveitada de instancia em backoff logo apos subir o minimo).
  const min = Number(cfg.minSeverity) || 0;
  document.querySelectorAll('.stats-row .stat').forEach(s => {
    const key = s.dataset.sev; // '5'..'2' | 'info' (o INFO conta sev 1 e 0: some quando o 1 nao passa)
    const hide = (key === 'info' ? 1 : Number(key)) < min && !n[key];
    s.style.display = hide ? 'none' : '';
    // filtro salvo numa severidade que sumiu: sem o contador nao ha como desclicar e a lista ficaria
    // vazia sem explicacao (mesma regra do applyDisplay)
    if (hide && sevFilter === (key === 'info' ? 'info' : Number(key))) { sevFilter = null; saveView(); }
  });
}

function renderList(problems, filtered, groupBy) {
  const el = document.getElementById('list');
  if (!problems.length) {
    el.innerHTML = '<div class="empty">' + (filtered ? esc(t('no_match', lang)) : esc(t('none', lang)) + ' 🟢') + '</div>';
    return;
  }
  // detectar se multi-instance (para mostrar o badge da instancia em cada linha)
  const multiInst = new Set(problems.map(p => p.instId)).size > 1;
  const rowHtml = (p) => {
    const [lbl, cls] = SEV[p.severity] || ['?', 'info'];
    const snoozed = p.snoozedUntil && p.snoozedUntil > Date.now();
    // opdata (valor do trigger) como no Zabbix: linha separada, entre parenteses junto do nome, ou nada
    const op = String(p.opdata || '').trim();
    // compacto = uma linha so: o opdata "em linha separada" vai junto do nome em vez de sumir
    const opMode = (disp.compactRows && disp.opdataMode === 'separate') ? 'name' : disp.opdataMode;
    const nameTxt = (op && opMode === 'name') ? (p.name || '') + ' (' + op + ')' : p.name;
    const instBadge = (multiInst && p.instLabel) ? `<span class="inst-badge">${esc(p.instLabel)}</span>` : '';
    const tags = (p.unseen ? `<span class="tag new" title="${t('tag_new', lang)}">${t('tag_new', lang)}</span>` : '')
      + (p.acknowledged ? '<span class="tag ackd">&#x2713; ACK</span>' : '')
      + (p.maintenance ? `<span class="tag mnt" title="${t('tag_maint', lang)}">MNT</span>`
        : (p.suppressed ? '<span class="tag">SUP</span>' : ''));
    // botoes desligados (ex.: usuario sem permissao de ACK): o adiado continua visivel, como selo
    const snzBtn = snoozed
      ? (disp.showRowActions
        ? `<button class="snzbtn snoozed" data-ev="${p.eventid}" data-inst="${p.instId || ''}" title="${t('snz_wake', lang)}">SNZ ${snzRemain(p.snoozedUntil)}</button>`
        : `<span class="tag snz" title="${t('snz_do', lang)}">SNZ ${snzRemain(p.snoozedUntil)}</span>`)
      : (p.acknowledged || !disp.showRowActions ? '' : `<button class="snzbtn" data-ev="${p.eventid}" data-inst="${p.instId || ''}" title="${t('snz_do', lang)}">SNZ</button>`);
    const ackBtn = (p.acknowledged || !disp.showRowActions) ? '' : `<button class="ackbtn" data-ev="${p.eventid}" data-inst="${p.instId || ''}" title="${t('ack_do', lang)}">ACK</button>`;
    return `<div class="row ${cls}${p.acknowledged ? ' is-ack' : ''}${snoozed ? ' is-snoozed' : ''}${disp.compactRows ? ' compact' : ''}" role="button" tabindex="0" data-ev="${p.eventid}" data-tid="${p.objectid || ''}" data-hostid="${p.hostid || ''}" data-inst="${p.instId || ''}" title="${t('open_problem', lang)}">
      <span class="badge ${cls}">${lbl}</span>
      <div class="txt">
        ${p.host ? `<div class="host">${instBadge}${esc(p.host)}</div>` : (instBadge ? `<div class="host">${instBadge}</div>` : '')}
        <div class="name" title="${esc(nameTxt)}">${esc(nameTxt)}</div>
        ${op && opMode === 'separate' ? `<div class="opdata" title="${esc(op)}">${esc(op)}</div>` : ''}
        ${tagRowHtml(p)}
        ${disp.showAckMsg && !disp.compactRows && p.acknowledged && p.ackmsg ? `<div class="ackinfo" title="${esc(p.ackmsg)}">&#x2713; ${esc(p.ackmsg)}</div>` : ''}
      </div>
      <div class="meta">${tags}${snzBtn}${ackBtn}<span class="age">${ago(p.clock * 1000)}</span></div>
    </div>`;
  };

  if (groupBy === 'host' || groupBy === 'instance') {
    // agrupa preservando a ordem (ja filtrada/ordenada) dentro de cada grupo
    const groups = new Map();
    for (const p of problems) {
      const key = groupBy === 'instance' ? (p.instId || '') : (p.host || '');
      const label = groupBy === 'instance' ? (p.instLabel || '?') : (p.host || t('no_host', lang));
      if (!groups.has(key)) groups.set(key, { label, items: [] });
      groups.get(key).items.push(p);
    }
    const maxSev = (items) => items.reduce((m, p) => Math.max(m, Number(p.severity)), 0);
    const ordered = [...groups.values()].sort((a, b) => maxSev(b.items) - maxSev(a.items)); // grupo mais severo no topo
    el.innerHTML = ordered.map(g => {
      const [, gcls] = SEV[maxSev(g.items)] || ['?', 'info'];
      return `<div class="grp">
        <div class="grp-head ${gcls}" role="button" tabindex="0" title="${t('grp_toggle', lang)}"><span class="grp-caret">&#x25BE;</span><span class="grp-name" title="${esc(g.label)}">${esc(g.label)}</span><span class="grp-count">${g.items.length}</span></div>
        <div class="grp-body">${g.items.map(rowHtml).join('')}</div>
      </div>`;
    }).join('');
    el.querySelectorAll('.grp-head').forEach(h => {
      const toggle = () => h.parentElement.classList.toggle('collapsed');
      h.addEventListener('click', toggle);
      h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    });
  } else {
    el.innerHTML = problems.map(rowHtml).join('');
  }

  el.querySelectorAll('.ackbtn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = btn.closest('.row');
      const ev = btn.dataset.ev;
      const instId = btn.dataset.inst || row.dataset.inst || '';
      row.style.minHeight = row.offsetHeight + 'px'; // trava a altura: o editor nao encolhe a linha
      row.classList.add('editing');
      row.innerHTML = `<input class="ackmsg" type="text" maxlength="255" placeholder="${t('ack_ph', lang)}">
        <button class="ackok" title="${t('confirm', lang)}">&#x2713;</button>
        <button class="ackcancel" title="${t('cancel', lang)}">&#x2715;</button>`;
      const input = row.querySelector('.ackmsg');
      input.focus();
      const doAck = () => {
        const message = input.value.trim();
        row.innerHTML = '<span class="sending" role="status" aria-live="polite">' + esc(t('sending', lang)) + '</span>';
        chrome.runtime.sendMessage({ action: 'ackEvent', eventid: ev, instId, message }, (r) => {
          if (chrome.runtime.lastError || (r && r.ok)) { setTimeout(load, 600); return; }
          const err = (r && r.error) || t('failed', lang);
          row.innerHTML = `<span class="ackerr" role="status" aria-live="assertive" title="${esc(err)}">\u2718 ${esc(t('err', lang))}: ${esc(String(err).slice(0, 80))}</span>`; // corta ANTES de escapar: senao corta um &quot; no meio
          setTimeout(load, 4000);
        });
      };
      row.querySelector('.ackok').addEventListener('click', doAck);
      row.querySelector('.ackcancel').addEventListener('click', load);
      input.addEventListener('keydown', (k) => { if (k.key === 'Enter') doAck(); else if (k.key === 'Escape') load(); });
    });
  });

  // chip de tag: filtra a lista por ela (preenche o filtro de texto, que casa as tags tambem)
  el.querySelectorAll('.tagchip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      const fb = document.getElementById('filterBox');
      fb.value = chip.dataset.tag;
      applyFilter(); saveView();
    });
  });

  // snooze: 💤 abre presets (15m/1h/4h); se ja snoozado, o botao "acorda"
  el.querySelectorAll('.snzbtn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const ev = btn.dataset.ev;
      const instId = btn.dataset.inst || '';
      if (btn.classList.contains('snoozed')) { // ja snoozado -> acordar
        chrome.runtime.sendMessage({ action: 'snoozeEvent', eventid: ev, instId, ms: 0 }, () => setTimeout(load, 300));
        return;
      }
      const row = btn.closest('.row');
      row.style.minHeight = row.offsetHeight + 'px'; // trava a altura: o picker nao encolhe a linha
      row.classList.add('editing');
      row.innerHTML = `<button class="snzopt" data-ms="900000">15 min</button>
        <button class="snzopt" data-ms="1800000">30 min</button>
        <button class="snzopt" data-ms="3600000">1 h</button>
        <button class="snzopt" data-ms="7200000">2 h</button>
        <button class="snzopt" data-ms="14400000">4 h</button>
        <button class="snzx" title="${t('cancel', lang)}">&#x2715;</button>`;
      row.querySelectorAll('.snzopt').forEach(opt => opt.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'snoozeEvent', eventid: ev, instId, ms: Number(opt.dataset.ms) }, () => setTimeout(load, 300));
      }));
      row.querySelector('.snzx').addEventListener('click', load);
    });
  });

  // abrir o problema exato no Zabbix (clique OU teclado). problemUrl() vem do i18n.js (compartilhada).
  const openRow = (row) => {
    if (row.classList.contains('editing')) return;
    // encontrar a URL base da instancia correta
    const instId = row.dataset.inst || '';
    const instances = (cfg.instances || []);
    const inst = instances.find(i => i.id === instId) || instances[0];
    const base = inst ? (inst.url || '').replace(/\/+$/, '') : (cfg.zabbixUrl || '').replace(/\/+$/, '');
    if (!base) return;
    const url = problemUrl(base, {
      objectid: row.dataset.tid, eventid: row.dataset.ev,
      hostid: row.dataset.hostid, name: row.querySelector('.name')?.textContent || ''
    });
    chrome.tabs.create({ url });
  };
  el.querySelectorAll('.row[data-ev]').forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.ackbtn') || e.target.closest('.ackmsg') || e.target.closest('.snzbtn') || e.target.closest('.tagchip')) return;
      openRow(row);
    });
    row.addEventListener('keydown', (e) => {
      if (e.target.closest('.ackbtn') || e.target.closest('.ackmsg') || e.target.closest('.snzbtn') || e.target.closest('.tagchip')) return;
      if (e.key === 'Enter' || e.key === ' ') { if (e.key === ' ') e.preventDefault(); openRow(row); }
    });
  });
}

// tempo restante do snooze, curto (ex.: 45m, 3h)
function snzRemain(untilTs) {
  const d = untilTs - Date.now();
  if (d <= 0) return '';
  if (d < HOUR_MS) return Math.max(1, Math.round(d / MIN_MS)) + 'm';
  return Math.round(d / HOUR_MS) + 'h';
}

function ago(ms) {
  if (!ms) return '';
  const d = Date.now() - ms;
  if (d < MIN_MS) return t('ago_now', lang);
  if (d < HOUR_MS) return Math.floor(d / MIN_MS) + 'm';
  if (d < DAY_MS) return Math.floor(d / HOUR_MS) + 'h';
  return Math.floor(d / DAY_MS) + 'd';
}

// innerHTML de texto so escapa & < >: as aspas tem que ser na mao, porque esc() tambem vai dentro de
// atributos (title="...", data-tag="...") e um nome com aspas fecharia o atributo no meio
function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML.replace(/"/g, '&quot;'); }
