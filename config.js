// ── Supabase SDK ────────────────────────────────────────
const SUPA_URL  = 'https://itojilitujiabyigwnda.supabase.co';
const SUPA_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml0b2ppbGl0dWppYWJ5aWd3bmRhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzMTYwMjYsImV4cCI6MjA5OTg5MjAyNn0.kRSV1fvB88HGBxEdmCfi9af6t1uwLmPHFG9tjYk_sZY';
const IK_ENDPOINT = 'https://ik.imagekit.io/4fsc9mrry';

// Объект CONFIG для обратной совместимости
window.CONFIG = {
    supabase: {
        url: SUPA_URL,
        anon: SUPA_ANON
    }
};

// Безопасная инициализация: проверяем, что библиотека Supabase загрузилась
window.db = null;
if (window.supabase) {
    window.db = window.supabase.createClient(SUPA_URL, SUPA_ANON);
} else {
    console.error("Supabase SDK не загружен! Проверьте порядок подключения скриптов в HTML.");
}
const db = window.db; // Сохраняем локальную ссылку для функций ниже

// ── Текущий пользователь ────────────────────────────────
function getCurrentUser() {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
}

function getRole() {
    return localStorage.getItem('role');
}

// ── Плавный переход ─────────────────────────────────────
function goTo(page) {
    document.body.style.transition = 'opacity 0.3s ease';
    document.body.style.opacity = '0';
    setTimeout(() => { window.location.href = page; }, 310);
}

// ── Время назад (с поправкой на часовой пояс) ───────────
function timeAgo(dateStr) {
    // Принудительно указываем браузеру, что дата из базы - это UTC
    let safeDateStr = dateStr;
    if (!safeDateStr.endsWith('Z') && !safeDateStr.includes('+')) {
        safeDateStr += 'Z';
    }

    const diff = Date.now() - new Date(safeDateStr).getTime();
    
    // Защита от рассинхрона
    if (diff < 0) return 'только что';

    const m = Math.floor(diff / 60000);
    if (m < 1)  return 'только что';
    if (m < 60) return m + ' мин. назад';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' ч. назад';
    return Math.floor(h / 24) + ' дн. назад';
}

// ── Сжатие изображения ──────────────────────────────────
function compressImage(file, maxWidth = 1200) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let w = img.width, h = img.height;
                if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
                canvas.width = w; canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                canvas.toBlob(blob => resolve(new File([blob], file.name, { type: 'image/jpeg' })), 'image/jpeg', 0.85);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// ── Загрузка фото в Supabase Storage ───────────────────
async function uploadPhoto(file) {
    if (!db) throw new Error("База данных не подключена");
    const compressed = await compressImage(file);
    const ext  = 'jpg';
    const name = `photo_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { data, error } = await db.storage.from('photos').upload(name, compressed, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    const { data: urlData } = db.storage.from('photos').getPublicUrl(name);
    return urlData.publicUrl;
}

// ── Аватар по умолчанию (SVG data URI) ─────────────────
const DEFAULT_AVATAR = `data:image/svg+xml,%3Csvg viewBox='0 0 24 24' fill='none' stroke='%2300969d' stroke-width='2' xmlns='http://www.w3.org/2000/svg'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpolyline points='21 15 16 10 5 21'/%3E%3C/svg%3E`;

// ── Навигация: перехватить все ссылки ──────────────────
function initNavLinks() {
    document.querySelectorAll('a[href]').forEach(link => {
        link.addEventListener('click', function(e) {
            const href = this.getAttribute('href');
            if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto')) return;
            if (href === 'create.html' && getRole() === 'viewer') {
                e.preventDefault();
                if (typeof openKeyPopup === 'function') openKeyPopup();
                return;
            }
            e.preventDefault();
            goTo(href);
        });
    });
}

// ── Базовые функции работы с БД (REST API) ──────────────
async function sbSelect(table, query) {
    const res = await fetch(`${SUPA_URL}/rest/v1/${table}?${query}`, {
        headers: {
            'apikey': SUPA_ANON,
            'Authorization': 'Bearer ' + SUPA_ANON
        }
    });
    if (!res.ok) throw new Error(await res.text());
    return await res.json();
}

async function sbUpdate(table, query, data) {
    const res = await fetch(`${SUPA_URL}/rest/v1/${table}?${query}`, {
        method: 'PATCH',
        headers: {
            'apikey': SUPA_ANON,
            'Authorization': 'Bearer ' + SUPA_ANON,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal'
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error(await res.text());
}

async function sbInsert(table, data) {
    const res = await fetch(`${SUPA_URL}/rest/v1/${table}`, {
        method: 'POST',
        headers: {
            'apikey': SUPA_ANON,
            'Authorization': 'Bearer ' + SUPA_ANON,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal'
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error(await res.text());
}

async function sbDelete(table, query) {
    const res = await fetch(`${SUPA_URL}/rest/v1/${table}?${query}`, {
        method: 'DELETE',
        headers: {
            'apikey': SUPA_ANON,
            'Authorization': 'Bearer ' + SUPA_ANON,
            'Prefer': 'return=minimal'
        }
    });
    if (!res.ok) throw new Error(await res.text());
}


// ── Удаление файлов из Storage (бакет photos) ───────────
function storagePathFromUrl(url) {
    const marker = '/storage/v1/object/public/photos/';
    if (!url) return null;
    const i = url.indexOf(marker);
    if (i < 0) return null;
    return decodeURIComponent(url.slice(i + marker.length).split('?')[0]);
}

// Не бросает ошибку: если файл не удалился, сайт продолжает работать
async function deleteStorageFiles(urls) {
    try {
        const paths = (urls || []).map(storagePathFromUrl).filter(Boolean);
        if (!paths.length) return;
        const res = await fetch(`${SUPA_URL}/storage/v1/object/photos`, {
            method: 'DELETE',
            headers: {
                'apikey': SUPA_ANON,
                'Authorization': 'Bearer ' + SUPA_ANON,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ prefixes: paths })
        });
        if (!res.ok) console.warn('Не удалось удалить файлы из Storage:', await res.text());
    } catch (e) {
        console.warn('Не удалось удалить файлы из Storage:', e);
    }
}


// ── Дата из базы всегда считается UTC (в базе нет часового пояса) ──
function parseDbDate(str) {
    let s = String(str);
    if (s.includes('T') && !/(Z|[+-]\d{2}(:?\d{2})?)$/.test(s.split('T')[1])) s += 'Z';
    return new Date(s);
}


// ── Несколько видео в одном посте (ссылки хранятся в video_url через перенос строки) ──
function parseVideoUrls(field) {
    if (!field) return [];
    return String(field).split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
}
function joinVideoUrls(arr) {
    return (arr || []).join('\n');
}


// ── Длинные «слова» без пробелов помечаем, чтобы они переносились по краю строки ──
// На вход подаётся уже экранированный текст (после escHtml)
function wrapLongWords(safeText) {
    return String(safeText).replace(/\S{15,}/g, '<span class="long-word">$&</span>');
}
