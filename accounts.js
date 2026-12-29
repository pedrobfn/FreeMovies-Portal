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
        if (!user) { favorites = new Map(); showFavs = false; }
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
        if (showFavs) renderMovies();
        paint();
    }

    let modalMovie = null;
    function paint() {
        const list = window.visibleMovies();
        document.querySelectorAll('.fav').forEach(b => {
            const m = list[b.dataset.i];
            const on = !!m && favorites.has(keyOf(m));
            b.textContent = on ? '♥' : '♡';
            b.setAttribute('aria-pressed', on);
        });
        $('fav-count').textContent = favorites.size || '';
        $('see-favs').textContent = `♥ My favorites (${favorites.size})`;
        $('nav-browse').toggleAttribute('aria-current', !showFavs);
        $('fav-toggle').toggleAttribute('aria-current', showFavs);
        for (const id of ['nav-browse', 'fav-toggle']) if ($(id).hasAttribute('aria-current')) $(id).setAttribute('aria-current', 'page');
        if (showFavs) {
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

    const baseVisible = window.visibleMovies, baseSwitch = window.switchCategory, baseOpen = window.openModal;
    window.visibleMovies = () => {
        if (!showFavs) return baseVisible();
        const current = new Map(mergeMovies(Object.values(movieDatabase).flat()).map(m => [keyOf(m), m]));
        const q = $('search').value.trim().toLowerCase();
        return [...favorites].map(([key, saved]) => current.get(key) || saved).filter(m =>
            m.title.toLowerCase().includes(q) && (!$('kids').checked || ['G', 'PG'].includes(m.rating)) &&
            (currentServiceFilter === 'All' || m.sources.some(s => s.service === currentServiceFilter)));
    };
    window.switchCategory = cat => { showFavs = false; baseSwitch(cat); paint(); };
    window.openModal = i => { modalMovie = window.visibleMovies()[i]; baseOpen(i); paint(); };
    // Redraw hearts whenever the grid is rebuilt
    new MutationObserver(paint).observe($('movies-grid'), { childList: true });
    document.addEventListener('click', e => {
        const heart = e.target.closest('.fav');
        if (!heart) return;
        e.stopPropagation(); e.preventDefault();
        toggle(window.visibleMovies()[heart.dataset.i]);
    }, true);
    $('modal-fav').onclick = () => { if (!user) closeModal(); toggle(modalMovie); };

    function showView(favs) {
        if (favs && !user) { mode(false); return dialog.showModal(); }
        showFavs = favs;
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
    db?.auth.onAuthStateChange((_event, session) => setTimeout(() => { setUser(session?.user || null); loadFavorites(); }));
})();
