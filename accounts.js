// Accounts and favorites (Supabase). Paste your two PUBLIC values below.
const SUPABASE_URL = 'https://adqmbqdbfghcpnbnyhve.supabase.co';
const SUPABASE_KEY = 'sb_publishable_hzSeQ6uK4DfE_9UF9FIc4A_UpOMSk0q'; // never paste the secret key here

(() => {
    const ready = window.supabase && SUPABASE_URL.startsWith('https://') && !SUPABASE_KEY.startsWith('PASTE');
    const db = ready ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
    let user = null, favorites = new Map(), showFavs = false, signup = false;
    const $ = id => document.getElementById(id);
    const keyOf = m => `${m.title.toLowerCase()}|${m.year}`;

    document.head.insertAdjacentHTML('beforeend', `<style>
        #account-bar { display:flex; gap:8px; justify-content:flex-end; max-width:80rem; margin:0 auto; padding:8px 16px 0; }
        #account-bar button, #account button { min-height:44px; padding:0 14px; border-radius:12px; background:#1e293b; color:#fff; font-weight:600; font-size:14px; }
        #account-bar button[aria-pressed=true], #account button[type=submit] { background:#4f46e5; }
        #account { width:min(92vw,380px); padding:20px; border-radius:16px; border:1px solid #334155; background:#0f172a; color:#f1f5f9; }
        #account::backdrop { background:rgba(0,0,0,.7); }
        #account form, #signed-in { display:grid; gap:10px; }
        #account input:not([type=checkbox]) { font-size:16px; padding:12px; border-radius:10px; background:#020617; border:1px solid #334155; color:#fff; width:100%; }
        .movie-card { position:relative; }
        .fav { position:absolute; top:8px; right:8px; z-index:5; width:44px; height:44px; border-radius:50%; background:rgba(2,6,23,.8); color:#fff; font-size:22px; }
        .fav[aria-pressed=true] { color:#f43f5e; }
    </style>`);
    document.querySelector('header').insertAdjacentHTML('afterend',
        `<div id="account-bar"><button id="fav-toggle" aria-pressed="false">♥ Favorites</button><button id="account-open">Sign in</button></div>`);
    document.body.insertAdjacentHTML('beforeend', `<dialog id="account">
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
            <strong id="hello"></strong>
            <label><input id="optin" type="checkbox"> Email me updates</label>
            <button type="button" id="sign-out">Sign out</button>
            <button type="button" id="delete-me">Delete my account</button>
        </div>
        <button type="button" id="account-close" style="width:100%;margin-top:10px">Close</button>
    </dialog>`);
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
        $('account-open').textContent = user ? first || 'Account' : 'Sign in';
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
    }

    async function toggle(movie) {
        if (!user) { mode(false); return dialog.showModal(); }
        const key = keyOf(movie), had = favorites.has(key);
        const { error } = had
            ? await db.from('favorites').delete().match({ user_id: user.id, movie_key: key })
            : await db.from('favorites').insert({ user_id: user.id, movie_key: key, movie });
        if (error) return showStatus('Could not save that favorite. Try again.', 'error');
        had ? favorites.delete(key) : favorites.set(key, movie);
        renderMovies();
    }

    const baseVisible = window.visibleMovies, baseRender = window.renderMovies;
    window.visibleMovies = () => {
        if (!showFavs) return baseVisible();
        const current = new Map(mergeMovies(Object.values(movieDatabase).flat()).map(m => [keyOf(m), m]));
        const q = $('search').value.trim().toLowerCase();
        return [...favorites].map(([key, saved]) => current.get(key) || saved).filter(m =>
            m.title.toLowerCase().includes(q) && (!$('kids').checked || ['G', 'PG'].includes(m.rating)) &&
            (currentServiceFilter === 'All' || m.sources.some(s => s.service === currentServiceFilter)));
    };
    window.renderMovies = () => {
        baseRender();
        const list = window.visibleMovies();
        document.querySelectorAll('.movie-card').forEach((card, i) => {
            const movie = list[i];
            if (!movie) return;
            card.querySelector('.fav')?.remove();
            const b = document.createElement('button');
            const on = favorites.has(keyOf(movie));
            b.type = 'button'; b.className = 'fav'; b.textContent = on ? '♥' : '♡';
            b.setAttribute('aria-pressed', on);
            b.setAttribute('aria-label', `Favorite ${movie.title}`);
            b.onclick = e => { e.stopPropagation(); toggle(movie); };
            b.onkeydown = e => e.stopPropagation();
            card.append(b);
        });
        $('fav-toggle').setAttribute('aria-pressed', showFavs);
        if (showFavs) $('section-title').textContent = 'My Favorites';
    };
    const baseSwitch = window.switchCategory;
    window.switchCategory = cat => { showFavs = false; baseSwitch(cat); };

    $('fav-toggle').onclick = () => {
        if (!user) { mode(false); return dialog.showModal(); }
        showFavs = !showFavs;
        renderMovies();
    };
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
          $('google').onclick = async () => {
    if (!db) return;
    const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
    if (error) $('auth-msg').textContent = error.message;
  };

    };

    mode(false);
    db?.auth.onAuthStateChange((_event, session) => setTimeout(() => { setUser(session?.user || null); loadFavorites(); }));
})();
