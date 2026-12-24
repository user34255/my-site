// ═══════════════════════════════════════════════════════
//  comments.js — комментарии: ответы, лайки, правка, удаление, сортировка
//  Подключается в news.html после основного скрипта
// ═══════════════════════════════════════════════════════
const cm = { list: [], likes: [], sortBy: 'date', sortDir: 'desc', open: new Set(), replyTo: null, editing: null, draft: '' };

const CM_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>';
const CM_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>';
const CM_PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
const CM_NEED_SQL = 'Сначала выполните comments-upgrade.sql в Supabase';

// ── Оформление ──────────────────────────────────────────
(function () {
    const st = document.createElement('style');
    st.textContent = `
    .cm-sort { display:flex; justify-content:flex-end; align-items:center; gap:10px; padding:12px 36px 0; flex-shrink:0; }
    .comments-list { min-height:120px; }
    .comments-list > * { flex-shrink:0; }
    .cm-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-top:8px; }
    .cm-btn { display:inline-flex; align-items:center; gap:6px; cursor:pointer; border-radius:20px; padding:5px 12px;
        font-family:'basis33',monospace; font-size:14px; color:rgba(255,255,255,0.8);
        background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); transition:background 0.2s; }
    .cm-btn:hover { background:rgba(255,255,255,0.18); color:#fff; }
    .cm-btn svg { width:14px; height:14px; }
    .cm-btn.on { background:rgba(0,150,157,0.4); border-color:#00969d; color:#fff; }
    .cm-btn.static, .cm-btn.static:hover { cursor:default; background:none; border-color:transparent; color:rgba(255,255,255,0.65); padding-left:4px; padding-right:4px; }
    .cm-btn.danger { color:#ff9a9a; }
    .cm-link { background:none; border:none; cursor:pointer; padding:6px 0; font-family:'basis33',monospace; font-size:15px; color:#00c0ca; }
    .cm-replies { margin:12px 0 0 44px; display:flex; flex-direction:column; gap:14px; border-left:2px solid rgba(0,150,157,0.35); padding-left:14px; }
    .cm-more { margin:4px 0 0 44px; }
    .cm-form { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
    .cm-field { flex:1 1 200px; min-width:0; border-radius:24px; padding:9px 16px; outline:none; color:#fff; font-family:'basis33',monospace; font-size:15px;
        background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); }
    .cm-field:focus { border-color:#00969d; }
    .cm-status { color:#ffb4b4; font-family:'basis33',monospace; font-size:14px; padding:0 36px; flex-shrink:0; }
    .key-popup-overlay { z-index:99998; }
    `;
    document.head.appendChild(st);
})();

const cmList = () => document.getElementById('commentsList');

function cmError(message) {
    let el = document.getElementById('cmStatus');
    if (!el) {
        el = document.createElement('div');
        el.id = 'cmStatus';
        el.className = 'cm-status';
        document.getElementById('commentInputArea').before(el);
    }
    el.textContent = message;
    clearTimeout(cmError.timer);
    cmError.timer = setTimeout(() => { el.textContent = ''; }, 6000);
}

// ── Открыть / закрыть ───────────────────────────────────
async function openComments(postId) {
    currentPostId = postId;
    Object.assign(cm, { list: [], likes: [], replyTo: null, editing: null, draft: '' });
    cm.open.clear();
    cmBuildSortBar();
    document.getElementById('commentsModal').classList.add('show');
    cmList().innerHTML = '<div class="no-comments">Загрузка...</div>';
    cmInputArea();
    await cmLoad();
}

function closeComments() {
    document.getElementById('commentsModal').classList.remove('show');
    currentPostId = null;
}

function cmInputArea() {
    const area = document.getElementById('commentInputArea');
    if (role === 'viewer' || !user) {
        area.innerHTML = '<div class="viewer-comment-note">Войдите с ключом чтобы комментировать</div>';
        return;
    }
    area.innerHTML = `
        <div class="comment-input-row">
            <input class="comment-input" id="commentInput" placeholder="Написать комментарий..." maxlength="300" autocomplete="off">
            <button class="comment-send" onclick="sendComment()">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
        </div>`;
}

async function cmLoad() {
    const postId = currentPostId;
    try {
        const { data, error } = await db.from('comments').select('*').eq('post_id', postId).order('created_at', { ascending: true });
        if (error) throw error;
        let likes = [];
        if (data && data.length) {
            const res = await db.from('comment_likes').select('comment_id, user_id, type').in('comment_id', data.map(c => c.id));
            if (res.error) console.warn(res.error); else likes = res.data || [];
        }
        if (postId !== currentPostId) return;   // уже открыли другой пост
        cm.list = data || [];
        cm.likes = likes;
        countSetAt[postId] = Date.now();
        setCommentCount(postId, cm.list.length);   // после отправки и удаления счётчик меняется сразу
        cmRender();
        refreshAuthors();
    } catch (e) {
        console.error('Ошибка комментариев:', e);
        cmList().innerHTML = '<div class="no-comments">Ошибка загрузки комментариев</div>';
    }
}

// ── Сортировка (как в ленте) ────────────────────────────
function cmBuildSortBar() {
    if (document.getElementById('cmSort')) return;
    const bar = document.createElement('div');
    bar.id = 'cmSort';
    bar.className = 'cm-sort';
    bar.innerHTML = `
        <button class="sort-btn active" data-sort="date">Дата</button>
        <button class="sort-btn" data-sort="likes">Популярность</button>
        <button class="sort-dir-btn" data-dir="1" title="Направление"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg></button>`;
    bar.addEventListener('click', e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.sort) cm.sortBy = btn.dataset.sort;
        else cm.sortDir = cm.sortDir === 'desc' ? 'asc' : 'desc';
        bar.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort === cm.sortBy));
        bar.querySelector('.sort-dir-btn').classList.toggle('asc', cm.sortDir === 'asc');
        cmRender();
    });
    cmList().before(bar);
}

function cmCount(id, type) {
    const owner = (cm.list.find(c => c.id === id) || {}).author_id;   // свои оценки не считаются
    return cm.likes.filter(l => l.comment_id === id && l.type === type && l.user_id !== owner).length;
}

function cmSorted(items) {
    const k = cm.sortDir === 'desc' ? -1 : 1;
    const score = c => cmCount(c.id, 'like') - cmCount(c.id, 'dislike');
    return [...items].sort((a, b) => {
        const byDate = parseDbDate(a.created_at) - parseDbDate(b.created_at);
        return k * (cm.sortBy === 'likes' ? (score(a) - score(b) || byDate) : byDate);
    });
}

// ── Отрисовка ───────────────────────────────────────────
function cmItemHTML(c) {
    const mine = user && c.author_id === user.id;
    const my = user ? cm.likes.find(l => l.comment_id === c.id && l.user_id === user.id) : null;
    const avatar = c.author_avatar ? `<img src="${escHtml(c.author_avatar)}" alt="">` : CM_PERSON;
    const body = cm.editing === c.id
        ? `<div class="cm-form"><input class="cm-field" data-field="edit" maxlength="300" value="${escHtml(cm.draft)}">
             <button class="cm-btn on" data-act="save" data-id="${c.id}">Сохранить</button>
             <button class="cm-btn" data-act="cancel">Отмена</button></div>`
        : `<div class="comment-text">${wrapLongWords(escHtml(c.text))}</div>`;
    const replyForm = cm.replyTo === c.id
        ? `<div class="cm-form"><input class="cm-field" data-field="reply" maxlength="300" placeholder="Ваш ответ..." value="${escHtml(cm.draft)}">
             <button class="cm-btn on" data-act="send-reply" data-id="${c.id}">Ответить</button>
             <button class="cm-btn" data-act="cancel">Отмена</button></div>`
        : '';
    return `
        <div class="comment-item" data-author="${c.author_id || ''}">
            <div class="comment-avatar">${avatar}</div>
            <div class="comment-body">
                <div class="comment-nick">${escHtml(c.author_nick)}</div>
                ${body}
                <div class="comment-time">${timeAgo(c.created_at)}</div>
                <div class="cm-actions">
                    ${mine
                        ? `<span class="cm-btn static" title="Оценки вашего комментария">${CM_UP}<span>${cmCount(c.id, 'like')}</span></span>
                    <span class="cm-btn static" title="Оценки вашего комментария">${CM_DOWN}<span>${cmCount(c.id, 'dislike')}</span></span>`
                        : `<button class="cm-btn ${my && my.type === 'like' ? 'on' : ''}" data-act="like" data-id="${c.id}">${CM_UP}<span>${cmCount(c.id, 'like')}</span></button>
                    <button class="cm-btn ${my && my.type === 'dislike' ? 'on' : ''}" data-act="dislike" data-id="${c.id}">${CM_DOWN}<span>${cmCount(c.id, 'dislike')}</span></button>
                    ${role !== 'viewer' && user ? `<button class="cm-btn" data-act="reply" data-id="${c.id}">Ответить</button>` : ''}`}
                    ${mine && role !== 'viewer' ? `<button class="cm-btn" data-act="edit" data-id="${c.id}">Изменить</button>
                    <button class="cm-btn danger" data-act="delete" data-id="${c.id}">Удалить</button>` : ''}
                </div>
                ${replyForm}
            </div>
        </div>`;
}

function cmRender() {
    const list = cmList();
    const roots = cm.list.filter(c => !c.parent_id);
    if (!roots.length) { list.innerHTML = '<div class="no-comments">Пока нет комментариев</div>'; return; }
    const top = list.scrollTop;
    list.innerHTML = cmSorted(roots).map(c => {
        const replies = cm.list.filter(r => r.parent_id === c.id);   // ответы идут по порядку
        const open = cm.open.has(c.id);
        return `<div class="cm-thread">
            ${cmItemHTML(c)}
            ${replies.length ? `<div class="cm-more"><button class="cm-link" data-act="toggle" data-id="${c.id}">${open ? 'Скрыть ответы' : 'Показать ответы (' + replies.length + ')'}</button></div>` : ''}
            ${replies.length && open ? `<div class="cm-replies">${replies.map(cmItemHTML).join('')}</div>` : ''}
        </div>`;
    }).join('');
    list.scrollTop = top;
}

// Вызывается из ленты, когда кто-то сменил ник или аватарку
function syncCommentAuthor(person) {
    cm.list.forEach(c => {
        if (c.author_id === person.id) { c.author_nick = person.nickname; c.author_avatar = person.avatar_url; }
    });
}

// ── Действия ────────────────────────────────────────────
async function cmInsert(text, parentId) {
    const row = { post_id: currentPostId, author_id: user.id, author_nick: user.nickname, author_avatar: user.avatar_url || null, text };
    if (parentId) row.parent_id = parentId;
    const { error } = await db.from('comments').insert(row);
    if (error) throw error;
}

async function sendComment() {
    const input = document.getElementById('commentInput');
    if (!user || !currentPostId || !input) return;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    try { await cmInsert(text); await cmLoad(); }
    catch (e) { console.error(e); input.value = text; cmError('Не удалось отправить комментарий'); }
}

async function cmAction(act, id, button) {
    if (act === 'cancel') { cm.replyTo = cm.editing = null; cm.draft = ''; return cmRender(); }
    if (act === 'toggle') { cm.open.has(id) ? cm.open.delete(id) : cm.open.add(id); cmRender(); return refreshAuthors(); }
    if (!user || role === 'viewer') return openKeyPopup();
    const c = cm.list.find(x => x.id === id);
    if (!c) return;

    // себя нельзя ни оценивать, ни отвечать себе
    if (c.author_id === user.id && ['like', 'dislike', 'reply', 'send-reply'].includes(act)) return;

    if (act === 'reply') {
        cm.editing = null; cm.replyTo = id;
        cm.draft = c.parent_id ? c.author_nick + ', ' : '';
        cmRender(); return cmFocus('reply');
    }
    if (act === 'edit') {
        cm.replyTo = null; cm.editing = id; cm.draft = c.text;
        cmRender(); return cmFocus('edit');
    }
    if (act === 'delete' && !button.dataset.sure) {
        // первое нажатие только спрашивает подтверждение
        button.dataset.sure = '1';
        button.textContent = cm.list.some(r => r.parent_id === id) ? 'Удалить с ответами?' : 'Точно удалить?';
        setTimeout(() => { if (button.isConnected) { delete button.dataset.sure; button.textContent = 'Удалить'; } }, 3000);
        return;
    }

    if (cmAction.busy) return;
    cmAction.busy = true;
    try {
        if (act === 'like' || act === 'dislike') {
            const mine = cm.likes.find(l => l.comment_id === id && l.user_id === user.id);
            let res;
            if (mine && mine.type === act) res = await db.from('comment_likes').delete().eq('comment_id', id).eq('user_id', user.id);
            else if (mine) res = await db.from('comment_likes').update({ type: act }).eq('comment_id', id).eq('user_id', user.id);
            else res = await db.from('comment_likes').insert({ comment_id: id, user_id: user.id, type: act });
            if (res.error) throw new Error(CM_NEED_SQL);
            if (mine && mine.type === act) cm.likes = cm.likes.filter(l => l !== mine);
            else if (mine) mine.type = act;
            else cm.likes.push({ comment_id: id, user_id: user.id, type: act });
            cmRender();
        } else if (act === 'send-reply') {
            const text = cm.draft.trim();
            if (!text) return;
            const root = c.parent_id || c.id;
            try { await cmInsert(text, root); } catch (e) { throw new Error(CM_NEED_SQL); }
            cm.replyTo = null; cm.draft = ''; cm.open.add(root);
            await cmLoad();
        } else if (act === 'save') {
            const text = cm.draft.trim();
            if (!text) return cmError('Комментарий не может быть пустым');
            const { data, error } = await db.from('comments').update({ text }).eq('id', id).eq('author_id', user.id).select();
            if (error || !data || !data.length) throw new Error('Не удалось сохранить изменения');
            c.text = text; cm.editing = null; cm.draft = '';
            cmRender();
        } else if (act === 'delete') {
            const { data, error } = await db.from('comments').delete().eq('id', id).eq('author_id', user.id).select();
            if (error || !data || !data.length) throw new Error('Не удалось удалить комментарий');
            await cmLoad();
        }
    } catch (e) {
        console.error(e);
        cmError(e.message || 'Что-то пошло не так');
    } finally {
        cmAction.busy = false;
    }
}

function cmFocus(field) {
    const el = cmList().querySelector(`[data-field="${field}"]`);
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
}

cmList().addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) cmAction(b.dataset.act, b.dataset.id, b);
});
cmList().addEventListener('input', e => { if (e.target.dataset.field) cm.draft = e.target.value; });
cmList().addEventListener('keydown', e => {
    const field = e.target.dataset.field;
    if (!field || e.key !== 'Enter') return;
    e.preventDefault();
    cmAction(field === 'reply' ? 'send-reply' : 'save', field === 'reply' ? cm.replyTo : cm.editing);
});
