// ═══════════════════════════════════════════════════════
//  viewer.js — общий просмотрщик фото и видео (стиль «жидкое стекло»)
//  Подключается после config.js:  <script src="viewer.js"></script>
// ═══════════════════════════════════════════════════════

const MEDIA_STORE = {};   // key -> [{type:'photo', url} | {type:'video', id, url}]

function vwEsc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function vwYtId(raw) {
    try {
        const u = new URL(raw);
        if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('?')[0];
        if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2] || '';
        if (u.pathname.startsWith('/embed/'))  return u.pathname.split('/')[2] || '';
        return u.searchParams.get('v') || '';
    } catch { return /^[\w-]{11}$/.test(raw) ? raw : ''; }
}

function vwVideoThumb(id) { return 'https://img.youtube.com/vi/' + id + '/hqdefault.jpg'; }

const VW_PLAY_SVG = '<svg viewBox="0 0 68 48" xmlns="http://www.w3.org/2000/svg"><path d="M66.5 7.7a8 8 0 0 0-5.6-5.7C56 .7 34 .7 34 .7S12 .7 7.1 2a8 8 0 0 0-5.6 5.7C.2 12.6.2 24 .2 24s0 11.4 1.3 16.3a8 8 0 0 0 5.6 5.7c4.9 1.3 26.9 1.3 26.9 1.3s22 0 26.9-1.3a8 8 0 0 0 5.6-5.7C67.8 35.4 67.8 24 67.8 24s0-11.4-1.3-16.3z" fill="#ff0033"/><path d="M27 34l18-10-18-10z" fill="#fff"/></svg>';

// Превратить фото и ссылки на видео поста в список для просмотрщика
function buildMediaItems(photoUrls, videoField) {
    const items = [];
    (photoUrls || []).forEach(url => items.push({ type: 'photo', url }));
    parseVideoUrls(videoField).forEach(url => {
        const id = vwYtId(url);
        if (id) items.push({ type: 'video', id, url });
    });
    return items;
}

// Готовый блок плиток для поста: <div class="post-media-group">…</div>
function buildMediaGroupHTML(key, photoUrls, videoField) {
    const items = buildMediaItems(photoUrls, videoField);
    MEDIA_STORE[key] = items;
    if (!items.length) return '';
    const tiles = items.map((it, i) => {
        if (it.type === 'photo') {
            return `<div class="media-box" onclick="openMediaViewer('${vwEsc(key)}',${i})"><img src="${vwEsc(it.url)}" alt="фото" loading="lazy"></div>`;
        }
        return `<div class="media-box vw-video" onclick="openMediaViewer('${vwEsc(key)}',${i})"><img src="${vwVideoThumb(it.id)}" alt="" loading="lazy"><span class="vw-play">${VW_PLAY_SVG}</span></div>`;
    }).join('');
    return `<div class="post-media-group">${tiles}</div>`;
}

// ── Стили просмотрщика ──────────────────────────────────
(function injectViewerStyles() {
    const css = `
    .media-box.vw-video { background:#0f141c; }
    .media-box .vw-play { position:absolute; left:50%; top:50%; width:68px; height:48px; transform:translate(-50%,-50%); pointer-events:none; filter:drop-shadow(0 4px 10px rgba(0,0,0,0.45)); }
    .media-box .vw-play svg { width:100%; height:100%; display:block; }

    .vw-overlay {
        position:fixed; inset:0; z-index:100000; display:none; align-items:center; justify-content:center;
        background:rgba(8,12,18,0.55); backdrop-filter:blur(calc(14px * var(--glass-k,1))); -webkit-backdrop-filter:blur(calc(14px * var(--glass-k,1)));
        opacity:0; transition:opacity 0.25s ease;
    }
    .vw-overlay.open { display:flex; }
    .vw-overlay.show { opacity:1; }
    .vw-card {
        position:relative; display:flex; flex-direction:column; align-items:center; gap:14px;
        background:linear-gradient(145deg,rgba(255,255,255,0.14) 0%,rgba(255,255,255,0.05) 50%,rgba(255,255,255,0.02) 100%);
        backdrop-filter:blur(calc(14px * var(--glass-k,1))) saturate(1.5); -webkit-backdrop-filter:blur(calc(14px * var(--glass-k,1))) saturate(1.5);
        border:1px solid rgba(255,255,255,0.22); border-radius:48px; padding:22px;
        box-shadow:0 32px 70px rgba(0,0,0,0.5),0 0 0 1px rgba(255,255,255,0.06),inset 0 1px 0 rgba(255,255,255,0.26);
        max-width:92vw; max-height:92vh;
        transform:scale(0.94) translateY(14px); transition:transform 0.35s cubic-bezier(0.34,1.4,0.64,1);
    }
    .vw-overlay.show .vw-card { transform:scale(1) translateY(0); }
    .vw-stage { display:flex; align-items:center; justify-content:center; }
    .vw-stage img { display:block; max-width:min(1100px,84vw); max-height:76vh; border-radius:32px; object-fit:contain; background:rgba(0,0,0,0.25); }
    .vw-stage iframe { display:block; width:min(1000px,84vw); height:min(562px,47.25vw); max-height:76vh; border:none; border-radius:32px; background:#000; }
    .vw-error {
        width:min(700px,80vw); padding:46px 30px; text-align:center; border-radius:32px;
        background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15);
        font-family:'basis33','Press Start 2P',monospace; font-size:18px; color:rgba(255,255,255,0.75); letter-spacing:1px; line-height:1.6;
    }
    .vw-error a { color:#00a4ad; }
    .vw-counter { font-family:'basis33','Press Start 2P',monospace; font-size:16px; color:rgba(255,255,255,0.65); letter-spacing:2px; min-height:20px; }
    .vw-btn {
        position:absolute; width:46px; height:46px; border-radius:50%; cursor:pointer; color:#fff;
        background:rgba(255,255,255,0.14); border:1px solid rgba(255,255,255,0.3);
        backdrop-filter:blur(calc(10px * var(--glass-k,1))); -webkit-backdrop-filter:blur(calc(10px * var(--glass-k,1)));
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.35),0 6px 16px rgba(0,0,0,0.3);
        display:flex; align-items:center; justify-content:center;
        transition:transform 0.25s cubic-bezier(0.34,1.5,0.64,1),background 0.25s;
    }
    .vw-btn:hover { background:rgba(0,150,157,0.55); transform:scale(1.1); }
    .vw-btn svg { width:22px; height:22px; }
    .vw-close { top:0; right:-68px; }
    .vw-prev  { left:-68px; top:calc(50% - 23px); }
    .vw-next  { right:-68px; top:calc(50% - 23px); }
    .vw-btn.hidden { display:none; }
    .vw-zoom { top:58px; right:-68px; }
    .vw-fullbtn { top:116px; right:-68px; }
    .vw-stage img { min-width:min(360px, calc(100vw - 210px)); min-height:min(360px, 60vh); }
    .vw-zoom.on { background:rgba(0,150,157,0.7); }
    .vw-stage { overflow:hidden; border-radius:32px; }
    .vw-stage img { transform-origin:center; transition:transform 0.2s ease; user-select:none; -webkit-user-drag:none; cursor:zoom-in; }
    .vw-stage img.zoomed { cursor:grab; touch-action:none; }
    .vw-stage img.dragging { cursor:grabbing; transition:none; }
    .vw-stage img, .vw-stage iframe { max-width:calc(100vw - 210px); }
    @media (max-width:700px) {
        .vw-stage img, .vw-stage iframe { max-width:calc(100vw - 70px); }
        .vw-card { padding-bottom:70px; }
        .vw-counter { position:absolute; bottom:34px; }
        .vw-prev { left:22px; top:auto; bottom:18px; }
        .vw-next { right:22px; top:auto; bottom:18px; }
        .vw-close { top:-18px; right:-6px; }
        .vw-zoom  { top:-18px; left:-6px; right:auto; }
        .vw-fullbtn { top:-18px; left:48px; right:auto; }
        .vw-stage img { min-width:min(360px, calc(100vw - 70px)); }
    }

    /* ── Полный экран ── */
    .vw-overlay.vw-full { background:#05070a; }
    .vw-overlay.vw-full .vw-card { position:static; transform:none; padding:0; border:none; border-radius:0; background:none; box-shadow:none; backdrop-filter:none; -webkit-backdrop-filter:none; max-width:100vw; max-height:100vh; }
    .vw-overlay.vw-full .vw-stage { border-radius:0; width:100vw; height:100vh; }
    .vw-overlay.vw-full .vw-stage img { width:100%; height:100%; max-width:100%; max-height:100%; border-radius:0; background:none; object-fit:contain; }
    .vw-overlay.vw-full .vw-close { position:fixed; top:18px; right:18px; left:auto; }
    .vw-overlay.vw-full .vw-zoom { position:fixed; top:76px; right:18px; left:auto; }
    .vw-overlay.vw-full .vw-fullbtn { position:fixed; top:134px; right:18px; left:auto; }
    .vw-overlay.vw-full .vw-prev { position:fixed; left:18px; top:calc(50% - 23px); bottom:auto; }
    .vw-overlay.vw-full .vw-next { position:fixed; right:18px; top:calc(50% - 23px); bottom:auto; }
    .vw-overlay.vw-full .vw-counter { position:fixed; bottom:14px; left:0; right:0; text-align:center; }
    `;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
})();

// ── Просмотрщик ─────────────────────────────────────────
let _vwItems = [], _vwIndex = 0, _vwEl = null;

function _vwBuild() {
    if (_vwEl) return _vwEl;
    const el = document.createElement('div');
    el.className = 'vw-overlay';
    el.innerHTML = `
        <div class="vw-card" onclick="event.stopPropagation()">
            <div class="vw-stage" id="vwStage"></div>
            <div class="vw-counter" id="vwCounter"></div>
            <button class="vw-btn vw-close" id="vwClose" title="Закрыть"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg></button>
            <button class="vw-btn vw-zoom" id="vwZoom" title="Приблизить"></button>
            <button class="vw-btn vw-fullbtn" id="vwFull" title="На весь экран"></button>
            <button class="vw-btn vw-prev" id="vwPrev" title="Назад"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 5 8 12 15 19"/></svg></button>
            <button class="vw-btn vw-next" id="vwNext" title="Вперёд"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 5 16 12 9 19"/></svg></button>
        </div>`;
    el.addEventListener('click', closeMediaViewer);
    document.body.appendChild(el);
    el.querySelector('#vwClose').addEventListener('click', closeMediaViewer);
    el.querySelector('#vwZoom').addEventListener('click', () => _vwSetZoom(_vwZoom > 1 ? 1 : 2.5));
    el.querySelector('#vwFull').addEventListener('click', () => _vwSetFull(!_vwEl.classList.contains('vw-full')));
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) _vwFullLook(false); });
    el.querySelector('#vwPrev').addEventListener('click', () => _vwStep(-1));
    el.querySelector('#vwNext').addEventListener('click', () => _vwStep(1));
    document.addEventListener('keydown', e => {
        if (!_vwEl || !_vwEl.classList.contains('open')) return;
        if (e.key === 'Escape') closeMediaViewer();
        else if (e.key === 'ArrowLeft')  _vwStep(-1);
        else if (e.key === 'ArrowRight') _vwStep(1);
    });
    _vwEl = el;
    return el;
}

// ── Полный экран ────────────────────────────────────────
const VW_EXPAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
const VW_SHRINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';

function _vwFullLook(on) {
    if (!_vwEl) return;
    _vwEl.classList.toggle('vw-full', on);
    const btn = _vwEl.querySelector('#vwFull');
    btn.innerHTML = on ? VW_SHRINK : VW_EXPAND;
    btn.title = on ? 'Выйти из полного экрана' : 'На весь экран';
    _vwSetZoom(1);
}

function _vwSetFull(on) {
    _vwFullLook(on);
    // iPhone не умеет настоящий полный экран: там фото просто занимает всё окно браузера
    if (on && _vwEl.requestFullscreen) _vwEl.requestFullscreen().catch(() => {});
    else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

// ── Приближение фото ────────────────────────────────────
let _vwZoom = 1, _vwX = 0, _vwY = 0;
const VW_LENS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="7"/><line x1="21" y1="21" x2="15.7" y2="15.7"/><line x1="7.5" y1="10.5" x2="13.5" y2="10.5"/>';

function _vwSetZoom(z) {
    _vwZoom = Math.min(4, Math.max(1, z));
    const img = _vwEl.querySelector('#vwStage img');
    const btn = _vwEl.querySelector('#vwZoom');
    const on = _vwZoom > 1;
    btn.innerHTML = VW_LENS + (on ? '' : '<line x1="10.5" y1="7.5" x2="10.5" y2="13.5"/>') + '</svg>';   // «+» или «−»
    btn.title = on ? 'Отдалить' : 'Приблизить';
    btn.classList.toggle('on', on);
    if (!on) _vwX = _vwY = 0;
    if (img) { img.classList.toggle('zoomed', on); _vwMove(img); }
}

// не даём утащить фото за край окна
function _vwMove(img) {
    const mx = img.offsetWidth * (_vwZoom - 1) / 2, my = img.offsetHeight * (_vwZoom - 1) / 2;
    _vwX = Math.min(mx, Math.max(-mx, _vwX));
    _vwY = Math.min(my, Math.max(-my, _vwY));
    img.style.transform = `translate(${_vwX}px, ${_vwY}px) scale(${_vwZoom})`;
}

function _vwBindZoom(img) {
    let last = null;
    img.draggable = false;
    img.addEventListener('wheel', e => { e.preventDefault(); _vwSetZoom(_vwZoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });
    img.addEventListener('dblclick', () => _vwSetZoom(_vwZoom > 1 ? 1 : 2.5));
    img.addEventListener('pointerdown', e => {
        if (_vwZoom <= 1) return;
        last = [e.clientX, e.clientY];
        img.setPointerCapture(e.pointerId);
        img.classList.add('dragging');
    });
    img.addEventListener('pointermove', e => {
        if (!last) return;
        _vwX += e.clientX - last[0];
        _vwY += e.clientY - last[1];
        last = [e.clientX, e.clientY];
        _vwMove(img);
    });
    const stop = () => { last = null; img.classList.remove('dragging'); };
    img.addEventListener('pointerup', stop);
    img.addEventListener('pointercancel', stop);
}

function _vwStep(d) {
    if (_vwItems.length < 2) return;
    _vwIndex = (_vwIndex + d + _vwItems.length) % _vwItems.length;
    _vwRender();
}

function _vwRender() {
    const it = _vwItems[_vwIndex];
    const stage = _vwEl.querySelector('#vwStage');
    stage.innerHTML = '';
    if (it.type === 'photo') {
        const img = document.createElement('img');
        img.src = it.url;
        img.alt = 'фото';
        stage.appendChild(img);
        _vwBindZoom(img);
    } else {
        const iframe = document.createElement('iframe');
        iframe.allowFullscreen = true;
        iframe.setAttribute('allow', 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen');
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        iframe.src = 'https://www.youtube.com/embed/' + it.id + '?enablejsapi=1&autoplay=1';
        stage.appendChild(iframe);
        const onMsg = function (e) {
            if (!String(e.origin).includes('youtube.com')) return;
            try {
                const d = JSON.parse(e.data);
                if (d.event === 'onError' && [101, 150, 153].includes(d.info)) {
                    stage.innerHTML = `<div class="vw-error">⚠ Автор видео запретил встраивание.<br><a href="https://www.youtube.com/watch?v=${vwEsc(it.id)}" target="_blank" rel="noopener">Открыть на YouTube →</a></div>`;
                    window.removeEventListener('message', onMsg);
                }
            } catch {}
        };
        window.addEventListener('message', onMsg);
        _vwEl._onMsg && window.removeEventListener('message', _vwEl._onMsg);
        _vwEl._onMsg = onMsg;
    }
    _vwSetZoom(1);
    _vwEl.querySelector('#vwZoom').classList.toggle('hidden', it.type !== 'photo');
    _vwEl.querySelector('#vwFull').classList.toggle('hidden', it.type !== 'photo');
    if (it.type !== 'photo' && _vwEl.classList.contains('vw-full')) _vwSetFull(false);
    else _vwEl.querySelector('#vwFull').innerHTML = _vwEl.classList.contains('vw-full') ? VW_SHRINK : VW_EXPAND;
    const many = _vwItems.length > 1;
    _vwEl.querySelector('#vwPrev').classList.toggle('hidden', !many);
    _vwEl.querySelector('#vwNext').classList.toggle('hidden', !many);
    _vwEl.querySelector('#vwCounter').textContent = many ? (_vwIndex + 1) + ' / ' + _vwItems.length : '';
}

function openMediaViewer(key, index) {
    const items = MEDIA_STORE[key];
    if (!items || !items.length) return;
    _vwItems = items;
    _vwIndex = Math.max(0, Math.min(index || 0, items.length - 1));
    const el = _vwBuild();
    el.classList.add('open');
    _vwRender();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
}

function closeMediaViewer() {
    if (!_vwEl) return;
    if (_vwEl.classList.contains('vw-full')) _vwSetFull(false);
    _vwEl.classList.remove('show');
    if (_vwEl._onMsg) { window.removeEventListener('message', _vwEl._onMsg); _vwEl._onMsg = null; }
    // остановить видео сразу
    const stage = _vwEl.querySelector('#vwStage');
    if (stage) stage.innerHTML = '';
    setTimeout(() => { if (_vwEl && !_vwEl.classList.contains('show')) _vwEl.classList.remove('open'); }, 260);
}
