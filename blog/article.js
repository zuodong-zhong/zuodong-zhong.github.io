(() => {
  const article = document.querySelector('.article-content');
  if (!article) return;
  document.documentElement.classList.add('article-js');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Figures fade in once loaded ----------
  const figureImages = [...article.querySelectorAll('figure img')];
  figureImages.forEach((img) => {
    const done = () => img.classList.add('is-loaded');
    if (img.complete) done();
    else {
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }
  });

  // ---------- Figures open larger on click ----------
  if (figureImages.length && typeof HTMLDialogElement === 'function') {
    const box = document.createElement('dialog');
    box.className = 'article-lightbox';
    box.setAttribute('aria-label', '查看大图');
    box.innerHTML = '<button type="button" aria-label="关闭">×</button><img alt=""><p></p>';
    document.body.appendChild(box);
    const boxImage = box.querySelector('img');
    const boxCaption = box.querySelector('p');
    let opener = null;
    const close = () => { if (box.open) box.close(); };
    box.addEventListener('close', () => { boxImage.removeAttribute('src'); opener?.focus({ preventScroll: true }); });
    box.addEventListener('click', (event) => { if (event.target === box || event.target === boxImage) close(); });
    box.querySelector('button').addEventListener('click', close);
    figureImages.forEach((img) => {
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', `放大查看：${img.alt || '插图'}`);
      const open = () => {
        opener = img;
        boxImage.src = img.currentSrc || img.src;
        boxImage.alt = img.alt;
        const caption = img.closest('figure')?.querySelector('figcaption');
        boxCaption.textContent = caption ? caption.textContent : '';
        boxCaption.hidden = !caption;
        box.showModal();
      };
      img.addEventListener('click', open);
      img.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
      });
    });
  }

  // ---------- Wide screens: notes and paper links sit in the margin beside the paragraph they follow ----------
  const marginNotes = [...article.querySelectorAll('.editor-note, .reference-card')];
  const marginLayout = window.matchMedia('(min-width: 1120px)');

  function placeMarginNotes() {
    const on = marginLayout.matches && marginNotes.length > 0;
    article.classList.toggle('has-margin-notes', on);
    if (!on) { article.style.removeProperty('min-height'); return; }
    const base = article.getBoundingClientRect().top;
    let floor = 0;
    marginNotes.forEach((note) => {
      // Level with the paragraph (or heading) just before it; a note that would overlap the one above moves down.
      let anchor = note.previousElementSibling;
      while (anchor && (marginNotes.includes(anchor) || !anchor.offsetHeight)) anchor = anchor.previousElementSibling;
      const top = (anchor || note.parentElement).getBoundingClientRect().top - base + 4;
      const y = Math.round(Math.max(top, floor));
      note.style.setProperty('--note-y', `${y}px`);
      floor = y + note.offsetHeight + 20;
    });
    // A long note near the end must not run into the page footer.
    const last = [...article.children].reverse().find((child) => !marginNotes.includes(child) && child.offsetHeight);
    const contentBottom = last ? last.getBoundingClientRect().bottom - base : 0;
    if (floor > contentBottom) article.style.minHeight = `${Math.ceil(floor)}px`;
    else article.style.removeProperty('min-height');
  }

  // ---------- Header chapters: mark the chapter being read ----------
  const nav = document.querySelector('[data-contents]');
  const entries = nav ? [...nav.querySelectorAll('a[href^="#"]')].map((link) => ({
    link,
    section: document.getElementById(decodeURIComponent(link.hash.slice(1))),
  })).filter((entry) => entry.section) : [];
  const indicator = document.createElement('span');
  indicator.className = 'chapter-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  if (entries.length) nav.prepend(indicator);

  const progress = document.querySelector('[data-reading-percent]');
  const returnButton = document.querySelector('.reading-return');
  let current = null;
  let pinned = null;
  let pinnedAt = 0;
  let framePending = false;

  function placeIndicator() {
    indicator.classList.toggle('is-shown', Boolean(current));
    if (!current) return;
    indicator.style.setProperty('--chapter-x', `${current.offsetLeft}px`);
    indicator.style.setProperty('--chapter-y', `${current.offsetTop}px`);
    indicator.style.setProperty('--chapter-w', `${current.offsetWidth}px`);
    indicator.style.setProperty('--chapter-h', `${current.offsetHeight}px`);
  }

  function keepInView() {
    if (!current || nav.scrollWidth <= nav.clientWidth) return;
    const left = current.offsetLeft;
    const right = left + current.offsetWidth;
    const room = 32;
    let target = null;
    if (left - room < nav.scrollLeft) target = left - room;
    else if (right + room > nav.scrollLeft + nav.clientWidth) target = right + room - nav.clientWidth;
    if (target !== null) nav.scrollTo({ left: Math.max(0, target), behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }

  function markOverflow() {
    if (!nav) return;
    const max = nav.scrollWidth - nav.clientWidth;
    const start = max > 1 && nav.scrollLeft > 1;
    const end = max > 1 && nav.scrollLeft < max - 1;
    if (start || end) nav.setAttribute('data-overflow', start && end ? 'both' : start ? 'start' : 'end');
    else nav.removeAttribute('data-overflow');
  }

  function update() {
    framePending = false;
    const viewport = window.innerHeight;

    if (entries.length) {
      const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const line = offset + Math.min(120, viewport * .18);
      let active = null;
      entries.forEach(({ link, section }) => { if (section.getBoundingClientRect().top <= line) active = link; });
      // At the very end the last chapter is the one being read, even when it is too short to reach the line.
      if (active && window.scrollY + viewport >= document.documentElement.scrollHeight - 2) active = entries[entries.length - 1].link;
      // A chapter the reader chose stays marked while the page scrolls to it, and while it is on screen.
      if (pinned) {
        const top = pinned.section.getBoundingClientRect().top;
        if (performance.now() - pinnedAt < 1200 || (top > -40 && top < viewport - 40)) active = pinned.link;
        else pinned = null;
      }
      if (active !== current) {
        current?.removeAttribute('aria-current');
        current = active;
        current?.setAttribute('aria-current', 'location');
        placeIndicator();
        keepInView();
      }
    }

    const bounds = article.getBoundingClientRect();
    if (progress) {
      const distance = bounds.height - viewport;
      const fraction = distance > 0 ? Math.min(1, Math.max(0, -bounds.top / distance)) : bounds.bottom <= viewport ? 1 : 0;
      progress.textContent = `${Math.round(fraction * 100)}%`;
    }
    returnButton?.classList.toggle('is-visible', bounds.top < -viewport * .4);
  }

  function schedule() {
    if (framePending) return;
    framePending = true;
    window.requestAnimationFrame(update);
  }

  function relayout() {
    placeMarginNotes();
    placeIndicator();
    markOverflow();
    schedule();
  }

  entries.forEach((entry) => entry.link.addEventListener('click', () => {
    pinned = entry;
    pinnedAt = performance.now();
    schedule();
  }));
  nav?.addEventListener('scroll', markOverflow, { passive: true });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', relayout);
  window.addEventListener('hashchange', schedule);
  window.addEventListener('pageshow', relayout);
  marginLayout.addEventListener?.('change', relayout);
  document.querySelector('[data-language-toggle]')?.addEventListener('click', () => requestAnimationFrame(relayout));
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(relayout);
    observer.observe(article);
    if (nav) observer.observe(nav);
  }
  if (document.fonts?.ready) document.fonts.ready.then(relayout);
  placeMarginNotes();
  update();
  markOverflow();
  // Let the first placement land without sliding in from the left.
  requestAnimationFrame(() => requestAnimationFrame(() => indicator.classList.add('is-ready')));
})();
