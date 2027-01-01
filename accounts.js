// Accounts and favorites (Supabase). Paste your two PUBLIC values below.
const { SUPABASE_URL = '', SUPABASE_KEY = 'PASTE' } = window.CONFIG || {};

(() => {
    const ready = window.supabase && SUPABASE_URL.startsWith('https://') && !SUPABASE_KEY.startsWith('PASTE');
    const db = ready ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
    let user = null, favorites = new Map(), showFavs = false, signup = false;
    const $ = id => document.getElementById(id);
    const keyOf = m => `${m.title.toLowerCase()}|${m.year}`;

    document.head.insertAdjacentHTML('beforeend', `<style>
        body { padding-bottom: calc(84px + env(safe-area-inset-bottom)) !important; }
        #nav { position:fixed; z-index:30; left:50%; transform:translateX(-50%); bottom:calc(10px + env(safe-area-inset-bottom)); display:flex; gap:4px; width:min(94vw,420px); padding:6px; border-radius:22px; background:rgba(15,23,42,.96); border:1px solid #334155; box-shadow:0 10px 30px rgba(0,0,0,.5); }
        #nav button { flex:1; min-height:52px; border-radius:16px; color:#cbd5e1; font-size:12px; font-weight:600; line-height:1.3; }
        #nav button span { display:block; font-size:20px; }
        #nav button[aria-current=page] { background:#4f46e5; color:#fff; }
        #account { width:min(96vw,440px); max-height:92dvh; padding:0; border-radius:24px; border:1px solid #334155; background:#0f172a; color:#f1f5f9; }
        #account::backdrop { background:rgba(2,6,23,.8); }
        .sheet { padding:24px; display:grid; gap:12px; }
        #account form, #signed-in { display:grid; gap:12px; }
        #account [hidden] { display:none !important; }
        #account button { min-height:48px; border-radius:14px; background:#1e293b; color:#fff; font-weight:600; }
        #account button[type=submit] { background:#4f46e5; }
        #account #google { background:#fff; color:#111827; }
        #account input:not([type=checkbox]) { font-size:16px; padding:13px; border-radius:12px; background:#020617; border:1px solid #334155; color:#fff; width:100%; }
        #auth-title { font-size:24px; font-weight:800; text-align:center; }
        #avatar { width:80px; height:80px; margin:0 auto; border-radius:50%; display:grid; place-items:center; font-size:34px; font-weight:800; background:linear-gradient(135deg,#6366f1,#db2777); }
        #hello { font-size:22px; font-weight:800; text-align:center; }
        #who { text-align:center; color:#94a3b8; font-size:14px; overflow-wrap:anywhere; margin-top:-8px; }
        .card-row { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:14px 16px; border-radius:14px; background:#020617; border:1px solid #1e293b; }
        #account #delete-me { background:none; color:#fda4af; font-size:13px; }
        .movie-card { position:relative; }
        .fav { position:absolute; top:8px; right:8px; z-index:20; width:44px; height:44px; border-radius:50%; background:rgba(2,6,23,.82); border:1px solid rgba(255,255,255,.35); color:#fff; font-size:24px; line-height:1; }
        .fav[aria-pressed=true] { background:#e11d48; border-color:#fda4af; }
        .movie-card > div:nth-of-type(1) > span:first-child, .movie-card > div:nth-of-type(1) > div:first-child { max-width:calc(100% - 64px); }
        #modal-fav { width:100%; min-height:48px; margin-top:10px; border-radius:14px; background:#1e293b; border:1px solid #475569; color:#fff; font-weight:700; }
        #modal-fav[aria-pressed=true] { background:#e11d48; border-color:#fda4af; }
    </style>`);
    document.body.insertAdjacentHTML('beforeend', `<nav id="nav" aria-label="Main">
        <button id="nav-browse" aria-current="page"><span>🎬</span>Browse</button>
        <button id="fav-toggle"><span>♥</span>Favorites <b id="fav-count"></b></button>
        <button id="nav-friends"><span>👥</span>Friend Favorites</button>
        <button id="account-open"><span>👤</span><em id="nav-name" style="font-style:normal">Sign in</em></button>
    </nav>
    <dialog id="account"><div class="sheet">
        <form id="auth-form">
            <strong id="auth-title">Sign in</strong>
            <button type="button" id="google">Continue with Google</button>
            <span style="text-align:center;color:#94a3b8">or use email</span>
            <input name="first" placeholder="First name" autocomplete="given-name" maxlength="40">
            <input name="username" placeholder="Username" autocomplete="username" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="3-20 letters, numbers or _">
            <input name="email" type="email" placeholder="Email" autocomplete="email" required>
            <input name="password" type="password" placeholder="Password (8+ characters)" minlength="8" required>
            <label class="signup-only"><input name="optin" type="checkbox"> Email me FreeMovie Portal updates (optional)</label>
            <p id="auth-msg" role="alert"></p>
            <button type="submit" id="auth-submit">Sign in</button>
            <button type="button" id="auth-switch">Create an account</button>
        </form>
        <div id="signed-in" hidden>
            <div id="avatar"></div>
            <div id="hello"></div>
            <div id="who"></div>
            <button type="button" id="see-favs"></button>
            <label class="card-row">Email me updates <input id="optin" type="checkbox" style="width:22px;height:22px"></label>
            <button type="button" id="sign-out">Sign out</button>
            <button type="button" id="delete-me">Delete my account</button>
        </div>
        <button type="button" id="account-close">Close</button>
    </div></dialog>`);
    document.querySelector('#modal-watch-link').parentNode.insertAdjacentHTML('beforeend', '<button type="button" id="modal-fav">♡ Add to favorites</button>');
    const dialog = $('account'), form = $('auth-form');

    function mode(isSignup) {
        signup = isSignup;
        for (const name of ['first', 'username']) {
            form.elements[name].hidden = !isSignup;
            form.elements[name].required = isSignup;
        }
        form.querySelector('.signup-only').hidden = !isSignup;
        form.elements.password.autocomplete = isSignup ? 'new-password' : 'current-password';
        $('auth-title').textContent = $('auth-submit').textContent = isSignup ? 'Create account' : 'Sign in';
        $('auth-switch').textContent = isSignup ? 'I already have an account' : 'Create an account';
        $('auth-msg').textContent = db ? '' : 'Accounts are not set up yet.';
    }

    function setUser(next) {
        user = next;
        const meta = user?.user_metadata || {};
        const first = meta.first_name || (meta.full_name || '').split(' ')[0];
        $('nav-name').textContent = user ? first || 'Profile' : 'Sign in';
        $('avatar').textContent = (first || user?.email || '?')[0].toUpperCase();
        $('who').textContent = user?.email || '';
        $('hello').textContent = user ? `Hi ${first || 'there'}${meta.username ? ` (@${meta.username})` : ''}` : '';
        $('optin').checked = !!meta.email_opt_in;
        form.hidden = !!user;
        $('signed-in').hidden = !user;
        if (!user) { favorites = new Map(); showFavs = false; showFriends = false; shared = null; links = []; }
    }

    async function loadFavorites() {
        if (!user) return renderMovies();
        const { data, error } = await db.from('favorites').select('movie_key,movie');
        if (error) return showStatus('Could not load your favorites.', 'error');
        favorites = new Map(data.map(r => [r.movie_key, r.movie]));
        renderMovies();
        paint();
    }

    async function toggle(movie) {
        if (!user) { mode(false); return dialog.showModal(); }
        const key = keyOf(movie), had = favorites.has(key);
        const { error } = had
            ? await db.from('favorites').delete().match({ user_id: user.id, movie_key: key })
            : await db.from('favorites').insert({ user_id: user.id, movie_key: key, movie });
        if (error) return showStatus('Could not save that favorite. Try again.', 'error');
        had ? favorites.delete(key) : favorites.set(key, movie);
        if (showFriends) await loadFriends();
        if (showFavs || showFriends) renderMovies();
        paint();
    }

    let modalMovie = null, showFriends = false, shared = null, forced = null, links = [];

    // Friends' data comes from other accounts, so rebuild each movie from safe values only
    const RATINGS = ['G', 'PG', 'PG-13', 'R'];
    const APP_NAMES = ['Pluto TV', 'Tubi', 'Roku', 'Fandango', 'YouTube'];
    const text = (v, max) => String(v ?? '').replace(/[<>"`]/g, '').slice(0, max);
    const link = v => /^https:\/\/[^\s"'<>`]+$/.test(v) ? v : '';
    function safeMovie(m) {
        const sources = (m.sources || [{ service: m.service, url: m.watchUrl }])
            .filter(x => APP_NAMES.includes(x.service)).map(x => ({ service: x.service, url: link(x.url) }));
        return {
            title: text(m.title, 150), year: Number(m.year) || 0,
            rating: [...RATINGS, 'NC-17', 'NR'].includes(m.rating) ? m.rating : 'NR',
            runtime: /^\d+h \d\dm$/.test(m.runtime) ? m.runtime : 'N/A',
            tomatometer: typeof m.tomatometer === 'number' ? m.tomatometer : '—',
            synopsis: text(m.synopsis, 800), emoji: '🎬', colors: ['#1d4ed8', '#7c3aed'],
            poster: link(m.poster).startsWith('https://image.tmdb.org/') ? m.poster : '',
            sources, service: sources.map(x => x.service).join(' + '), watchUrl: sources[0]?.url || ''
        };
    }

    // Returns every favorited movie with its number of fans (no user details)
    async function loadFriends() {
        const mine = await db.rpc('my_friendships');
        links = mine.data || [];
        renderLinks();
        const { data, error } = await db.rpc('friend_favorites');
        if (error) { shared = []; return showStatus('Could not load Friend Favorites.', 'error'); }
        const current = new Map(mergeMovies(Object.values(movieDatabase).flat()).map(m => [keyOf(m), m]));
        shared = data.map(row => {
            const m = safeMovie(row.movie);
            return { ...(current.get(keyOf(m)) || m), fans: Number(row.fans) };
        });
    }

    // Friend list and requests (names are inserted as plain text)
    function renderLinks() {
        const box = $('friend-list');
        box.replaceChildren();
        const groups = [['Requests for you', l => l.status === 'pending' && l.incoming], ['Waiting for reply', l => l.status === 'pending' && !l.incoming], ['Friends', l => l.status === 'accepted']];
        for (const [title, match] of groups) {
            const items = links.filter(match);
            if (!items.length) continue;
            box.append(Object.assign(document.createElement('strong'), { textContent: title }));
            for (const l of items) {
                const row = document.createElement('div');
                row.className = 'friend-row';
                row.append(Object.assign(document.createElement('span'), { textContent: `${l.name} · ${l.email}` }));
                const button = (label, run) => row.append(Object.assign(document.createElement('button'), { type: 'button', textContent: label, onclick: async () => {
                    const { error } = await run();
                    if (error) showStatus('That did not work. Try again.', 'error');
                    await refreshFriends();
                } }));
                const answer = status => () => db.from('friendships').update({ status }).eq('id', l.id);
                const remove = () => db.from('friendships').delete().eq('id', l.id);
                if (l.status === 'pending' && l.incoming) { button('Accept', answer('accepted')); button('Decline', answer('declined')); }
                else button(l.status === 'accepted' ? 'Remove' : 'Cancel', remove);
                box.append(row);
            }
        }
    }

    async function refreshFriends() {
        await loadFriends();
        renderMovies(); paint();
    }

    async function addFriend(e) {
        e.preventDefault();
        const msg = $('friend-msg');
        msg.textContent = 'One moment...';
        const { data, error } = await db.rpc('send_friend_request', { friend_email: $('friend-email').value });
        if (error) return msg.textContent = 'Could not send the request.';
        msg.textContent = data.message;
        if (data.id) {
            e.target.reset();
            const sent = await db.functions.invoke('friend-email', { body: { id: data.id } });
            msg.textContent = sent.error ? 'Request saved, but the email did not send. They can still accept in the app.' : 'Request sent and emailed.';
        }
        await refreshFriends();
    }

    async function openFriends() {
        if (!user) { mode(false); return dialog.showModal(); }
        $('search').value = ''; $('kids').checked = false; $('sort').value = '';
        filterByService('All');
        showFriends = true; showFavs = false; shared = null;
        window.scrollTo({ top: 0 });
        renderMovies(); paint();
        await loadFriends();
        renderMovies(); paint();
    }

    function pickRandom() {
        const max = RATINGS.indexOf($('max-rating').value);
        const pool = (shared || []).filter(m => RATINGS.includes(m.rating) && RATINGS.indexOf(m.rating) <= max);
        if (!pool.length) return $('pick-msg').textContent = `No favorited movies are rated ${$('max-rating').value} or lower.`;
        const movie = pool[Math.floor(Math.random() * pool.length)];
        $('pick-msg').textContent = `Tonight's pick: ${movie.title} (${movie.rating})`;
        forced = [movie];
        window.openModal(0);
        forced = null;
    }

    // "New" comes from movies.json (addedAt); "Leaving Soon" from the leaving_soon table
    let leaving = new Map();
    const daysFromNow = date => (Date.parse(date) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000;
    const tagsFor = m => {
        const tags = [];
        if (m?.addedAt && daysFromNow(m.addedAt) >= -4) tags.push(['New', '#065f46']);
        const date = m && leaving.get(keyOf(m));
        if (date && daysFromNow(date) >= 0 && daysFromNow(date) <= 14) tags.push(['Leaving Soon', '#9a3412']);
        return tags;
    };
    const tag = ([label, color]) => Object.assign(document.createElement('span'), { className: 'tag', textContent: label, style: `background:${color}` });

    function paint() {
        const list = window.visibleMovies();
        document.querySelectorAll('#movies-grid .movie-card').forEach((card, i) => {
            card.querySelectorAll('.tag').forEach(el => el.remove());
            card.lastElementChild.append(...tagsFor(list[i]).map(tag));
        });
        document.querySelectorAll('.fav').forEach(b => {
            const m = list[b.dataset.i];
            const on = !!m && favorites.has(keyOf(m));
            b.textContent = on ? '♥' : '♡';
            b.setAttribute('aria-pressed', on);
        });
        $('fav-count').textContent = favorites.size || '';
        $('see-favs').textContent = `♥ My favorites (${favorites.size})`;
        $('nav-browse').toggleAttribute('aria-current', !showFavs && !showFriends);
        $('fav-toggle').toggleAttribute('aria-current', showFavs);
        $('nav-friends').toggleAttribute('aria-current', showFriends);
        for (const id of ['nav-browse', 'fav-toggle', 'nav-friends']) if ($(id).hasAttribute('aria-current')) $(id).setAttribute('aria-current', 'page');
        document.body.classList.toggle('friends', showFriends);
        $('friends-panel').hidden = !showFriends;
        $('pick').disabled = shared === null;
        if (showFriends) {
            const shown = window.visibleMovies();
            $('section-title').textContent = 'Friend Favorites';
            $('section-subtitle').textContent = 'Movies favorited by 2 or more of you and your friends.';
            $('friends-empty').textContent = shared === null ? 'Loading...' : shown.length ? '' : !links.some(l => l.status === 'accepted') ? 'Add friends to see shared favorites.' : 'No movies';
            document.querySelectorAll('#movies-grid .movie-card').forEach((card, i) => {
                if (shown[i] && !card.querySelector('.fans')) card.lastElementChild.insertAdjacentHTML('beforeend', `<span class="fans" style="padding:0 12px 10px">♥ ${shown[i].fans} people</span>`);
            });
        } else if (showFavs) {
            $('section-title').textContent = 'My Favorites';
            $('section-subtitle').textContent = favorites.size ? 'Movies you saved. Tap a heart to remove one.' : 'Nothing saved yet. Go to Browse and tap ♡ on a movie.';
        } else if (!$('search').value.trim()) {
            $('section-subtitle').textContent = categoryLabels[currentCategory].subtitle;
        }
        if (modalMovie) {
            const on = favorites.has(keyOf(modalMovie));
            $('modal-fav').textContent = on ? '♥ In your favorites' : '♡ Add to favorites';
            $('modal-fav').setAttribute('aria-pressed', on);
        }
    }

    $('modal-fav').insertAdjacentHTML('afterend', `<button type="button" id="report-open">Not free anymore?</button>
        <form id="report-form" hidden><input id="report-note" maxlength="200" placeholder="Note (optional)"><button>Send report</button></form>
        <p id="report-msg" role="status"></p>`);
    document.head.insertAdjacentHTML('beforeend', `<style>
        .tag { display:inline-block; margin:0 0 0 6px; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; color:#fff; }
        #report-open { display:block; margin:6px auto 0; min-height:36px; font-size:12px; color:#94a3b8; text-decoration:underline; }
        #report-form { display:flex; gap:8px; margin-top:6px; }
        #report-form[hidden] { display:none; }
        #report-note { flex:1; min-width:0; min-height:40px; font-size:16px; padding:0 10px; border-radius:10px; background:#020617; border:1px solid #475569; color:#fff; }
        #report-form button { padding:0 12px; border-radius:10px; background:#4f46e5; color:#fff; font-size:13px; font-weight:700; }
        #report-msg { text-align:center; font-size:13px; color:#cbd5e1; }
    </style>`);
    function resetReport() {
        $('report-form').hidden = true;
        $('report-open').hidden = false;
        $('report-note').value = $('report-msg').textContent = '';
    }
    $('report-open').onclick = () => {
        if (!user) { closeModal(); mode(false); return dialog.showModal(); }
        $('report-open').hidden = true;
        $('report-form').hidden = false;
    };
    $('report-form').onsubmit = async e => {
        e.preventDefault();
        const movie = modalMovie;
        $('report-form').hidden = true;
        $('report-msg').textContent = 'Sending...';
        const { data, error } = await db.from('movie_reports')
            .insert({ movie_id: keyOf(movie), movie_title: movie.title, note: $('report-note').value.trim() || null })
            .select('id').single();
        if (error) return $('report-msg').textContent = error.code === '23505' ? 'You already reported this today.' : 'Could not send the report.';
        $('report-msg').textContent = 'Reported—thanks!';
        db.functions.invoke('report-email', { body: { id: data.id } });
    };
    db?.from('leaving_soon').select('*').then(({ data }) => {
        leaving = new Map((data || []).map(r => [keyOf({ title: r.title.trim(), year: r.year }), r.leaving_at]));
        paint();
    });

    const baseVisible = window.visibleMovies, baseSwitch = window.switchCategory, baseOpen = window.openModal;
    window.visibleMovies = () => {
        if (forced) return forced;
        if (!showFavs && !showFriends) return baseVisible();
        const current = new Map(mergeMovies(Object.values(movieDatabase).flat()).map(m => [keyOf(m), m]));
        const q = $('search').value.trim().toLowerCase();
        const list = showFriends
            ? (shared || []).filter(m => m.fans >= 2).sort((a, b) => b.fans - a.fans || a.title.localeCompare(b.title))
            : [...favorites].map(([key, saved]) => current.get(key) || saved);
        return list.filter(m =>
            m.title.toLowerCase().includes(q) && (!$('kids').checked || ['G', 'PG'].includes(m.rating)) &&
            (currentServiceFilter === 'All' || m.sources.some(s => s.service === currentServiceFilter)));
    };
    window.switchCategory = cat => { baseSwitch(cat); paint(); };
    window.openModal = i => { modalMovie = window.visibleMovies()[i]; resetReport(); baseOpen(i); paint(); };
    // Redraw hearts whenever the grid is rebuilt
    new MutationObserver(paint).observe($('movies-grid'), { childList: true });
    document.addEventListener('click', e => {
        const heart = e.target.closest('.fav');
        if (!heart) return;
        e.stopPropagation(); e.preventDefault();
        toggle(window.visibleMovies()[heart.dataset.i]);
    }, true);

    document.head.insertAdjacentHTML('beforeend', `<style>
        body.friends .cat-bar, body.friends .platform-bar, body.friends .toolbar { display:none !important; }
        body.friends #empty-state { display:none !important; }
        #friends-panel { padding:16px; margin-bottom:20px; border-radius:16px; background:#0f172a; border:1px solid #334155; display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
        #friends-panel[hidden] { display:none; }
        #friends-panel select, #friends-panel button { min-height:44px; font-size:16px; padding:0 14px; border-radius:12px; background:#020617; border:1px solid #475569; color:#fff; }
        #friends-panel button { background:#4f46e5; border:0; font-weight:700; }
        #friends-panel p { width:100%; margin:0; }
        #friend-form { display:flex; gap:8px; width:100%; }
        #friend-email { flex:1; min-width:0; min-height:44px; font-size:16px; padding:0 12px; border-radius:12px; background:#020617; border:1px solid #475569; color:#fff; }
        #friend-list { width:100%; display:grid; gap:8px; }
        .friend-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
        .friend-row span { flex:1; min-width:150px; overflow-wrap:anywhere; }
        .fans { font-size:12px; font-weight:700; color:#fda4af; }
    </style>`);
    $('movies-grid').insertAdjacentHTML('beforebegin', `<div id="friends-panel" hidden>
        <label for="max-rating">Highest rating</label>
        <select id="max-rating">${RATINGS.map(r => `<option${r === 'PG' ? ' selected' : ''}>${r}</option>`).join('')}</select>
        <button type="button" id="pick">🎲 Pick a random movie</button>
        <p id="pick-msg" role="status"></p>
        <p id="friends-empty"></p>
        <form id="friend-form"><input id="friend-email" type="email" placeholder="Friend's email" required><button>Add friend</button></form>
        <p id="friend-msg" role="status"></p>
        <div id="friend-list"></div>
    </div>`);
    $('friend-form').onsubmit = addFriend;
    $('pick').onclick = pickRandom;
    $('nav-friends').onclick = openFriends;
    // A tap on a category tab leaves My Favorites
    document.querySelector('.cat-bar').addEventListener('click', e => {
        const tab = e.target.closest('.cat-btn');
        if (!tab) return;
        showFriends = false; showFavs = false;
        renderMovies(); paint();
    }, true);
    const baseReset = window.resetAll;
    window.resetAll = () => { showFriends = false; showFavs = false; baseReset(); };
    $('modal-fav').onclick = () => { if (!user) closeModal(); toggle(modalMovie); };

    function showView(favs) {
        if (favs && !user) { mode(false); return dialog.showModal(); }
        showFavs = favs; showFriends = false;
        dialog.close();
        renderMovies();
        paint();
        window.scrollTo({ top: 0 });
    }
    $('fav-toggle').onclick = $('see-favs').onclick = () => showView(true);
    $('nav-browse').onclick = () => showView(false);
    $('account-open').onclick = () => { if (!user) mode(false); dialog.showModal(); };
    $('account-close').onclick = () => dialog.close();
    $('auth-switch').onclick = () => mode(!signup);

    form.onsubmit = async e => {
        e.preventDefault();
        if (!db) return;
        const f = form.elements, msg = $('auth-msg');
        msg.textContent = 'One moment...';
        const login = { email: f.email.value.trim(), password: f.password.value };
        if (signup) {
            const { data: taken } = await db.rpc('username_taken', { name: f.username.value });
            if (taken) return msg.textContent = 'That username is taken.';
        }
        const { error } = signup
            ? await db.auth.signUp({ ...login, options: { data: { first_name: f.first.value.trim(), username: f.username.value, email_opt_in: f.optin.checked } } })
            : await db.auth.signInWithPassword(login);
        if (error) return msg.textContent = error.message;
        form.reset(); msg.textContent = ''; dialog.close();
    };
    $('optin').onchange = e => db.auth.updateUser({ data: { email_opt_in: e.target.checked } });
    $('sign-out').onclick = async () => { await db.auth.signOut(); dialog.close(); };
    $('delete-me').onclick = async e => {
        if (e.target.dataset.sure !== 'yes') { e.target.dataset.sure = 'yes'; return e.target.textContent = 'Tap again to delete for good'; }
        const { error } = await db.rpc('delete_me');
        if (error) return e.target.textContent = 'Could not delete. Try later.';
        await db.auth.signOut({ scope: 'local' });
        e.target.dataset.sure = ''; e.target.textContent = 'Delete my account'; dialog.close();
    };

    $('google').onclick = async () => {
        if (!db) return;
        const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
        if (error) $('auth-msg').textContent = error.message;
    };

    mode(false);
    db?.auth.onAuthStateChange((_event, session) => setTimeout(() => { setUser(session?.user || null);
        loadFavorites();
        if (new URLSearchParams(location.search).has('requests')) sessionStorage.setItem('requests', '1');
        if (sessionStorage.getItem('requests')) {
            if (!user) { mode(false); if (!dialog.open) dialog.showModal(); return; }
            sessionStorage.removeItem('requests');
            history.replaceState(null, '', location.pathname);
            openFriends();
        }
    }));
})();
