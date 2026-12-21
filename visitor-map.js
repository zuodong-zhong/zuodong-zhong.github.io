(() => {
  const root = document.querySelector('.visitor-map');
  if (!root) return;

  const status = root.querySelector('[data-visitor-status]');
  const regions = root.querySelector('[data-visitor-regions]');
  const points = root.querySelector('[data-visitor-points]');
  const countries = root.querySelector('[data-visitor-countries]');
  const compactCount = root.querySelector('[data-visitor-count]');
  const beacon = root.querySelector('[data-visitor-beacon]');
  const card = root.querySelector('.visitor-map-card');
  const toggle = root.querySelector('.visitor-map-toggle');
  const drawer = root.querySelector('.visitor-map-drawer');
  const inner = root.querySelector('.visitor-map-drawer-inner');
  const retry = root.querySelector('[data-visitor-retry]');
  // The regions folded into "+N more" open in a small panel on hover, focus or tap. It lives in the
  // top layer (a manual popover), so the drawer's overflow clip and the card's hover lift cannot cut it.
  const extra = document.createElement('div');
  extra.className = 'visitor-map-extra';
  extra.id = 'visitor-map-extra';
  extra.setAttribute('role', 'tooltip');
  extra.setAttribute('popover', 'manual');
  const canPop = typeof extra.showPopover === 'function';
  if (canPop) root.append(extra);
  const configured = document.querySelector('meta[name="visitor-map-endpoint"]')?.content.trim();
  let endpoint;
  try {
    const url = new URL(configured);
    if (url.protocol === 'https:' && !url.username && !url.password) endpoint = url.origin;
  } catch { /* A missing service never falls back to another site's visitor data. */ }

  let state = endpoint ? 'loading' : 'unavailable';
  let data;
  let rows = [];
  let labels = { full: '', short: '' };
  let loading = false;
  let open = false;
  const text = (en, zh) => document.documentElement.lang.startsWith('zh') ? zh : en;

  function render() {
    const locale = document.documentElement.lang;
    const number = new Intl.NumberFormat(locale);
    const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
    const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([locale], { type: 'region' }) : null;
    const countryName = (code) => code === 'ZZ' ? text('Unknown location', '未知位置') : names?.of(code) || code;
    // The region grid uses short names ("US", "UK"); the full name stays in the tooltip.
    const shortNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([locale], { type: 'region', style: 'short' }) : null;
    const shortName = (code) => code === 'ZZ' ? countryName(code) : shortNames?.of(code) || countryName(code);
    status.textContent = {
      loading: text('Loading visitor statistics…', '正在加载访客统计…'),
      unavailable: text('Visitor statistics are not available yet.', '访客统计暂未开放。'),
      error: text('Visitor statistics could not be loaded.', '暂时无法加载访客统计。'),
      empty: text('The first visitor will appear here soon.', '访客足迹将从这里开始。'),
      ready: '',
    }[state];
    retry.hidden = state !== 'error';
    regions.textContent = '';
    labels = { full: '', short: '' };
    rows = [];
    compactCount.textContent = data
      ? compact.format(data.total)
      : state === 'error' || state === 'unavailable' ? '!' : '—';
    beacon.setAttribute('data-state', state);
    toggle.setAttribute('title', status.textContent || text('View visitor statistics', '查看地区统计'));
    if (!data) { if (open) fit(); return; }

    const count = data.countries.filter(({ country }) => country !== 'ZZ').length;
    toggle.setAttribute('title', text(
      `${number.format(data.total)} ${data.total === 1 ? 'visit' : 'visits'} · ${number.format(count)} ${count === 1 ? 'region' : 'regions'}`,
      `${number.format(data.total)} 次访问 · ${number.format(count)} 个地区`,
    ));
    const month = data.since
      ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${data.since}T00:00:00Z`))
      : '';
    const short = text(`${number.format(count)} ${count === 1 ? 'region' : 'regions'}`, `${number.format(count)} 个地区`);
    labels = { full: month ? text(`${short} · since ${month}`, `${short} · 自 ${month} 起`) : short, short };
    regions.textContent = labels.full;
    regions.setAttribute('title', text(
      'Locations are approximate. Repeat visits in the same tab within 30 minutes count once.',
      '按大致位置汇总；同一标签页 30 分钟内的重复访问计为一次。',
    ));

    // Most visited first; an unknown location, if any, goes last.
    rows = [...data.countries]
      .sort((a, b) => (a.country === 'ZZ') - (b.country === 'ZZ') || b.visits - a.visits)
      .map(({ country, visits }) => ({
        name: shortName(country), full: countryName(country), visits: (visits < 1000 ? number : compact).format(visits),
      }));
    if (open) fit();

    points.replaceChildren(...data.locations.map(({ country, latitude, longitude, visits }) => {
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      marker.setAttribute('transform', `translate(${(longitude + 180) * 2} ${(90 - latitude) * 2})`);
      const radius = Math.min(10, 5 + Math.log2(visits + 1));
      for (const [kind, r] of [['halo', radius + 6], ['ring', radius + 2], ['dot', radius * .6]]) {
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('class', `visitor-map-${kind}`);
        circle.setAttribute('r', r);
        marker.append(circle);
      }
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = text(`${countryName(country)} · ${number.format(visits)} visits`, `${countryName(country)} · ${number.format(visits)} 次访问`);
      marker.append(title);
      return marker;
    }));
  }

  // Width the drawer may take without crowding the copyright text beside the card.
  function room() {
    const footer = root.parentElement;
    const info = footer?.querySelector('.footer-info');
    const layout = getComputedStyle(footer);
    const sideBySide = layout.gridTemplateColumns.trim().split(/\s+/).length > 1;
    let used = 0;
    if (sideBySide && info) {
      // Measure each line unwrapped, so an already-squeezed line cannot make the drawer grow further.
      for (const line of info.children) {
        const previous = line.style.whiteSpace;
        line.style.whiteSpace = 'nowrap';
        const range = document.createRange();
        range.selectNodeContents(line);
        used = Math.max(used, range.getBoundingClientRect().width);
        line.style.whiteSpace = previous;
      }
      used += parseFloat(layout.columnGap) || 0;
    }
    return Math.max(0, footer.clientWidth - used - (card.offsetWidth - drawer.offsetWidth) - 8);
  }

  // Regions fill a grid of equal columns, two rows, at most five columns (ten cells).
  // Every column takes the width of the widest entry (capped), so names and counts line up.
  // Columns are added only while they fit beside the copyright text. When there are more regions
  // than cells, the last cell becomes "+N more" and lists the rest in a panel on hover, focus or tap. With room for a
  // single column, it shows the top two and lets the region count in the heading speak.
  function fit() {
    hideExtra();
    const space = room();
    inner.style.maxWidth = `${space}px`;
    const grid = getComputedStyle(countries);
    const cap = parseFloat(grid.getPropertyValue('--column-max')) || 112;
    const gap = parseFloat(grid.columnGap) || 0;
    const box = getComputedStyle(inner);
    const padding = parseFloat(box.paddingLeft) + parseFloat(box.paddingRight);
    const cell = ({ name, full, visits }) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      const count = document.createElement('strong');
      label.textContent = name;
      label.setAttribute('title', full);
      count.textContent = visits;
      li.append(label, count);
      return li;
    };
    const more = (hidden) => {
      const li = document.createElement('li');
      li.setAttribute('class', 'visitor-map-more');
      li.textContent = text(`+${hidden.length} more`, `另有 ${hidden.length} 个`);
      const list = hidden.map(({ full, visits }) => `${full} ${visits}`).join(' · ');
      if (!canPop) { li.setAttribute('title', list); return li; }
      li.tabIndex = 0;
      li.setAttribute('aria-label', `${li.textContent}: ${list}`);
      li.addEventListener('mouseenter', () => showExtra(li, hidden));
      li.addEventListener('mouseleave', hideExtra);
      li.addEventListener('focus', () => showExtra(li, hidden));
      li.addEventListener('blur', hideExtra);
      li.addEventListener('click', () => (extra.matches(':popover-open') ? hideExtra() : showExtra(li, hidden)));
      return li;
    };

    // Measure every entry that could appear, laid out on one line at its natural width.
    const candidates = rows.slice(0, 10).map(cell);
    if (rows.length > 10) candidates.push(more(rows.slice(9)));
    countries.setAttribute('style', `--columns: ${Math.max(1, candidates.length)}; --column: max-content`);
    countries.replaceChildren(...candidates);
    const widest = Math.ceil(Math.max(0, ...candidates.map((li) => li.getBoundingClientRect().width)));
    const column = Math.min(cap, widest);

    const fitting = Math.floor((space - padding + gap) / (column + gap));
    const columns = Math.max(1, Math.min(5, fitting, Math.ceil(rows.length / 2)));
    const cells = columns * 2;
    const fold = columns > 1 && rows.length > cells;
    const shown = fold ? cells - 1 : Math.min(rows.length, cells);
    const items = rows.slice(0, shown).map(cell);
    if (fold) items.push(more(rows.slice(shown)));
    items.forEach((item, index) => { if (index % columns) item.classList.add('is-ruled'); });
    countries.setAttribute('style', `--columns: ${columns}; --column: ${column}px`);
    countries.replaceChildren(...items);

    regions.textContent = labels.full;
    if (regions.scrollWidth > regions.clientWidth + 1) regions.textContent = labels.short;
    if (open) drawer.style.width = `${Math.min(inner.scrollWidth, space)}px`;
  }

  // Lists the folded regions just above the card, centred on their "+N more" cell (below the card
  // if there is no room above), in the grid's own style: full name on the left, count on the right.
  function showExtra(anchor, hidden) {
    if (!canPop) return;
    const list = document.createElement('ol');
    list.append(...hidden.map(({ full, visits }) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      const count = document.createElement('strong');
      label.textContent = full;
      count.textContent = visits;
      li.append(label, count);
      return li;
    }));
    extra.replaceChildren(list);
    if (!extra.matches(':popover-open')) extra.showPopover();
    const cell = anchor.getBoundingClientRect();
    const edge = card.getBoundingClientRect();
    const box = extra.getBoundingClientRect();
    const left = Math.min(Math.max(8, cell.left + cell.width / 2 - box.width / 2), innerWidth - box.width - 8);
    const top = edge.top - box.height - 6 >= 8 ? edge.top - box.height - 6 : edge.bottom + 6;
    extra.style.left = `${Math.round(left)}px`;
    extra.style.top = `${Math.round(top)}px`;
  }

  function hideExtra() {
    if (canPop && extra.matches(':popover-open')) extra.hidePopover();
  }

  function setOpen(next) {
    open = next;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      // Show the drawer in its closed style first (fit() measures, which commits that style),
      // so both the widening and the text fade-in start from zero.
      drawer.hidden = false;
      drawer.style.width = '0px';
      fit();
      card.classList.add('is-open');
      return;
    }
    hideExtra();
    card.classList.remove('is-open');
    drawer.style.width = '0px';
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => { if (!open) drawer.hidden = true; }, still ? 0 : 440);
  }

  function validData(value) {
    const count = (n) => Number.isSafeInteger(n) && n >= 0;
    const region = (row) => /^[A-Z]{2}$/.test(row.country) && count(row.visits);
    return value && count(value.total)
      && (value.since === null || /^\d{4}-\d{2}-\d{2}$/.test(value.since))
      && Array.isArray(value.countries) && value.countries.length <= 300 && value.countries.every(region)
      && Array.isArray(value.locations) && value.locations.length <= 1000
      && value.locations.every((row) => region(row) && Number.isFinite(row.latitude) && Math.abs(row.latitude) <= 90
        && Number.isFinite(row.longitude) && Math.abs(row.longitude) <= 180);
  }

  async function load() {
    if (!endpoint || loading) return;
    loading = true;
    state = 'loading';
    render();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`${endpoint}/stats`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal });
      if (!response.ok) throw new Error('Visitor service unavailable');
      const result = await response.json();
      if (!validData(result)) throw new Error('Invalid visitor statistics');
      data = result;
      state = data.total ? 'ready' : 'empty';
    } catch {
      state = 'error';
    } finally {
      clearTimeout(timeout);
      loading = false;
      render();
    }
  }

  // analytics.js processes ?analytics=off and storage failures before setting this flag.
  // Reading /stats never counts as a visit, including for excluded browsers.
  async function track() {
    if (!endpoint || window.homepageAnalyticsAllowed !== true || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    try {
      const key = 'homepage-visitor-session';
      const now = Date.now();
      let session;
      try { session = JSON.parse(sessionStorage.getItem(key)); } catch { /* Start a new session if the saved value is malformed. */ }
      if (!session || !/^[a-f0-9-]{36}$/i.test(session.id) || !Number.isFinite(session.startedAt)
        || now - session.startedAt >= 30 * 60 * 1000 || session.startedAt > now) {
        session = { id: crypto.randomUUID(), startedAt: now };
        sessionStorage.setItem(key, JSON.stringify(session));
      }
      await fetch(`${endpoint}/track`, {
        method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: session.id }),
      });
    } catch { /* Tracking must never interfere with reading the homepage. */ }
  }

  toggle.addEventListener('click', () => setOpen(!open));
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    if (canPop && extra.matches(':popover-open')) { hideExtra(); return; }
    setOpen(false);
    toggle.focus();
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => { if (open) fit(); }).observe(root.parentElement);
  }

  window.addEventListener('scroll', hideExtra, { passive: true });
  retry.addEventListener('click', load);
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
  track();
  if (endpoint) {
    if (typeof IntersectionObserver === 'function') {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); load(); }
      }, { rootMargin: '300px' });
      observer.observe(root);
    } else load();
  }
})();
