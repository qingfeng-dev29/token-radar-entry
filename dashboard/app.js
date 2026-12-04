// Token Radar's dashboard (model radar-3). It reads window.RADAR (written beside dashboard/ by
// main.ts from the same board.json the gate checks) and renders three views: the ranked board,
// a per-protocol detail view, and the method view that shows the held-out fit the values were
// priced with and the peer multiples they were learned from. A fourth list, Already trading,
// keeps the live-token protocols apart from the ranked board. No network: every byte it shows
// is in data.js, and every figure on a detail page is the figure board.json carries.
(function () {
  'use strict';
  var R = window.RADAR;
  var main = document.getElementById('board');
  if (!R || !main) return;

  /* ---------- formatting ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) {
    if (v == null) return '—';
    var a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e7) return '$' + (v / 1e6).toFixed(0) + 'M';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
    return '$' + v;
  }
  function pct(v) {
    if (v == null) return '<span class="flat">—</span>';
    var cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function ageText(days) {
    if (days == null) return '—';
    if (days < 365) return days + 'd';
    return Math.floor(days / 365) + 'y ' + (days % 365) + 'd';
  }
  function mult(x) { return '×' + Number(x).toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0'); }
  function chainsText(chains) {
    if (!chains || chains.length === 0) return '—';
    if (chains.length <= 3) return esc(chains.join(', '));
    return esc(chains.slice(0, 3).join(', ')) + ' +' + (chains.length - 3);
  }

  /* ---------- shared chrome ---------- */
  function header(active, compact) {
    var nav = function (hash, label) {
      return '<a href="' + hash + '"' + (active === hash ? ' class="on"' : '') + '>' + label + '</a>';
    };
    return '<div class="wrap">' +
      '<div class="masthead"><h1>TOKEN RADAR<span class="dot">.</span></h1>' +
      '<span class="tag">Pre-token protocols, ranked by what a launch would be worth</span>' +
      '<span class="asof">snapshot ' + esc(R.as_of) + ' · model ' + esc(R.model_version) + '</span></div>' +
      (compact ? '' : '<div class="stats">' +
      '<div class="stat"><b>' + R.board_size + '</b><span>protocols ranked</span></div>' +
      '<div class="stat"><b>' + R.watchlist_size + ' / ' + R.watchlist_size + '</b><span>watchlist covered</span></div>' +
      '<div class="stat"><b>' + R.early_size + '</b><span>early finds below the floor</span></div>' +
      '<div class="stat"><b>' + R.global_multiple.toFixed(3) + '</b><span>median live mcap / TVL</span></div>' +
      '</div>' +
      '<div class="model-line"><b>How a value is derived:</b> each protocol is priced off the protocols in its category ' +
      'whose token already trades — <span class="formula">implied = TVL × peer multiple × growth</span> — ' +
      'with both constants <b>fitted on the live protocols and tested held-out twice</b> (the full fit is on the Method page), ' +
      'and every multiplier printed on its detail page. A protocol here <b>records no token</b> on DefiLlama; ' +
      'that is a statement about the record, not a promise that a token is coming.</div>') +
      '<div class="nav">' + nav('#/', 'Ranked board') + nav('#/live', 'Already trading') + nav('#/method', 'Method &amp; peer multiples') + '</div>';
  }
  function footer() {
    return '<footer>Data: ' + esc(R.source) + '. The board holds every protocol that records no token and is not a ' +
      'wrapped, staked or bridged product of one that trades — the snapshot watchlist of ' + R.watchlist_size + ' at or above the ' +
      money(R.floor_usd) + ' floor, plus ' + R.early_size + ' early protocols below it. Implied values are this radar\u2019s own model ' +
      'output: what a token would be worth if the protocol\u2019s record stayed as it is. They are not predictions, and no value here ' +
      'is a claim by anyone but this page\u2019s model.</footer></div>';
  }

  /* ---------- board view ---------- */
  var state = { q: '', cat: '', chain: '', wl: false, min: 0, sort: 'rank', dir: 1 };
  function parseBoardParams(qs) {
    var p = new URLSearchParams(qs || '');
    state.q = p.get('q') || '';
    state.cat = p.get('cat') || '';
    state.chain = p.get('chain') || '';
    state.wl = p.get('wl') === '1';
    state.min = Number(p.get('min') || 0);
    state.sort = p.get('sort') || 'rank';
    state.dir = p.get('dir') === '-1' ? -1 : 1;
  }
  function categories() {
    var seen = {};
    R.rows.forEach(function (r) { if (r.category) seen[r.category] = 1; });
    return Object.keys(seen).sort();
  }
  function allChains() {
    var seen = {};
    R.rows.forEach(function (r) { r.chains.forEach(function (c) { seen[c] = 1; }); });
    return Object.keys(seen).sort();
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return R.rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.min && r.tvl_usd < state.min) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  var SORTS = {
    rank: function (a, b) { return a.rank - b.rank; },
    name: function (a, b) { return a.name < b.name ? -1 : 1; },
    tvl: function (a, b) { return a.tvl_usd - b.tvl_usd; },
    change: function (a, b) { return (a.change_7d == null ? -1e9 : a.change_7d) - (b.change_7d == null ? -1e9 : b.change_7d); },
    age: function (a, b) { return (a.age_days == null ? -1 : a.age_days) - (b.age_days == null ? -1 : b.age_days); },
    multiple: function (a, b) { return a.peer_multiple - b.peer_multiple; },
    odds: function (a, b) { return a.launch_odds - b.launch_odds; },
    value: function (a, b) { return a.implied_value_usd - b.implied_value_usd; }
  };
  function th(key, label, cls) {
    var on = state.sort === key;
    var arr = on ? (state.dir === 1 ? ' ▴' : ' ▾') : '';
    return '<th class="' + (cls || '') + '" data-sort="' + key + '">' + label + (on ? '<span class="arr">' + arr + '</span>' : '') + '</th>';
  }
  function renderBoard() {
    var rows = filtered().sort(function (a, b) { return SORTS[state.sort](a, b) * state.dir; });
    var catOpts = '<option value="">All categories</option>' + categories().map(function (c) {
      return '<option' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chainOpts = '<option value="">All chains</option>' + allChains().map(function (c) {
      return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var minOpts = [[0, 'Any TVL'], [1e7, 'TVL ≥ $10M'], [5e7, 'TVL ≥ $50M'], [2.5e8, 'TVL ≥ $250M'], [1e9, 'TVL ≥ $1B']].map(function (m) {
      return '<option value="' + m[0] + '"' + (state.min === m[0] ? ' selected' : '') + '>' + m[1] + '</option>';
    }).join('');
    var body = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"><td class="rank">' + r.rank + '</td>' +
        '<td class="l"><span class="pname">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') +
        '<span class="pcat">' + esc(r.category || 'Uncategorised') + '</span></td>' +
        '<td class="l chains hideS">' + chainsText(r.chains) + '</td>' +
        '<td>' + money(r.tvl_usd) + '</td><td>' + pct(r.change_7d) + '</td>' +
        '<td class="hideS">' + ageText(r.age_days) + '</td>' +
        '<td class="hideS">' + r.peer_multiple.toFixed(2) + '</td>' +
        '<td class="hideS">' + Math.round(r.launch_odds * 100) + '%</td>' +
        '<td class="value">' + money(r.implied_value_usd) + '</td></tr>';
    }).join('');
    main.innerHTML = header('#/') +
      '<div class="controls">' +
      '<input type="search" id="q" placeholder="Search name or category" value="' + esc(state.q) + '">' +
      '<select id="cat">' + catOpts + '</select>' +
      '<select id="chain">' + chainOpts + '</select>' +
      '<select id="min">' + minOpts + '</select>' +
      '<label class="check"><input type="checkbox" id="wl"' + (state.wl ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count">' + rows.length + ' of ' + R.board_size + ' shown</span></div>' +
      (rows.length === 0 ? '<div class="empty">No protocol matches those filters.</div>' :
        '<table class="board"><thead><tr>' + th('rank', '#', 'l') + th('name', 'Protocol', 'l') +
        '<th class="l hideS">Chains</th>' + th('tvl', 'TVL') + th('change', '7d') + th('age', 'Age', 'hideS') +
        th('multiple', 'Peer ×', 'hideS') + th('odds', 'Launch odds', 'hideS') + th('value', 'Implied value') + '</tr></thead><tbody>' + body + '</tbody></table>') +
      footer();
    bindBoard();
    main.setAttribute('aria-busy', 'false');
  }
  function syncHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.cat) p.set('cat', state.cat);
    if (state.chain) p.set('chain', state.chain);
    if (state.wl) p.set('wl', '1');
    if (state.min) p.set('min', String(state.min));
    if (state.sort !== 'rank') p.set('sort', state.sort);
    if (state.dir === -1) p.set('dir', '-1');
    var s = p.toString();
    history.replaceState(null, '', '#/' + (s ? '?' + s : ''));
  }
  function bindBoard() {
    var q = document.getElementById('q');
    q.addEventListener('input', function () { state.q = q.value; syncHash(); renderBoardSoft(); });
    document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; syncHash(); renderBoard(); });
    document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; syncHash(); renderBoard(); });
    document.getElementById('min').addEventListener('change', function (e) { state.min = Number(e.target.value); syncHash(); renderBoard(); });
    document.getElementById('wl').addEventListener('change', function (e) { state.wl = e.target.checked; syncHash(); renderBoard(); });
    Array.prototype.forEach.call(main.querySelectorAll('th[data-sort]'), function (el) {
      el.addEventListener('click', function () {
        var k = el.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = (k === 'name') ? 1 : -1; if (k === 'rank') state.dir = 1; }
        syncHash(); renderBoard();
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('tr[data-slug]'), function (el) {
      el.addEventListener('click', function () { location.hash = '#/p/' + el.getAttribute('data-slug'); });
    });
  }
  // Re-render on search typing without stealing focus from the search box.
  function renderBoardSoft() {
    var active = document.activeElement;
    renderBoard();
    if (active && active.id === 'q') {
      var q2 = document.getElementById('q');
      q2.focus();
      q2.setSelectionRange(q2.value.length, q2.value.length);
    }
  }

  /* ---------- detail view ---------- */
  function renderDetail(slug) {
    var r = null;
    R.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) { renderBoard(); return; }
    var peer = null;
    R.peers.forEach(function (p) { if (p.category === (r.category || '(uncategorised)')) peer = p; });
    var base = r.tvl_usd * r.peer_multiple;
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var peerRows = peer ? peer.peers.map(function (p) {
      return '<tr><td class="l">' + esc(p.name) + '</td><td>' + money(p.mcap_usd) + '</td><td>' + money(p.tvl_usd) + '</td><td>' + p.multiple.toFixed(2) + '</td></tr>';
    }).join('') : '';
    main.innerHTML = header('', true) +
      '<a class="back" href="#/">← Back to the board</a>' +
      '<div class="detail-head"><h2>' + esc(r.name) + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + '</h2>' +
      '<div class="sub">' + esc(r.category || 'Uncategorised') + ' · rank #' + r.rank + ' of ' + R.board_size + ' · records no token</div></div>' +
      '<div class="grid">' +
      '<div class="cell"><span>Implied value</span><b class="value">' + money(r.implied_value_usd) + '</b></div>' +
      '<div class="cell"><span>TVL</span><b>' + money(r.tvl_usd) + '</b></div>' +
      '<div class="cell"><span>7d TVL change</span><b>' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b></div>' +
      '<div class="cell"><span>Running with no token</span><b>' + ageText(r.age_days) + '</b></div>' +
      '<div class="cell"><span>Launch odds</span><b>' + Math.round(r.launch_odds * 100) + '%</b></div>' +
      '<div class="cell"><span>Tracked since</span><b>' + esc(r.listed_at || '—') + '</b></div>' +
      '</div>' +
      '<h3 class="sect">How this value is derived</h3>' +
      '<table class="calc">' +
      '<tr><td>TVL <span class="why">— the protocol\u2019s own figure in the snapshot</span></td><td class="n">' + money(r.tvl_usd) + '</td></tr>' +
      '<tr><td>Peer multiple <span class="why">— median mcap/TVL of ' + (peer ? peer.live_count + ' live ' + esc(peer.category) + ' protocols, shrunk toward the market median with the fitted shrink k = ' + R.fit.shrink_k : 'no live peer in this category, so the market median') + '</span></td><td class="n">' + mult(r.peer_multiple) + '</td></tr>' +
      '<tr><td>Base value</td><td class="n">' + money(Math.round(base)) + '</td></tr>' +
      '<tr><td>Growth <span class="why">— 7d TVL change through a saturating curve with the fitted weight ' + R.fit.growth_weight + ', so one wild week cannot dominate</span></td><td class="n">' + mult(r.growth_multiplier) + '</td></tr>' +
      '<tr class="total"><td>Implied value</td><td class="n">' + money(r.implied_value_usd) + '</td></tr></table>' +
      '<p class="note">Launch odds ' + Math.round(r.launch_odds * 100) + '%: the share of protocols that already have a token in this protocol\u2019s ' +
      'age bucket, blended with the share in its category — read off the snapshot\u2019s own record (the table is on the Method page). ' +
      'Odds never move the ranking; they say where the wait is likeliest to end in a launch.</p>' +
      (peer ? '<h3 class="sect">The live peers behind the multiple</h3>' +
        '<table class="peers"><thead><tr><th class="l">' + esc(peer.category) + ' — already trading</th><th>Market cap</th><th>TVL</th><th>mcap / TVL</th></tr></thead><tbody>' + peerRows + '</tbody></table>' +
        '<p class="note">Category median ' + peer.median_multiple.toFixed(2) + ' across ' + peer.live_count + ' live protocols, applied at ' + peer.applied_multiple.toFixed(2) + ' after shrinkage toward the market median of ' + R.global_multiple.toFixed(2) + '.</p>' : '') +
      '<h3 class="sect">How to farm it</h3><ol class="plan">' + steps + '</ol>' +
      '<p class="note">The plan follows the protocol\u2019s own record: the playbook from its category, the gas from its first chain, ' +
      'the capital from its TVL tier, the holding window from its age. Costs are planning figures, not quotes.</p>' +
      footer();
    main.setAttribute('aria-busy', 'false');
    window.scrollTo(0, 0);
  }

  /* ---------- live view ---------- */
  function renderLive() {
    var body = R.live.map(function (p) {
      return '<tr><td class="l"><span class="pname">' + esc(p.name) + '</span><span class="pcat">' + esc(p.category || 'Uncategorised') + '</span></td>' +
        '<td class="l chains hideS">' + chainsText(p.chains) + '</td>' +
        '<td>' + money(p.tvl_usd) + '</td><td>' + money(p.mcap_usd) + '</td><td>' + pct(p.change_7d) + '</td>' +
        '<td>' + (p.multiple == null ? '—' : p.multiple.toFixed(2)) + '</td></tr>';
    }).join('');
    main.innerHTML = header('#/live') +
      '<p class="note">These protocols\u2019 tokens <b>already trade</b>, so no model prices them: the market does. They are shown apart ' +
      'from the ranked board, and they are the evidence the board\u2019s multiples are learned from — each category\u2019s multiple is the ' +
      'median of its live members\u2019 market cap over TVL, shrunk toward the market median.</p>' +
      '<table class="board"><thead><tr><th class="l">Protocol</th><th class="l hideS">Chains</th><th>TVL</th><th>Market cap</th><th>7d</th><th>mcap / TVL</th></tr></thead><tbody>' + body + '</tbody></table>' +
      footer();
    main.setAttribute('aria-busy', 'false');
  }

  /* ---------- method view ---------- */
  function renderMethod() {
    var m = R.model;
    var f = R.fit;
    var peerRows = R.peers.map(function (p) {
      return '<tr><td class="l">' + esc(p.category) + '</td><td>' + p.live_count + '</td><td>' + p.median_multiple.toFixed(2) + '</td><td>' + p.applied_multiple.toFixed(2) + '</td></tr>';
    }).join('');
    var fitRows = f.rows.map(function (x) {
      return '<tr' + (x.chosen ? ' class="total"' : '') + '><td>' + x.shrink_k + '</td><td>' + x.growth_weight + '</td><td>' +
        x.split_errors[0].toFixed(3) + '</td><td>' + x.split_errors[1].toFixed(3) + '</td><td>' + x.mean_error.toFixed(3) + '</td><td>' +
        (x.chosen ? 'chosen' : '') + '</td></tr>';
    }).join('');
    var oddsRows = R.odds_buckets.map(function (b) {
      return '<tr><td class="l">' + esc(b.label) + '</td><td>' + b.live + ' / ' + b.total + '</td><td>' + Math.round(b.share * 100) + '%</td></tr>';
    }).join('');
    main.innerHTML = header('#/method') +
      '<h3 class="sect">The model, stated in full</h3>' +
      '<p class="note"><b>Universe.</b> Every protocol in the snapshot that records no token (no market cap, no CoinGecko id, no symbol) ' +
      'and is not a wrapped, staked or bridged product of a token that trades — the watchlist\u2019s own product tests (the six product ' +
      'categories, version-marked names, wrapped/staked names, exchange prefixes) applied to all 758 protocols with no TVL floor. ' +
      'That leaves ' + R.board_size + ' ranked protocols, all ' + R.watchlist_size + ' watchlist members among them.</p>' +
      '<p class="note"><b>Value.</b> <span class="formula" style="font-family:var(--mono);color:var(--signal)">implied = TVL × m(category) × (1 + g·tanh(Δ7d/' + m.growth_scale + '))</span>, ' +
      'where m(category) is the median market-cap/TVL of the category\u2019s live protocols, shrunk toward the market median of ' + R.global_multiple.toFixed(2) +
      ' by m = (n·median + k·market) / (n + k), and capped at 3.00 so a thin category cannot explode the board. ' +
      'No protocol name is read anywhere in the model: the same function prices every row, and every row of board.json carries its own ' +
      'multipliers so the value can be re-derived from the snapshot alone.</p>' +
      '<p class="note"><b>The fit.</b> The pair (k, g) is not chosen by hand. The ' + f.live_count + ' live-token protocols are split in half ' +
      'twice (two fixed seeds); each half is priced from the other half\u2019s multiples, and the pair with the lowest mean median ' +
      '|log10 error| across both splits — <b>k = ' + f.shrink_k + ', g = ' + f.growth_weight + '</b> — prices the board. The whole grid:</p>' +
      '<table class="peers"><thead><tr><th>Shrink k</th><th>Growth g</th><th>Split 1 error</th><th>Split 2 error</th><th>Mean</th><th></th></tr></thead><tbody>' + fitRows + '</tbody></table>' +
      '<p class="note"><b>Terms the test rejected.</b> A maturity factor on age and a reach factor on chain count were put through the same ' +
      'two splits and made the held-out error worse, so neither is in the value model. Age and chains still work where the record supports ' +
      'them: the farm plans (holding window, gas) and the launch odds below.</p>' +
      '<p class="note"><b>Launch odds.</b> Each row\u2019s odds blend its age bucket\u2019s token share with its category\u2019s token share, ' +
      'both read off the snapshot and smoothed toward the all-snapshot share. Odds never move the ranking.</p>' +
      '<table class="peers"><thead><tr><th class="l">Age bucket</th><th>Already have a token</th><th>Share</th></tr></thead><tbody>' + oddsRows + '</tbody></table>' +
      '<p class="note"><b>Farm plans.</b> Each plan is generated from the protocol\u2019s record: a playbook by category, gas by first chain, ' +
      'capital by TVL tier ($25 under $10M of TVL up to $200 at $1B), and a holding window by age (75 days under six months old, down to 30 past two years).</p>' +
      '<h3 class="sect">Peer multiples by category</h3>' +
      '<table class="peers"><thead><tr><th class="l">Category</th><th>Live peers</th><th>Median mcap / TVL</th><th>Applied</th></tr></thead><tbody>' + peerRows + '</tbody></table>' +
      footer();
    main.setAttribute('aria-busy', 'false');
  }

  /* ---------- router ---------- */
  function route() {
    var h = location.hash || '#/';
    var parts = h.replace(/^#\//, '').split('?');
    var path = parts[0] || '';
    if (path.indexOf('p/') === 0) { renderDetail(decodeURIComponent(path.slice(2))); return; }
    if (path === 'live') { renderLive(); return; }
    if (path === 'method') { renderMethod(); return; }
    parseBoardParams(parts[1] || '');
    renderBoard();
  }
  window.addEventListener('hashchange', route);
  route();
})();
