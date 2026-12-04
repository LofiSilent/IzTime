import { createPlayer } from './player.js';
import { hasGesture } from './audiopool.js';
import { stories } from './stories.js';
import { LANGS, tr, getLang, setLang, onLang, applyStatic, storyText, getTheme, setTheme } from './i18n.js';

const $ = (id) => document.getElementById(id);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const READY = new Set(['otrar']);
let player;
let errorKey;

// ---------- главная страница ----------
const app = $('app');
function renderHome() {
  const grid = $('story-grid'); grid.innerHTML = '';
  const main = stories.find((x) => x.id === 'otrar');
  $('hero-stats').innerHTML = [[Math.round(main.duration / 60), tr('minutes')], [main.chapters.length, tr('statChapters')], ['3', tr('statLangs').replace(/^3\s*/, '')], ['✓', tr('statVoice')], ['§', tr('statSources')]]
    .map(([n, l]) => `<li><b>${n}</b><span>${l}</span></li>`).join('');
  // лента глав: кадр, номер, название — щелчок открывает историю с этого места
  const strip = $('strip'); strip.innerHTML = '';
  const titles = storyText('otrar', 'chapters') || [];
  main.chapters.forEach((c, i) => {
    const b = document.createElement('button'); b.className = 'chap';
    b.innerHTML = `<span class="im" style="background-image:url('/img/ch-otrar-${i}.jpg')"></span><span class="no">${String(i + 1).padStart(2, '0')}</span><span class="nm"></span><span class="tm">${fmt(c.t)}</span>`;
    b.querySelector('.nm').textContent = titles[i] || c.title;
    b.addEventListener('click', () => openStory('otrar', c.t));
    strip.appendChild(b);
  });
  for (const s of stories) {
    const ready = READY.has(s.id);
    if (ready) continue;
    const el = document.createElement('article');
    el.className = 'story-card' + (ready ? '' : ' soon');
    const meta = ready ? `${Math.round(s.duration / 60)} ${tr('minutes')} · ${s.chapters.length} ${tr('chapters')}` : tr('soon');
    el.innerHTML = `<div class="thumb"${ready ? ` style="background-image:url('/img/story-${s.id}.jpg')"` : ''}><span class="thumb-label">${ready ? '' : tr('soon')}</span></div>
      <div class="body"><div class="years">${storyText(s.id, 'years')}</div><h3>${storyText(s.id, 'title')}</h3>
      <p>${storyText(s.id, 'blurb')}</p><div class="meta">${meta}</div>
      ${ready ? `<button class="cta small">${tr('watch')}</button>` : ''}</div>`;
    if (ready) { el.addEventListener('click', () => openStory(s.id)); el.tabIndex = 0; el.addEventListener('keydown', (e) => { if (e.key === 'Enter') openStory(s.id); }); }
    grid.appendChild(el);
  }
  $('hero-story').textContent = storyText('otrar', 'title');
}
$('hero-cta').addEventListener('click', () => openStory('otrar'));
$('how-btn').addEventListener('click', () => $('how-title').scrollIntoView({ behavior: 'smooth', block: 'start' }));
// трейлер: окно поверх главной. Видео начинает грузиться только по нажатию (preload="none")
{
  const box = $('trailer'), vid = $('trailer-video'), end = $('trailer-end');
  let back = null;
  const open = () => {
    back = document.activeElement; end.classList.add('hidden');
    box.classList.remove('hidden'); requestAnimationFrame(() => box.classList.add('show'));
    document.body.classList.add('no-scroll');
    vid.currentTime = 0; vid.play().catch(() => {});
    $('trailer-close').focus({ preventScroll: true });
  };
  const close = () => {
    vid.pause(); box.classList.remove('show'); document.body.classList.remove('no-scroll');
    setTimeout(() => { if (!box.classList.contains('show')) box.classList.add('hidden'); }, 260);
    back?.focus?.({ preventScroll: true });
  };
  $('trailer-btn').addEventListener('click', open);
  $('trailer-close').addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });   // щелчок по затемнению
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && box.classList.contains('show')) close(); });
  vid.addEventListener('play', () => end.classList.add('hidden'));
  vid.addEventListener('ended', () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); end.classList.remove('hidden'); });
  $('trailer-again').addEventListener('click', () => { vid.currentTime = 0; vid.play().catch(() => {}); });
  $('trailer-watch').addEventListener('click', () => { close(); openStory('otrar'); });
}
$('strip-prev').addEventListener('click', () => $('strip').scrollBy({ left: -$('strip').clientWidth * 0.8, behavior: 'smooth' }));
$('strip-next').addEventListener('click', () => $('strip').scrollBy({ left: $('strip').clientWidth * 0.8, behavior: 'smooth' }));
// появление блоков при прокрутке и лёгкий параллакс заставки за курсором
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
const heroEl = document.querySelector('.hero');
heroEl.addEventListener('pointermove', (e) => {
  const r = heroEl.getBoundingClientRect();
  heroEl.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3)); heroEl.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
});
heroEl.addEventListener('pointerleave', () => { heroEl.style.setProperty('--px', 0); heroEl.style.setProperty('--py', 0); });
// ссылка прямо на историю (#/otrar?t=95), открытая без единого нажатия: браузер не дал бы ей звучать.
// Поэтому сначала главное меню, а нажатие «Смотреть» (это и есть действие пользователя) открывает историю
// со звуком — с того же места, что в ссылке
let pendingAt = null;
function openStory(id, at) {
  if (at === undefined && pendingAt && pendingAt.id === id) at = pendingAt.at;
  pendingAt = null;
  const h = `#/${id}${at ? `?t=${Math.floor(at)}` : ''}`;
  if (location.hash !== h) history.pushState(null, '', h);
  showPlayer(id, at);
}
function showError(key) {
  errorKey = key;
  const notice = $('player-error');
  notice.textContent = tr(key);
  notice.hidden = false;
  notice.focus();
}
function playerFailed(key) {
  history.replaceState(null, '', '#/');
  showHome();
  showError(key);
}
async function showPlayer(id, at) {
  $('player-error').hidden = true;
  errorKey = null;
  try {
    player ??= createPlayer(playerFailed);
  } catch (error) {
    console.warn('Unable to start the İzTime 3D player:', error);
    playerFailed('graphicsUnavailable');
    return;
  }
  app.className = 'mode-player';
  try {
    await player.open(id, at);
  } catch (error) {
    if (app.classList.contains('mode-player')) {
      console.warn('Unable to load the İzTime scene:', error);
      playerFailed('sceneUnavailable');
    }
  }
}
function showHome() {
  app.className = 'mode-home';
  player?.close();
  window.scrollTo(0, 0);
}
$('home-btn').addEventListener('click', () => { history.pushState(null, '', '#/'); showHome(); });
let firstRoute = true;
function route() {
  const [id, q] = location.hash.replace(/^#\/?/, '').split('?');
  const at = Number(new URLSearchParams(q || '').get('t')) || 0;
  const first = firstRoute; firstRoute = false;
  if (READY.has(id) && first && !hasGesture()) { pendingAt = { id, at }; history.replaceState(null, '', '#/'); showHome(); return; }
  if (READY.has(id)) showPlayer(id, at); else showHome();
}
window.addEventListener('popstate', route);

// ---------- язык и тема ----------
function renderLang() {
  const box = $('lang-switch');
  if (!box.dataset.built) {
    box.dataset.built = '1';
    box.innerHTML = '<span class="ind" aria-hidden="true"></span>';
    for (const l of LANGS) {
      const b = document.createElement('button');
      b.textContent = l.label; b.lang = l.id; b.dataset.id = l.id;
      b.addEventListener('click', (e) => { if (l.id !== getLang()) transition('lang', () => setLang(l.id), e); });
      box.appendChild(b);
    }
  }
  const i = LANGS.findIndex((l) => l.id === getLang());
  box.style.setProperty('--i', i);
  box.querySelectorAll('button').forEach((b) => { const on = b.dataset.id === getLang(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
}
onLang(() => {
  renderLang(); renderHome();
  if (errorKey) $('player-error').textContent = tr(errorKey);
});
$('theme-btn').addEventListener('click', (e) => transition('theme', () => setTheme(getTheme() === 'dark' ? 'light' : 'dark'), e));

// анимации смены темы (круговое раскрытие от кнопки) и языка (текст «перелистывается»)
function transition(kind, apply, e) {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (e) {
    const r = e.currentTarget.getBoundingClientRect();
    root.style.setProperty('--vt-x', `${r.left + r.width / 2}px`);
    root.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
  }
  if (reduce) { apply(); return; }
  if (kind === 'lang') {
    root.classList.remove('lang-anim'); void root.offsetWidth;
    apply(); root.classList.add('lang-anim');
    setTimeout(() => root.classList.remove('lang-anim'), 700);
    return;
  }
  if (document.startViewTransition) {
    root.dataset.vt = kind;
    const vt = document.startViewTransition(apply);
    vt.finished.finally(() => { delete root.dataset.vt; });
  } else {
    root.classList.add(`fallback-${kind}`);
    apply();
    setTimeout(() => root.classList.remove(`fallback-${kind}`), 600);
  }
  if (kind === 'theme') { const b = $('theme-btn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); }
}

applyStatic(); renderLang(); renderHome(); route();
