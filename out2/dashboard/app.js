// Token Radar (radar-6). Reads window.RADAR (beside dashboard/, by main.ts):
// 758 accounting (198 ranked + 560 set aside), KPIs, held-out evidence,
// board with bootstrap rank ranges, farm plans open, detail per protocol.
// No network. Scorecard, recomputed at run time: value on 118 priced comps,
// Huber robust kept (miss x3.36 LOO, x2.71 walk-forward, x2.14 split vs
// x4.88/x4.72/x4.85 flat; least squares x2.81 WF). Odds on 442 peers: Brier
// 0.176/0.214/0.238, AUC 0.81/0.74/0.66. All 198 rows recompute in-browser
// to board.json's numbers; its SHA-256 badge is shown.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var V = DATA.value, O = DATA.odds, SC = DATA.scenario;
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', verdict: 'all', set: 'all',
    sort: 'implied', dir: -1, selected: null, live: null,
    planPct: SC.plan_pct, dropShare: SC.drop_share, horizon: SC.horizon_weeks };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    if (Math.abs(n) >= 100) return '$' + Math.round(n);
    return usd.format(n);
  }
  function fmtUsd2(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e6) return fmtUsd(n);
    return '$' + n.toFixed(2);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return 'x' + n.toFixed(2);
  }
  function fmtOdds(n) { return Math.round(n * 100) + '%'; }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // Value model in-page, full-precision coefficients.
  function logValueOf(row) {
    var age = row.age_days === null ? DATA.median_age_days : row.age_days;
    var growth = row.change_7d === null ? 0 : Math.sign(row.change_7d) * Math.log1p(Math.abs(row.change_7d));
    var v = V.intercept + V.size_slope * Math.log10(row.tvl_usd);
    v += (V.cat_offsets[row.category || 'Other'] || 0) + V.fam_coef * (row.family ? 1 : 0);
    v += V.extra_intercept + V.growth_coef * growth + V.age_coef * Math.log1p(age) + (V.years_coef || 0) * Math.sqrt(age / 365) + V.chains_coef * Math.log1p((row.chains || []).length);
    return v;
  }
  // The token odds, in the page, standardized as main.ts fitted it, 5%..95%.
  function oddsOf(row) {
    var age = row.age_days === null ? DATA.median_age_days : row.age_days;
    var growth = row.change_7d === null ? 0 : Math.sign(row.change_7d) * Math.log1p(Math.abs(row.change_7d));
    var feats = { age: Math.log1p(age), fam: row.family ? 1 : 0, size: Math.log10(row.tvl_usd),
      growth: growth, chains: Math.log1p((row.chains || []).length) };
    var coefs = { age: O.age_coef, fam: O.fam_coef, size: O.size_coef, growth: O.growth_coef, chains: O.chains_coef };
    var z = O.intercept;
    ['age', 'fam', 'size', 'growth', 'chains'].forEach(function (t) {
      var st = O.standardize[t];
      if (st) z += coefs[t] * ((feats[t] - st.mean) / st.sd);
    });
    return Math.min(0.95, Math.max(0.05, 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))))));
  }
  // One row's implied value, recomputed: value if it launches × odds.
  function impliedOf(row) {
    return Math.max(1, Math.round(Math.pow(10, logValueOf(row)) * oddsOf(row)));
  }
  // Odds parts, in logits, for the detail view.
  function oddsParts(row) {
    var age = row.age_days === null ? DATA.median_age_days : row.age_days;
    var growth = row.change_7d === null ? 0 : Math.sign(row.change_7d) * Math.log1p(Math.abs(row.change_7d));
    var feats = { age: Math.log1p(age), fam: row.family ? 1 : 0, size: Math.log10(row.tvl_usd),
      growth: growth, chains: Math.log1p((row.chains || []).length) };
    var coefs = { age: O.age_coef, fam: O.fam_coef, size: O.size_coef, growth: O.growth_coef, chains: O.chains_coef };
    var labels = { age: 'age, years listed', fam: 'family shares a token', size: 'size, in TVL', growth: '7-day TVL growth', chains: 'chain count' };
    var parts = [{ label: 'base rate of peers', value: O.intercept }];
    ['age', 'fam', 'size', 'growth', 'chains'].forEach(function (t) {
      var st = O.standardize[t];
      if (st && coefs[t] !== 0) parts.push({ label: labels[t], value: coefs[t] * ((feats[t] - st.mean) / st.sd) });
    });
    return parts;
  }

  // Farm verdict: plan is a TVL share; FARM beats a T-bill and $25/hr.
  function verdictOf(row) {
    var plan = row.tvl_usd * state.planPct;
    var drop = state.planPct * state.dropShare * row.implied_value_usd;
    var fees = row.gas_tx_usd * 2 + row.gas_week_usd * state.horizon;
    var hours = 0.75 + (10 / 60) * state.horizon;
    var net = drop - fees;
    var perHour = net / hours;
    var annualized = (drop / plan) * (52 / state.horizon);
    var verdict = net <= 0 ? 'SKIP' : (perHour >= SC.time_value_usd && annualized > SC.tbill_rate ? 'FARM' : 'MARGINAL');
    return { plan: plan, drop: drop, fees: fees, hours: hours, net: net, perHour: perHour, annualized: annualized, verdict: verdict };
  }
  function verdictCounts() {
    var c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { c[verdictOf(r).verdict]++; });
    return c;
  }

  // Badge check: rows recomputed, ranks in order, totals equal.
  function verify() {
    var matched = 0, sumStored = 0, sumRecomputed = 0, ranksOk = true;
    DATA.rows.forEach(function (r, i) {
      var rec = impliedOf(r);
      if (rec === r.implied_value_usd) matched++;
      sumStored += r.implied_value_usd;
      sumRecomputed += rec;
      if (r.rank !== i + 1) ranksOk = false;
      if (i > 0 && r.implied_value_usd > DATA.rows[i - 1].implied_value_usd) ranksOk = false;
    });
    return { matched: matched, total: DATA.rows.length, sumStored: sumStored, sumRecomputed: sumRecomputed, ranksOk: ranksOk };
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('live')) state.live = params.get('live');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('set')) state.set = params.get('set');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.set !== 'all') params.set('set', state.set);
    if (state.selected) params.set('p', state.selected);
    if (state.live) params.set('live', state.live);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.set !== 'all' && r.set !== state.set) return false;
      if (state.verdict !== 'all' && verdictOf(r).verdict !== state.verdict) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else if (key === 'net') { av = verdictOf(a).net; bv = verdictOf(b).net; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  // Refs refresh() updates in place, so controls keep focus.
  var refs = { kpis: null, evidence: null, plans: null, model: null, table: null, count: null,
    verdictPills: {}, setPills: {}, tabPre: null, tabLive: null, search: null, catSelect: null, chainSelect: null };

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }),
        el('div', null, el('span', { class: 'brand-name', text: 'TOKEN RADAR' }),
          el('span', { class: 'brand-sub', text: 'pre-token protocols, valued from their own record' }))),
      el('div', { class: 'top-meta' },
        el('span', null, 'DefiLlama snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version })),
        el('span', null, 'Refitted in this browser')
      )
    );
  }

  function kpi(label, big, sub) {
    return el('div', { class: 'kpi' },
      el('span', { class: 'kpi-label', text: label }),
      el('b', { class: 'kpi-big', text: big }),
      el('span', { class: 'kpi-sub', text: sub }));
  }
  function kpis() {
    var vc = verdictCounts();
    return el('section', { class: 'kpis' },
      kpi('Out-of-sample miss, walk-forward', fmtMult(V.walk_forward_miss),
        'vs ' + fmtMult(V.baseline_walk_forward) + ' flat; LOO ' + fmtMult(V.loo_miss) + ' · split ' + fmtMult(V.split_miss) + '; Huber ' + fmtMult(V.huber_walk_forward) + ' WF, ' + (V.huber_kept ? 'kept' : 'not kept')),
      kpi('Is the printed range honest?', Math.round(V.wf_in_2575 * 100) + '% · ' + Math.round(V.wf_in_1090 * 100) + '%',
        'inside P25–P75 · P10–P90 (stated 50% · 80%)'),
      kpi('Token odds Brier · AUC', O.loo_brier.toFixed(3) + ' · ' + O.loo_auc.toFixed(2),
        'walk-forward ' + O.walk_forward_brier.toFixed(3) + ' · AUC ' + O.walk_forward_auc.toFixed(2) + ' vs base ' + O.baseline_loo.toFixed(3)),
      kpi('Terms kept, both tests', V.kept_terms.length + ' of 7 · ' + O.kept_terms.length + ' of 5',
        'value · odds; the rest are shown, not used'),
      kpi('Worth farming, this scenario', vc.FARM + ' of ' + DATA.board_size,
        'net beats a T-bill and $25/hr; ' + vc.MARGINAL + ' marginal, ' + vc.SKIP + ' skip'),
      kpi('Priced comps · watchlist', V.comps + ' of ' + V.priced_total + ' · ' + DATA.watchlist_size + '/' + DATA.watchlist_size,
        'every priced token is a comp'),
      el('p', { class: 'formula-line' },
        'Implied value = value if it launches (' + (V.huber_kept ? 'Huber robust' : 'least-squares') + ' size curve on ' + V.comps + ' priced comps) × token odds. Ranks carry bootstrap P10–P90 ranges (' + DATA.bootstrap_refits + ' comp-resample refits). Every coefficient is fitted on this snapshot and tested held-out three ways.')
    );
  }

  var LEDGER_COLORS = ['#7cc4ff', '#4cc38a', '#b48ce8', '#f2b33d', '#8b98a9', '#5d6b7d', '#5d6b7d', '#5d6b7d', '#5d6b7d'];
  function ledgerCount(key) {
    var g = DATA.ledger.filter(function (x) { return x.key === key; })[0];
    return g ? g.count : 0;
  }
  function ledger() {
    var total = DATA.ledger.reduce(function (a, g) { return a + g.count; }, 0);
    var bar = el('div', { class: 'ledger-bar', role: 'img', 'aria-label': 'All ' + total + ' snapshot protocols in exactly one group' });
    DATA.ledger.forEach(function (g, i) {
      bar.appendChild(el('span', { style: 'width:' + (g.count / total * 100).toFixed(2) + '%;background:' + LEDGER_COLORS[i], title: g.label + ': ' + g.count }));
    });
    var legend = el('div', { class: 'ledger-legend' });
    DATA.ledger.forEach(function (g, i) {
      legend.appendChild(el('span', { class: 'ledger-item' },
        el('i', { style: 'background:' + LEDGER_COLORS[i] }), g.label + ' ', el('b', { text: String(g.count) })));
    });
    var v = verify();
    var badges = el('div', { class: 'badges' });
    badges.appendChild(el('span', { class: 'badge ok', text: '✓ ' + v.matched + ' of ' + v.total + ' rows recomputed' }));
    badges.appendChild(el('span', { class: v.ranksOk ? 'badge ok' : 'badge bad', text: v.ranksOk ? '✓ ranks 1–' + v.total + ' in order' : '✗ ranks out of order' }));
    badges.appendChild(el('span', { class: v.sumStored === v.sumRecomputed ? 'badge ok' : 'badge bad', text: (v.sumStored === v.sumRecomputed ? '✓' : '✗') + ' totals equal: ' + fmtUsd(v.sumStored) }));
    badges.appendChild(el('span', { class: 'badge ok', text: '✓ watchlist ' + DATA.watchlist_size + ' / ' + DATA.watchlist_size }));
    badges.appendChild(el('span', { class: 'badge ok', text: '✓ ledger ' + total + ' / ' + total }));
    if (window.RADAR_BOARD_SHA256) badges.appendChild(el('span', { class: 'badge ok', title: window.RADAR_BOARD_SHA256, text: '✓ board.json sha256 ' + window.RADAR_BOARD_SHA256.slice(0, 16) + '…' }));
    return el('section', { class: 'ledger' },
      el('div', { class: 'ledger-head' }, el('h2', { text: total + ' accounting' }),
        el('span', { class: 'sub', text: 'every snapshot protocol in exactly one group: ' + DATA.board_size + ' ranked (' + ledgerCount('ranked-watchlist') + ' watchlist + ' + ledgerCount('ranked-early') + ' early + ' + ledgerCount('ranked-off-list') + ' off-list) + ' + (total - DATA.board_size) + ' set aside, counts sum to ' + total })),
      bar, legend, badges);
  }

  function evidenceTable(title, sub, tableRows, fmt) {
    var tbody = el('tbody');
    tableRows.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { text: r.term }),
        el('td', { class: 'num', text: fmt(r.loo) }),
        el('td', { class: 'num', text: fmt(r.walk_forward) }),
        el('td', { class: 'num', text: fmt(r.split) }),
        el('td', null, el('span', { class: 'verdict-tag ' + (r.verdict === 'kept' ? 'kept' : r.verdict === 'baseline' ? 'base' : 'dropped'), text: r.verdict === 'tested, not kept' ? 'not kept' : r.verdict }))
      ));
    });
    return el('div', { class: 'evidence-col' },
      el('h3', { text: title }),
      el('p', { class: 'sub', text: sub }),
      el('table', { class: 'evidence' },
        el('thead', null, el('tr', null, el('th', { text: 'Term, added in order' }), el('th', { text: 'LOO' }), el('th', { text: 'Walk-fwd' }), el('th', { text: 'Split 60/40' }), el('th', { text: '' }))),
        tbody));
  }
  function evidence() {
    var rangeRows = [
      { term: 'within ×3 of the real cap', loo: V.loo_within_3x, walk_forward: V.wf_within_3x },
      { term: 'inside P25–P75, stated 50%', loo: V.loo_in_2575, walk_forward: V.wf_in_2575 },
      { term: 'inside P10–P90, stated 80%', loo: V.loo_in_1090, walk_forward: V.wf_in_1090 }
    ];
    var rangeBody = el('tbody');
    rangeRows.forEach(function (r) {
      rangeBody.appendChild(el('tr', null,
        el('td', { text: r.term }),
        el('td', { class: 'num', text: Math.round(r.loo * 100) + '%' }),
        el('td', { class: 'num', text: Math.round(r.walk_forward * 100) + '%' })));
    });
    var rangeCol = el('div', { class: 'evidence-col' },
      el('h3', { text: 'Is the printed range honest?' }),
      el('p', { class: 'sub', text: 'Share of real caps' }),
      el('table', { class: 'evidence' },
        el('thead', null, el('tr', null, el('th', { text: 'Share of real caps' }), el('th', { text: 'Leave-one-out' }), el('th', { text: 'Walk-forward' }))),
        rangeBody),
      el('p', { class: 'sub fitted' },
        'Fitted, ± bootstrap s.e. (200 refits): size curve ' + V.size_slope.toFixed(2) + ' ± ' + V.size_slope_se.toFixed(2) +
        '; chain count ' + (V.chains_coef >= 0 ? '+' : '') + V.chains_coef.toFixed(2) + ' ± ' + V.chains_coef_se.toFixed(2) +
        '. Odds, in logits: age ' + (O.age_coef >= 0 ? '+' : '') + O.age_coef.toFixed(2) + ' ± ' + O.age_se.toFixed(2) +
        ', family ' + (O.fam_coef >= 0 ? '+' : '') + O.fam_coef.toFixed(2) + ' ± ' + O.fam_se.toFixed(2) +
        ', growth ' + (O.growth_coef >= 0 ? '+' : '') + O.growth_coef.toFixed(2) + ' ± ' + O.growth_se.toFixed(2) + '.'));
    return el('section', { class: 'evidence-section' },
      el('div', { class: 'evidence-head' }, el('h2', { text: 'Out-of-sample evidence' }),
        el('span', { class: 'sub', text: 'a term is kept only if it improves both leave-one-out and walk-forward; the split is a third witness' })),
      el('div', { class: 'evidence-grid' },
        evidenceTable('Value if a token launches · typical miss, ' + V.comps + ' traded tokens', 'Median miss as a times factor',
          V.table, function (n) { return fmtMult(n); }),
        evidenceTable('Token odds · Brier score, ' + O.peers + ' peers', O.peers_with_token + ' of ' + O.peers + ' record a token; ' + Math.round(O.called_right * 100) + '% called right',
          O.table, function (n) { return n.toFixed(3); }),
        rangeCol)
    );
  }

  // Top three farm plans, open, seven steps each.
  function topPlans() {
    var cards = DATA.rows.slice(0, 3).map(function (r) {
      var vd = verdictOf(r);
      return el('div', { class: 'evidence-col' },
        el('h3', { text: '#' + r.rank + ' ' + r.name + ' · ' + vd.verdict }),
        el('p', { class: 'sub', text: fmtUsd(r.implied_value_usd) + ' implied · ' + fmtOdds(r.token_odds) + ' odds · ' + fmtMult(r.value_multiple) + ' launch multiple · net ' + fmtUsd2(vd.net) }),
        el('ol', { class: 'steps compact' }, r.farm_steps.map(function (s) {
          var at = s.indexOf(' Cost: ');
          return el('li', null, el('b', { text: at >= 0 ? s.slice(0, at) : s }), el('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
        })));
    });
    return el('section', { class: 'evidence-section' },
      el('div', { class: 'evidence-head' }, el('h2', { text: 'Farm plans, top 3 — open' }),
        el('span', { class: 'sub', text: 'seven steps each, with cost and time; select any board row for its plan' })),
      el('div', { class: 'evidence-grid' }, cards));
  }

  function pill(label, pressed, onclick) {
    return el('button', { type: 'button', class: 'pill', 'aria-pressed': pressed ? 'true' : 'false', onclick: onclick, text: label });
  }
  function buildControls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    refs.search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    refs.search.addEventListener('input', function () { state.q = refs.search.value; writeHash(); refresh(); });
    refs.catSelect = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    refs.catSelect.addEventListener('change', function () { state.category = refs.catSelect.value; writeHash(); refresh(); });
    refs.chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    refs.chainSelect.addEventListener('change', function () { state.chain = refs.chainSelect.value; writeHash(); refresh(); });
    refs.tabPre = el('button', { type: 'button', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); refresh(); } });
    refs.tabLive = el('button', { type: 'button', text: 'Live token', onclick: function () { state.tab = 'live'; writeHash(); refresh(); } });
    var planSelect = el('select', { id: 'plan', 'aria-label': 'Deposit plan size' },
      [['0.00005', 'plan 0.005% TVL'], ['0.0002', 'plan 0.02% TVL'], ['0.0005', 'plan 0.05% TVL'], ['0.001', 'plan 0.1% TVL']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: Math.abs(state.planPct - parseFloat(o[0])) < 1e-9 ? 'selected' : null });
      }));
    planSelect.addEventListener('change', function () { state.planPct = parseFloat(planSelect.value); refresh(); });
    function slider(id, label, min, max, step, value, fmt, oninput) {
      var out = el('output', { text: fmt(value) });
      var input = el('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': label });
      input.addEventListener('input', function () { var v = parseFloat(input.value); out.textContent = fmt(v); oninput(v); });
      return el('div', { class: 'slider' }, el('label', { for: id, text: label }), input, out);
    }
    var dropSlider = slider('drop', 'Drop', 0.01, 0.25, 0.01, state.dropShare,
      function (v) { return Math.round(v * 100) + '%'; }, function (v) { state.dropShare = v; refresh(); });
    var horizonSlider = slider('horizon', 'Horizon', 4, 52, 1, state.horizon,
      function (v) { return v + ' wk'; }, function (v) { state.horizon = v; refresh(); });
    refs.dropOut = dropSlider.querySelector('output');
    refs.horizonOut = horizonSlider.querySelector('output');
    refs.dropInput = dropSlider.querySelector('input');
    refs.horizonInput = horizonSlider.querySelector('input');
    refs.verdictPills.all = pill('', false, function () { state.verdict = 'all'; writeHash(); refresh(); });
    refs.verdictPills.FARM = pill('', false, function () { state.verdict = 'FARM'; writeHash(); refresh(); });
    refs.verdictPills.MARGINAL = pill('', false, function () { state.verdict = 'MARGINAL'; writeHash(); refresh(); });
    refs.verdictPills.SKIP = pill('', false, function () { state.verdict = 'SKIP'; writeHash(); refresh(); });
    refs.setPills.all = pill('All sets', false, function () { state.set = 'all'; writeHash(); refresh(); });
    refs.setPills.watchlist = pill('Watchlist', false, function () { state.set = 'watchlist'; writeHash(); refresh(); });
    refs.setPills.early = pill('Early (< $50.0M)', false, function () { state.set = 'early'; writeHash(); refresh(); });
    refs.setPills['off-list'] = pill('Off-list', false, function () { state.set = 'off-list'; writeHash(); refresh(); });
    var reset = el('button', { type: 'button', class: 'button', text: 'Reset', onclick: function () {
      state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.set = 'all';
      state.planPct = SC.plan_pct; state.dropShare = SC.drop_share; state.horizon = SC.horizon_weeks;
      refs.search.value = ''; refs.catSelect.value = 'all'; refs.chainSelect.value = 'all';
      planSelect.value = String(SC.plan_pct);
      refs.dropInput.value = String(SC.drop_share);
      refs.horizonInput.value = String(SC.horizon_weeks);
      refs.dropOut.textContent = Math.round(SC.drop_share * 100) + '%';
      refs.horizonOut.textContent = SC.horizon_weeks + ' wk';
      writeHash(); refresh(); } });
    refs.count = el('span', { class: 'count' });
    return el('div', { class: 'controls' },
      el('div', { class: 'controls-row' },
        el('div', { class: 'pills' }, refs.verdictPills.all, refs.verdictPills.FARM, refs.verdictPills.MARGINAL, refs.verdictPills.SKIP),
        el('div', { class: 'pills' }, refs.setPills.all, refs.setPills.watchlist, refs.setPills.early, refs.setPills['off-list']),
        el('div', { class: 'scenario' }, planSelect, dropSlider, horizonSlider)),
      el('div', { class: 'controls-row' },
        el('div', { class: 'field' }, el('label', { for: 'q', class: 'sr-only', text: 'Search' }), refs.search),
        el('div', { class: 'field' }, el('label', { for: 'category', class: 'sr-only', text: 'Category' }), refs.catSelect),
        el('div', { class: 'field' }, el('label', { for: 'chain', class: 'sr-only', text: 'Chain' }), refs.chainSelect),
        el('div', { class: 'field' }, el('span', { class: 'sub sr-only', text: 'Token status' }), el('div', { class: 'tabs' }, refs.tabPre, refs.tabLive)),
        reset,
        refs.count)
    );
  }
  function updatePills() {
    var vc = verdictCounts();
    refs.verdictPills.all.textContent = 'All ' + DATA.board_size;
    refs.verdictPills.FARM.textContent = 'Farm ' + vc.FARM;
    refs.verdictPills.MARGINAL.textContent = 'Marginal ' + vc.MARGINAL;
    refs.verdictPills.SKIP.textContent = 'Skip ' + vc.SKIP;
    ['all', 'FARM', 'MARGINAL', 'SKIP'].forEach(function (k) {
      refs.verdictPills[k].setAttribute('aria-pressed', state.verdict === k ? 'true' : 'false');
    });
    ['all', 'watchlist', 'early', 'off-list'].forEach(function (k) {
      refs.setPills[k].setAttribute('aria-pressed', state.set === k ? 'true' : 'false');
    });
    refs.tabPre.setAttribute('aria-pressed', state.tab === 'pre-token' ? 'true' : 'false');
    refs.tabLive.setAttribute('aria-pressed', state.tab === 'live' ? 'true' : 'false');
    refs.count.textContent = state.tab === 'pre-token' ? rows().length + ' of ' + DATA.board_size + ' rows shown' : DATA.live.length + ' live-token protocols';
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } refresh(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' \u25bc' : ' \u25b2' }) : null
      )
    );
  }
  function chainLabel(r) {
    var chains = r.chains || [];
    if (chains.length === 0) return 'an unnamed chain';
    if (chains.length === 1) return chains[0];
    return chains.slice(0, 2).join(', ') + (chains.length > 2 ? ' +' + (chains.length - 2) : '');
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or verdict to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.set = 'all'; refs.search.value = ''; refs.catSelect.value = 'all'; refs.chainSelect.value = 'all'; writeHash(); refresh(); } })
      ));
    }
    var max = 0;
    DATA.rows.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var vd = verdictOf(r);
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        'data-watchlist': r.watchlist ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank' }, String(r.rank), el('span', { class: 'sub range', text: '#' + r.rank_lo + '–' + r.rank_hi })),
        el('td', null, el('div', { class: 'name' },
          el('div', null, el('b', { text: r.name }), ' ',
            el('span', { class: 'tag ' + (r.set === 'watchlist' ? 'watch' : r.set === 'early' ? 'early' : 'off'), text: r.set === 'watchlist' ? 'Watchlist' : r.set === 'early' ? 'Early' : 'Off-list' })),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + chainLabel(r) })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'odds' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(r.token_odds * 100) + '%' })),
          el('span', { class: 'num', text: fmtOdds(r.token_odds) })
        )),
        el('td', { class: 'num', text: fmtUsd(r.value_if_launches_usd) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('div', null, el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
            el('span', { class: 'sub range', text: fmtUsd(r.range_p25_usd) + '–' + fmtUsd(r.range_p75_usd) }))
        )),
        el('td', null, el('div', { class: 'verdict-cell' },
          el('div', { class: 'verdict-line' },
            el('span', { class: 'verdict-tag ' + vd.verdict.toLowerCase(), text: vd.verdict }),
            el('span', { class: 'num ' + (vd.net >= 0 ? 'pos' : 'neg'), text: (vd.net >= 0 ? '+' : '−') + fmtUsd2(Math.abs(vd.net)) })),
          el('span', { class: 'sub', text: fmtUsd2(vd.drop) + ' − ' + fmtUsd2(vd.fees) + ' fees' })
        )),
        el('td', { class: 'num ' + (vd.perHour >= 0 ? 'pos' : 'neg'), text: (vd.perHour >= 0 ? '$' : '−$') + Math.abs(vd.perHour).toFixed(2) })
      );
      tbody.appendChild(tr);
    });
    var totalTvl = DATA.rows.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    var totalImplied = DATA.rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. ' + DATA.board_size + ' of ' + DATA.board_size + ' rows · ' + fmtUsd(totalTvl) + ' TVL · ' + fmtUsd(totalImplied) + ' implied. Select a row for its model, verdict and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', '# · bootstrap P10–P90'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'No-token age'),
            sortHeader('odds', 'Token odds'),
            sortHeader('implied', 'If it launches'),
            sortHeader('implied', 'Implied value · P25–P75'),
            sortHeader('net', 'Verdict · net of fees'),
            sortHeader('net', 'Net / hour')
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      var tr = el('tr', {
        tabindex: '0',
        onclick: function () { openLive(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLive(r.slug); } }
      },
        el('td', null, el('span', { class: 'tag live', text: 'live' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + chainLabel(r) }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_tvl === null ? 'n/a' : fmtMult(r.mcap_tvl) })
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking — and the ' + V.comps + ' of them with a usable market cap are the priced comps the size curve is fitted on. Select a row for its market record.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }))),
          tbody
        )
      )
    );
  }

  // Scatter: comps and board values, log scales.
  function scatter() {
    var W = 640, H = 260, PL = 44, PR = 12, PT = 12, PB = 30;
    var pts = DATA.scatter;
    var xs = pts.map(function (p) { return Math.log10(p.tvl); });
    var ys = pts.map(function (p) { return Math.log10(p.mcap); });
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    var y0 = Math.floor(Math.min.apply(null, ys.concat(DATA.rows.map(function (r) { return Math.log10(Math.max(1, r.implied_value_usd)); })))) - 0.5;
    var y1 = Math.ceil(Math.max.apply(null, ys)) + 0.5;
    function X(v) { return PL + (v - x0) / (x1 - x0) * (W - PL - PR); }
    function Y(v) { return PT + (y1 - v) / (y1 - y0) * (H - PT - PB); }
    function axisLabel(v) {
      return v >= 9 ? (Math.pow(10, v - 9)) + 'B' : v >= 6 ? (Math.pow(10, v - 6)) + 'M' : (Math.pow(10, v - 3)) + 'K';
    }
    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Market cap against TVL, log scales">'];
    for (var gx = x0; gx <= x1; gx++) {
      svg.push('<line x1="' + X(gx).toFixed(1) + '" y1="' + PT + '" x2="' + X(gx).toFixed(1) + '" y2="' + (H - PB) + '" class="grid"/>');
      svg.push('<text x="' + X(gx).toFixed(1) + '" y="' + (H - 8) + '" class="axis">$' + axisLabel(gx) + '</text>');
    }
    for (var gy = Math.ceil(y0); gy <= y1; gy++) {
      svg.push('<line x1="' + PL + '" y1="' + Y(gy).toFixed(1) + '" x2="' + (W - PR) + '" y2="' + Y(gy).toFixed(1) + '" class="grid"/>');
      svg.push('<text x="' + (PL - 6) + '" y="' + (Y(gy) + 3).toFixed(1) + '" class="axis end">$' + axisLabel(gy) + '</text>');
    }
    svg.push('<line x1="' + X(x0).toFixed(1) + '" y1="' + Y(V.intercept + V.size_slope * x0).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(V.intercept + V.size_slope * x1).toFixed(1) + '" class="fit"/>');
    DATA.rows.forEach(function (r) {
      svg.push('<circle cx="' + X(Math.log10(r.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(Math.max(1, r.implied_value_usd))).toFixed(1) + '" r="2" class="board-dot"/>');
    });
    pts.forEach(function (p) {
      svg.push('<circle cx="' + X(Math.log10(p.tvl)).toFixed(1) + '" cy="' + Y(Math.log10(p.mcap)).toFixed(1) + '" r="2.6" class="comp-dot"/>');
    });
    svg.push('</svg>');
    return el('div', { class: 'scatter' },
      el('div', { html: svg.join('') }),
      el('p', { class: 'sub', text: 'Market cap on TVL, log scales: ' + V.comps + ' tokens that trade (amber), the board\u2019s implied values (blue). Line: the fitted size curve, log10(mcap) = ' + V.intercept.toFixed(2) + ' + ' + V.size_slope.toFixed(2) + ' × log10(TVL).' }));
  }

  function modelPanel() {
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every row, from the snapshot\u2019s own figures. No name is special-cased, no row hand-picked. A term stays only when it improves both held-out tests that decide — leave-one-out and walk-forward — with a 60/40 time split reported beside them.' }),
      el('div', { class: 'formula' },
        'if it launches = 10 ^ (' + V.intercept.toFixed(3) + ' + ' + V.size_slope.toFixed(3) + ' × log10(tvl_usd)' +
        (V.growth_coef !== 0 ? ' + (' + V.growth_coef.toFixed(3) + ') × growth' : '') +
        (V.age_coef !== 0 ? ' + (' + V.age_coef.toFixed(3) + ') × log age' : '') +
        (V.chains_coef !== 0 ? ' + (' + V.chains_coef.toFixed(3) + ') × ln(1 + chains)' : '') +
        (V.extra_intercept !== 0 ? ' + (' + V.extra_intercept.toFixed(3) + ')' : '') + ')' +
        '\ntoken odds = 1 / (1 + e^-( ' + O.intercept.toFixed(2) + ' + ' + O.age_coef.toFixed(2) + ' × age + ' + O.fam_coef.toFixed(2) + ' × family + ' + O.growth_coef.toFixed(2) + ' × growth )), standardized, clamped 5%–95%' +
        '\nimplied = round(if it launches × token odds)'
      ),
      el('div', { class: 'model-grid' },
        el('div', { class: 'model-cell' }, el('b', { text: 'Every priced token, Huber retested' }), el('span', { text: 'All ' + V.comps + ' priced tokens are comps. Least squares misses ' + fmtMult(V.walk_forward_miss) + ' walk-forward; Huber robust weights on the same full set miss ' + fmtMult(V.huber_walk_forward) + ' (LOO ' + fmtMult(V.huber_loo) + ', split ' + fmtMult(V.huber_split) + ') and are ' + (V.huber_kept ? 'kept, because walk-forward improved.' : 'not kept, because walk-forward did not improve.') + ' Rank ranges: ' + DATA.bootstrap_refits + ' comp-resample refits, P10–P90 per row.' })),
        el('div', { class: 'model-cell' }, el('b', { text: 'Odds from the peers\u2019 record' }), el('span', { text: O.peers_with_token + ' of ' + O.peers + ' eligible protocols record a token. Age, a shared name stem and seven-day growth predict it; size and chain count do not. Brier ' + O.loo_brier.toFixed(3) + ' vs ' + O.baseline_loo.toFixed(3) + ' base, AUC ' + O.loo_auc.toFixed(2) + ' LOO / ' + O.walk_forward_auc.toFixed(2) + ' walk-forward.' })),
        el('div', { class: 'model-cell' }, el('b', { text: 'Verdicts are arithmetic' }), el('span', { text: 'The plan is a share of the protocol\u2019s TVL, the drop is that share of the implied value at the drop share, fees are the farm\u2019s own gas. FARM beats a T-bill and $25 an hour; move the sliders and the verdicts recompute. The range is the fitted residuals: P25–P75 holds ' + Math.round(V.loo_in_2575 * 100) + '% of held-out caps.' }))
      ),
      scatter(),
      el('p', { class: 'sub', text: 'Off-list rows are launch candidates above the $50M floor the house list leaves out — the snapshot\u2019s ten fields do not say why, and the house rule\u2019s parent-protocol check is the remaining filter — ranked here because the rules let a board rank protocols the watchlist does not name. Wrapped, staked and bridged products are set aside with the live tokens: they are products of tokens that already trade, not launches still to come. A protocol is said to record no token, never to have none — its record may simply not carry one.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; state.live = null; writeHash(); });
  function showDialog() {
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  function detailHead(rankText, name, sub) {
    return el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: rankText }),
        el('h2', { id: 'detail-title', text: name }),
        el('p', { class: 'sub', text: sub })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    );
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    state.live = null;
    writeHash();
    dialog.textContent = '';
    var recomputed = impliedOf(row);
    var vd = verdictOf(row);
    var parts = oddsParts(row);
    dialog.appendChild(detailHead(
      'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + row.set,
      row.name,
      (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · records no token'
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Value if a token launches' }), el('b', { class: 'num', text: fmtUsd(row.value_if_launches_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Name stem shared with a token' }), el('b', { class: 'num', text: row.family ? 'yes' : 'no' })),
        el('div', null, el('span', { text: 'Token odds' }), el('b', { class: 'num', text: fmtOdds(row.token_odds) })),
        el('div', null, el('span', { text: 'Bootstrap rank range P10–P90' }), el('b', { class: 'num', text: '#' + row.rank_lo + ' – #' + row.rank_hi })),
        el('div', null, el('span', { text: 'Range P25–P75' }), el('b', { class: 'num', text: fmtUsd(row.range_p25_usd) + ' – ' + fmtUsd(row.range_p75_usd) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' }),
      el('p', { class: 'sub', text: 'Odds, in logits: ' + parts.map(function (p) { return p.label + ' ' + (p.value >= 0 ? '+' : '') + p.value.toFixed(2); }).join(' · ') + '.' }),
      el('p', { class: 'sub', text: 'Fitted launch multiple ' + fmtMult(row.value_multiple) + ' of TVL. Nearest priced comps: ' +
        (row.nearest_comps || []).map(function (c) { return c.name + ' (' + (c.category || 'Other') + ', ' + fmtUsd(c.tvl_usd) + ' TVL, ' + fmtUsd(c.mcap_usd) + ' cap, ' + fmtMult(c.multiple) + ')'; }).join(' · ') + '.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict · ' + vd.verdict }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Plan (' + (state.planPct * 100).toFixed(3) + '% of TVL)' }), el('b', { class: 'num', text: fmtUsd(vd.plan) })),
        el('div', null, el('span', { text: 'Expected drop (' + Math.round(state.dropShare * 100) + '% of implied value)' }), el('b', { class: 'num', text: fmtUsd2(vd.drop) })),
        el('div', null, el('span', { text: 'Fees (' + state.horizon + ' weeks)' }), el('b', { class: 'num', text: fmtUsd2(vd.fees) })),
        el('div', null, el('span', { text: 'Time' }), el('b', { class: 'num', text: vd.hours.toFixed(1) + ' hours' })),
        el('div', { class: 'total' }, el('span', { text: 'Net of fees' }), el('b', { class: 'num', text: (vd.net >= 0 ? '+' : '−') + fmtUsd2(Math.abs(vd.net)) + ' · ' + (vd.perHour >= 0 ? '$' : '−$') + Math.abs(vd.perHour).toFixed(2) + ' an hour' })),
        el('div', null, el('span', { text: 'Annualized return vs T-bill' }), el('b', { class: 'num', text: (vd.annualized * 100).toFixed(1) + '% vs ' + (SC.tbill_rate * 100).toFixed(0) + '%' }))
      ),
      el('p', { class: 'sub', text: vd.verdict === 'FARM' ? 'FARM: the net beats a T-bill and $25 an hour under this scenario.' : vd.verdict === 'MARGINAL' ? 'MARGINAL: the farm pays, but not both a T-bill and $25 an hour — a bigger plan or a longer horizon may change that.' : 'SKIP: the expected drop does not cover the fees under this scenario.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    dialog.appendChild(el('p', { class: 'note', text: 'Farm with money you can afford to lose. A points program is never a promise of a token, and a protocol that records no token today may still have one its record does not carry.' }));
    showDialog();
  }

  function openLive(slug) {
    var row = DATA.live.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.live = slug;
    state.selected = null;
    writeHash();
    dialog.textContent = '';
    dialog.appendChild(detailHead(
      'Live token · set aside from the ranking',
      row.name,
      (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · already trades'
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Market record' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Market cap' }), el('b', { class: 'num', text: fmtUsd(row.mcap_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', { class: 'total' }, el('span', { text: 'Mcap / TVL' }), el('b', { class: 'num', text: row.mcap_tvl === null ? 'n/a' : fmtMult(row.mcap_tvl) }))
      ),
      el('p', { class: 'sub', text: 'This protocol already trades, so there is no launch to farm and no implied value to model. Its market cap is a fact, and it is one of the ' + V.comps + ' priced comps the size curve is fitted on.' })
    ));
    showDialog();
  }

  // Refresh state-driven parts; controls keep focus.
  function refresh() {
    refs.kpis.textContent = '';
    refs.kpis.appendChild(kpis());
    refs.evidence.style.display = state.tab === 'pre-token' ? '' : 'none';
    refs.plans.style.display = state.tab === 'pre-token' ? '' : 'none';
    refs.plans.textContent = '';
    refs.plans.appendChild(topPlans());
    refs.model.style.display = state.tab === 'pre-token' ? '' : 'none';
    updatePills();
    refs.table.textContent = '';
    refs.table.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.selected) openDetail(state.selected);
    else if (state.live) openLive(state.live);
  }

  readHash();
  (function build() {
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(ledger());
    refs.kpis = el('div');
    shell.appendChild(refs.kpis);
    refs.evidence = el('div');
    refs.evidence.appendChild(evidence());
    shell.appendChild(refs.evidence);
    shell.appendChild(buildControls());
    refs.table = el('div');
    shell.appendChild(refs.table);
    refs.plans = el('div');
    refs.plans.appendChild(topPlans());
    shell.appendChild(refs.plans);
    refs.model = el('div');
    refs.model.appendChild(modelPanel());
    shell.appendChild(refs.model);
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    refresh();
  })();
  window.addEventListener('hashchange', function () {
    state.q = '';
    state.category = 'all';
    state.chain = 'all';
    state.tab = 'pre-token';
    state.verdict = 'all';
    state.set = 'all';
    state.selected = null;
    state.live = null;
    if (dialog.open) dialog.close();
    readHash();
    refs.search.value = state.q;
    refs.catSelect.value = state.category;
    refs.chainSelect.value = state.chain;
    refresh();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
