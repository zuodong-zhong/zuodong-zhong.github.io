(() => {
  // Filters the post list by ?collection= (All / Quantum Notes / Diffusion + RL) or by ?tag=,
  // which the article pages link to. Without JavaScript every post stays visible.
  const posts = [...document.querySelectorAll('[data-post]')];
  const links = [...document.querySelectorAll('[data-collection-link]')];
  const tagFilter = document.querySelector('[data-tag-filter]');
  const tagName = document.querySelector('[data-tag-name]');
  if (!posts.length || !links.length) return;

  const collections = new Set(posts.map((post) => post.dataset.collection));
  const tagsOf = (post) => (post.dataset.tags || '').split(/\s+/).filter(Boolean);
  const tags = new Set(posts.flatMap(tagsOf));

  function read() {
    const params = new URLSearchParams(window.location.search);
    const collection = params.get('collection');
    const tag = params.get('tag');
    if (collections.has(collection)) return { collection };
    if (tags.has(tag)) return { tag };
    return {};
  }

  // Tags keep the spelling the old topic buttons used.
  const labels = { llm: 'LLM', 'heuristic-learning': 'Heuristic Learning', qnn: 'QNN', grover: 'Grover', ddpm: 'DDPM', ddim: 'DDIM' };
  const tagLabel = (tag) => labels[tag] || tag.replace(/-/g, ' ');

  function render({ collection, tag }) {
    posts.forEach((post) => {
      post.hidden = Boolean(collection && post.dataset.collection !== collection)
        || Boolean(tag && !tagsOf(post).includes(tag));
      post.classList.remove('is-last');
    });
    // The last visible row drops its rule, even when hidden rows follow it.
    posts.filter((post) => !post.hidden).at(-1)?.classList.add('is-last');
    links.forEach((link) => {
      const current = link.dataset.collectionLink === (collection || (tag ? '' : 'all'));
      if (current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    tagFilter.hidden = !tag;
    tagName.textContent = tag ? tagLabel(tag) : '';
  }

  links.forEach((link) => link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    history.replaceState(null, '', link.getAttribute('href'));
    render(read());
  }));

  render(read());
})();
