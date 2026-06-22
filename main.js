const API_KEY   = '489f4d0d06b374fa5e789c40525167ff';
const BASE_URL  = 'https://api.themoviedb.org/3';
const IMG_URL   = 'https://image.tmdb.org/t/p/w500';
const IMG_LG    = 'https://image.tmdb.org/t/p/w780';
const NO_POSTER = 'https://placehold.co/300x450/16213e/e94560?text=No+Poster';

const GENRE_MAP = {
  28:'Action', 12:'Adventure', 16:'Animation', 35:'Comedy', 80:'Crime',
  99:'Documentary', 18:'Drama', 14:'Fantasy', 27:'Horror', 9648:'Mystery',
  10749:'Romance', 878:'Sci-Fi', 53:'Thriller', 37:'Western',
};

// ── State ─────────────────────────────────────────────────────────────────────
let currentPage  = 1;
let currentQuery = '';
let currentSort  = 'popularity.desc';
let currentGenre = '';
let totalPages   = 1;

// ── DOM refs ──────────────────────────────────────────────────────────────────
const grid         = document.getElementById('movies-grid');
const loader       = document.getElementById('loader');
const emptyState   = document.getElementById('empty');
const searchInput  = document.getElementById('search-input');
const searchBtn    = document.getElementById('search-btn');
const sortSelect   = document.getElementById('sort-select');
const genreSelect  = document.getElementById('genre-select');
const sectionTitle = document.getElementById('section-title');
const resultCount  = document.getElementById('result-count');
const pagination   = document.getElementById('pagination');
const modalOverlay = document.getElementById('modal-overlay');
const modalContent = document.getElementById('modal-content');
const modalClose   = document.getElementById('modal-close');

// ── API ───────────────────────────────────────────────────────────────────────
async function tmdb(path, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  url.searchParams.set('api_key', API_KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

// ── Fetch movies ──────────────────────────────────────────────────────────────
async function fetchMovies(page = 1) {
  showLoader();
  try {
    let data;
    if (currentQuery) {
      data = await tmdb('/search/movie', { query: currentQuery, page, include_adult: false });
    } else {
      const params = { page, sort_by: currentSort, include_adult: false };
      if (currentGenre) params.with_genres = currentGenre;
      if (currentSort === 'vote_average.desc') params['vote_count.gte'] = 200;
      data = await tmdb('/discover/movie', params);
    }
    totalPages = Math.min(data.total_pages ?? 1, 500);
    renderMovies(data.results ?? [], data.total_results ?? 0);
    renderPagination(page);
  } catch (err) {
    console.error(err);
    showEmpty();
  }
}

// ── Render movies ─────────────────────────────────────────────────────────────
function renderMovies(movies, total) {
  hideLoader();
  grid.innerHTML = '';
  if (!movies.length) { showEmpty(); return; }

  emptyState.style.display = 'none';
  resultCount.textContent  = `${Number(total).toLocaleString()} movies`;

  for (const m of movies) {
    const card   = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    const poster  = m.poster_path ? `${IMG_URL}${m.poster_path}` : NO_POSTER;
    const rating  = m.vote_average ? m.vote_average.toFixed(1) : null;
    const year    = m.release_date ? m.release_date.slice(0, 4) : '';
    const genres  = (m.genre_ids ?? []).slice(0, 2)
      .map(id => GENRE_MAP[id]).filter(Boolean)
      .map(g => `<span class="genre-badge">${g}</span>`).join('');

    card.innerHTML = `
      <img src="${poster}" alt="${esc(m.title)}" loading="lazy"
           onerror="this.src='${NO_POSTER}'" />
      <div class="card-body">
        <div class="card-title" title="${esc(m.title)}">${esc(m.title)}</div>
        <div class="card-meta">
          <span>${year}</span>
          ${rating ? `<span class="rating">${rating}</span>` : ''}
        </div>
        <div class="genres">${genres}</div>
      </div>
    `;

    card.addEventListener('click',   () => openModal(m));
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openModal(m); });
    grid.appendChild(card);
  }
}

// ── Modal ─────────────────────────────────────────────────────────────────────
async function openModal(movie) {
  const poster  = movie.poster_path ? `${IMG_LG}${movie.poster_path}` : NO_POSTER;
  const rating  = movie.vote_average ? movie.vote_average.toFixed(1) : 'N/A';
  const year    = movie.release_date ? movie.release_date.slice(0, 4) : 'N/A';
  const lang    = movie.original_language?.toUpperCase() ?? '';
  const genres  = (movie.genre_ids ?? [])
    .map(id => GENRE_MAP[id]).filter(Boolean)
    .map(g => `<span class="genre-badge">${g}</span>`).join('');
  const overview = movie.overview || 'No description available.';

  modalContent.innerHTML = `
    <div class="modal-poster">
      <img src="${poster}" alt="${esc(movie.title)}"
           onerror="this.src='${NO_POSTER}'" />
    </div>
    <div class="modal-info">
      <h2>${esc(movie.title)}</h2>
      <div class="modal-meta">${year}${lang ? ' &bull; ' + lang : ''}</div>
      <div class="modal-rating">
        ★ ${rating}
        <span style="color:var(--muted);font-size:0.85rem;font-weight:400;">/ 10</span>
      </div>
      <div class="modal-genres">${genres}</div>
      <p class="modal-summary">${esc(overview)}</p>
      <span id="trailer-slot">
        <span style="color:var(--muted);font-size:0.85rem">Loading trailer…</span>
      </span>
    </div>
  `;

  modalOverlay.classList.add('active');
  document.body.style.overflow = 'hidden';
  modalClose.focus();

  try {
    const vids = await tmdb(`/movie/${movie.id}/videos`);
    const t = (vids.results ?? []).find(
      v => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')
    );
    document.getElementById('trailer-slot').innerHTML = t
      ? `<a class="btn-trailer" href="https://www.youtube.com/watch?v=${t.key}"
            target="_blank" rel="noopener">▶ Watch Trailer</a>`
      : '';
  } catch {
    document.getElementById('trailer-slot').innerHTML = '';
  }
}

function closeModal() {
  modalOverlay.classList.remove('active');
  document.body.style.overflow = '';
}

// ── Pagination ────────────────────────────────────────────────────────────────
function renderPagination(page) {
  if (totalPages <= 1) { pagination.innerHTML = ''; return; }

  const delta = 2;
  const range = [];
  for (
    let i = Math.max(2, page - delta);
    i <= Math.min(totalPages - 1, page + delta);
    i++
  ) range.push(i);

  if (page - delta > 2)             range.unshift('…');
  if (page + delta < totalPages - 1) range.push('…');
  range.unshift(1);
  if (totalPages > 1) range.push(totalPages);

  pagination.innerHTML = `
    <button data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>← Prev</button>
    ${range.map(p => p === '…'
      ? `<button disabled>…</button>`
      : `<button data-page="${p}" class="${p === page ? 'active' : ''}">${p}</button>`
    ).join('')}
    <button data-page="${page + 1}" ${page === totalPages ? 'disabled' : ''}>Next →</button>
  `;
}

pagination.addEventListener('click', e => {
  const btn = e.target.closest('button[data-page]');
  if (!btn || btn.disabled) return;
  const p = parseInt(btn.dataset.page, 10);
  if (isNaN(p) || p === currentPage) return;
  currentPage = p;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  fetchMovies(p);
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showLoader() {
  loader.style.display     = 'block';
  emptyState.style.display = 'none';
  grid.innerHTML           = '';
  pagination.innerHTML     = '';
  resultCount.textContent  = '';
}
function hideLoader() { loader.style.display = 'none'; }
function showEmpty() {
  hideLoader();
  emptyState.style.display = 'block';
  resultCount.textContent  = '';
  pagination.innerHTML     = '';
}

function buildTitle() {
  if (currentQuery) return `Results for "${currentQuery}"`;
  const g = genreSelect.options[genreSelect.selectedIndex]?.text ?? '';
  const s = sortSelect.options[sortSelect.selectedIndex]?.text ?? '';
  return currentGenre ? `${g} — ${s}` : s + ' Movies';
}

// ── Events ────────────────────────────────────────────────────────────────────
function doSearch() {
  currentQuery = searchInput.value.trim();
  currentPage  = 1;
  sectionTitle.textContent = buildTitle();
  fetchMovies(1);
}

searchBtn.addEventListener('click', doSearch);
searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  currentPage = 1;
  sectionTitle.textContent = buildTitle();
  fetchMovies(1);
});

genreSelect.addEventListener('change', () => {
  currentGenre = genreSelect.value;
  currentPage  = 1;
  sectionTitle.textContent = buildTitle();
  fetchMovies(1);
});

modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// ── Boot ──────────────────────────────────────────────────────────────────────
fetchMovies(1);
