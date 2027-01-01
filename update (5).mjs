// Builds movies.json from TMDB (availability by JustWatch). Run by GitHub Actions.
import { readFileSync, writeFileSync } from 'node:fs';

// Reuse scores already found, so the free OMDb daily limit is not used up
const scores = new Map();
try {
  for (const m of Object.values(JSON.parse(readFileSync('movies.json', 'utf8')).db).flat()) {
    if (typeof m.tomatometer === 'number') scores.set(`${m.title}|${m.year}`, m.tomatometer);
  }
} catch {}
const { TMDB_KEY, OMDB_KEY } = process.env;
if (!TMDB_KEY) throw new Error('Missing TMDB_KEY secret');
const APPS = { 'Pluto TV': /^pluto tv$/i, Tubi: /^tubi( tv)?$/i, Roku: /^(the )?roku channel$/i, Fandango: /fandango.*free/i, YouTube: /^youtube free$/i };
const clean = t => String(t || '').replace(/[<>]/g, '').replace(/"/g, '”');
const tmdb = async (path, params = {}) => {
  const res = await fetch(`https://api.themoviedb.org/3${path}?${new URLSearchParams({ ...params, api_key: TMDB_KEY })}`);
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json();
};

async function details(id, service) {
  const d = await tmdb(`/movie/${id}`, { append_to_response: 'release_dates' });
  const us = d.release_dates?.results.find(r => r.iso_3166_1 === 'US');
  let score = scores.get(`${clean(d.title)}|${Number((d.release_date || '').slice(0, 4))}`) ?? '—';
  if (score === '—' && OMDB_KEY && d.imdb_id) {
    try {
      const o = await (await fetch(`https://www.omdbapi.com/?i=${d.imdb_id}&apikey=${OMDB_KEY}`)).json();
      if (o.Error) console.warn(`OMDb: ${o.Error}`);
      const rt = o.Ratings?.find(r => r.Source === 'Rotten Tomatoes');
      if (rt) score = parseInt(rt.Value, 10);
    } catch {}
  }
  return {
    title: clean(d.title), year: Number((d.release_date || '').slice(0, 4)),
    rating: clean(us?.release_dates.find(x => x.certification)?.certification || 'NR'),
    runtime: d.runtime ? `${Math.floor(d.runtime / 60)}h ${String(d.runtime % 60).padStart(2, '0')}m` : 'N/A',
    tomatometer: score, service, synopsis: clean(d.overview), emoji: '🎬',
    poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : '',
    watchUrl: `https://www.themoviedb.org/movie/${id}/watch?locale=US`, colors: ['#1d4ed8', '#7c3aed']
  };
}

const providers = (await tmdb('/watch/providers/movie', { watch_region: 'US' })).results;
const family = { certification_country: 'US', 'certification.lte': 'PG' };
const categories = {
  family: [{ ...family, with_genres: '16,10751' }, { ...family, with_genres: '10751' }],
  comedy: [{ with_genres: '35' }],
  drama: [{ with_genres: '18' }]
};
// Titles to drop on an app where the listing is wrong: [title, app]
const BLOCKED = [['The Goonies', 'Pluto TV']];
const TARGET = 75;
const cache = new Map();
const db = {};

for (const [category, queries] of Object.entries(categories)) {
  const lists = {};
  for (const [app, pattern] of Object.entries(APPS)) {
    const provider = providers.find(p => pattern.test(p.provider_name));
    if (!provider) { console.warn(`No provider match for ${app}`); continue; }
    const ids = new Set();
    for (const q of queries) {
      for (let page = 1; page <= 5; page++) {
        const res = await tmdb('/discover/movie', { watch_region: 'US', with_watch_providers: provider.provider_id, with_watch_monetization_types: 'free|ads', sort_by: 'popularity.desc', include_adult: false, 'vote_count.gte': 20, page, ...q });
        for (const m of res.results) {
          if (!BLOCKED.some(([t, a]) => t === m.title && a === app)) ids.add(m.id);
        }
        if (page >= res.total_pages) break;
      }
    }
    lists[app] = [...ids];
    console.log(category, app, 'available:', ids.size);
  }
  // Take turns between apps until there are TARGET different movies
  const picked = new Set();
  const longest = Math.max(0, ...Object.values(lists).map(l => l.length));
  for (let i = 0; i < longest && picked.size < TARGET; i++) {
    for (const list of Object.values(lists)) if (list[i] && picked.size < TARGET) picked.add(list[i]);
  }
  db[category] = [];
  for (const id of picked) {
    const apps = Object.keys(lists).filter(app => lists[app].includes(id));
    if (!cache.has(id)) cache.set(id, await details(id, apps[0]));
    const movie = cache.get(id);
    db[category].push({ ...movie, service: apps[0], sources: apps.map(service => ({ service, url: movie.watchUrl })) });
  }
  console.log(category, 'movies:', db[category].length);
}
if (!Object.values(db).some(list => list.length)) throw new Error('No movies found; keeping the previous site');
const date = new Date().toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'America/Los_Angeles' });
// firstSeen keeps each movie's first date, so one that drops off and returns is not "new" again
let previous = {};
try { previous = JSON.parse(readFileSync('movies.json', 'utf8')); } catch {}
const keyOf = m => `${m.title.toLowerCase()}|${m.year}`;
const firstSeen = previous.firstSeen || Object.fromEntries(Object.values(previous.db || {}).flat().map(m => [keyOf(m), '']));
const today = new Date().toISOString().slice(0, 10);
for (const m of Object.values(db).flat()) {
  firstSeen[keyOf(m)] ??= today;
  m.addedAt = firstSeen[keyOf(m)];
}
writeFileSync('movies.json', JSON.stringify({ date, db, firstSeen }));
