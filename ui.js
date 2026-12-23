// ═══════════════════════════════════════════════════════
//  ui.js — настройки размытия, панель навигации и подсказка сверху
//  Подключается в <head> на всех страницах
// ═══════════════════════════════════════════════════════
(function () {
    const KEY = 'ui_settings';
    const DEFAULTS = { bg: 10, glass: 100 };   // так сайт выглядит сейчас

    function load() {
        try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch { return Object.assign({}, DEFAULTS); }
    }
    function apply(s) {
        const root = document.documentElement.style;
        root.setProperty('--bg-blur', s.bg + 'px');
        root.setProperty('--bg-scale', String(Math.max(1.05, 1 + s.bg / 200)));  // чтобы не светлели края
        root.setProperty('--glass-k', String(s.glass / 100));
    }
    function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} apply(s); }

    apply(load());   // сразу, чтобы страница не «мигала»
    window.addEventListener('storage', e => { if (e.key === KEY) apply(load()); });

    const style = document.createElement('style');
    style.textContent = `
    body::before { transform:scale(var(--bg-scale,1.05)); }

    /* Панель длиннее вверх: при «пружине» не видно зазора */
    .navbar-container { top:-190px; padding-top:50px; }
    .top-nav-zone:hover + .navbar-container, .navbar-container:hover { top:-30px; }

    /* Полоска-подсказка «панель здесь», как на iPhone */
    .nav-hint {
        position:fixed; top:7px; left:50%; width:140px; height:5px; margin-left:-70px; border-radius:3px;
        background:rgba(255,255,255,0.75); box-shadow:0 1px 4px rgba(0,0,0,0.45);
        pointer-events:none; z-index:9998; transition:opacity 0.25s;
        animation:navHint 2.6s ease-in-out infinite;
    }
    @keyframes navHint { 0%,100% { transform:translateY(0); } 50% { transform:translateY(4px); } }
    .top-nav-zone:hover ~ .nav-hint, .navbar-container:hover ~ .nav-hint { opacity:0; }

    /* Шестерёнка и окно настроек */
    .gear-btn {
        width:38px; height:38px; border-radius:50%; margin-left:12px; vertical-align:middle; cursor:pointer; flex-shrink:0;
        display:inline-flex; align-items:center; justify-content:center; color:#fff;
        background:rgba(255,255,255,0.16); border:1px solid rgba(255,255,255,0.4);
        box-shadow:0 4px 12px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.35);
        transition:transform 0.35s cubic-bezier(0.34,1.5,0.64,1), background 0.25s;
    }
    .gear-btn:hover { transform:rotate(60deg) scale(1.08); background:rgba(0,150,157,0.65); }
    .gear-btn svg { width:22px; height:22px; }
    .set-overlay { position:fixed; inset:0; z-index:100001; display:none; align-items:center; justify-content:center; background:rgba(8,12,18,0.35); }
    .set-overlay.open { display:flex; }
    .set-card {
        width:min(460px,92vw); padding:30px 34px; border-radius:40px; color:#fff;
        background:linear-gradient(160deg,rgba(30,42,54,0.9),rgba(16,22,30,0.92));
        border:1px solid rgba(255,255,255,0.2); box-shadow:0 30px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.2);
        font-family:'basis33','Press Start 2P',monospace; letter-spacing:1px;
    }
    .set-title { font-size:22px; margin-bottom:22px; }
    .set-row { display:flex; justify-content:space-between; font-size:16px; margin:18px 0 8px; }
    .set-card input[type=range] { width:100%; accent-color:#00969d; cursor:pointer; }
    .set-actions { display:flex; justify-content:space-between; gap:12px; margin-top:28px; }
    .set-actions button {
        font-family:inherit; font-size:15px; letter-spacing:1px; color:#fff; cursor:pointer; border-radius:30px; padding:12px 22px;
        border:1px solid rgba(255,255,255,0.3); background:rgba(255,255,255,0.1);
    }
    .set-actions .set-done { background:#00969d; border-color:#00969d; }
    `;

    function openSettings() {
        let el = document.getElementById('setOverlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'setOverlay';
            el.className = 'set-overlay';
            el.innerHTML = `
                <div class="set-card">
                    <div class="set-title">НАСТРОЙКИ САЙТА</div>
                    <div class="set-row"><span>Размытие фона</span><span id="setBgVal"></span></div>
                    <input type="range" id="setBg" min="0" max="30" step="1">
                    <div class="set-row"><span>Размытие окон</span><span id="setGlassVal"></span></div>
                    <input type="range" id="setGlass" min="0" max="250" step="10">
                    <div class="set-actions">
                        <button type="button" id="setReset">Сбросить</button>
                        <button type="button" class="set-done" id="setDone">Готово</button>
                    </div>
                </div>`;
            document.body.appendChild(el);
            const bg = el.querySelector('#setBg'), glass = el.querySelector('#setGlass');
            const show = () => {
                el.querySelector('#setBgVal').textContent = bg.value + ' px';
                el.querySelector('#setGlassVal').textContent = glass.value + '%';
            };
            const change = () => { show(); save({ bg: +bg.value, glass: +glass.value }); };
            bg.addEventListener('input', change);
            glass.addEventListener('input', change);
            el.querySelector('#setReset').addEventListener('click', () => { bg.value = DEFAULTS.bg; glass.value = DEFAULTS.glass; change(); });
            el.querySelector('#setDone').addEventListener('click', () => el.classList.remove('open'));
            el.addEventListener('click', e => { if (e.target === el) el.classList.remove('open'); });
            el._sync = () => { const s = load(); bg.value = s.bg; glass.value = s.glass; show(); };
        }
        el._sync();
        el.classList.add('open');
    }

    document.addEventListener('DOMContentLoaded', () => {
        document.head.appendChild(style);   // после стилей страницы, чтобы перекрыть их

        if (document.querySelector('.navbar-container')) {
            const hint = document.createElement('div');
            hint.className = 'nav-hint';
            document.body.appendChild(hint);
        }

        const logout = document.querySelector('.logout-btn');   // есть только в профиле
        if (logout) {
            const gear = document.createElement('button');
            gear.type = 'button';
            gear.className = 'gear-btn';
            gear.title = 'Настройки сайта';
            gear.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
            gear.addEventListener('click', openSettings);
            const row = document.createElement('div');          // «Выйти» и шестерёнка в один ряд
            row.style.cssText = 'display:flex;align-items:flex-end;align-self:flex-start';
            logout.insertAdjacentElement('beforebegin', row);
            row.appendChild(logout);
            row.appendChild(gear);
        }
    });
})();
