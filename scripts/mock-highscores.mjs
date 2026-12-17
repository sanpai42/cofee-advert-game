// A local stand-in for the global high-score API, in memory, for testing
// the game before the real backend is up. It follows the API's contract,
// including its validation rules.
//
//   npm run mock:hs                        listens on :8787, seeded with 23 players
//   PORT=9000 SEED=0 npm run mock:hs       another port, empty board
//
// Then open the game with the board pointed at it:
//   http://localhost:5173/?hs=http://localhost:8787/v1/game-highscore
// (on a phone, use the LAN address the dev server prints, for both).
// Stop the mock to watch the game fall back to its normal, offline self.

import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const PREFIX = '/v1/game-highscore';

// The game's scoring rules (src/js/config.js: CONFIG.score, studentCount).
// The server uses them only to reject impossible runs.
export const RULES = {
  students: 10,
  bonk: 100,
  comboStep: 60,
  comboCap: 4,
  assistFirst: 180,
  assistRepeat: 80,
  tools: 4, // hoop, slide, see-saw, swing
  par: 90,
  perSecond: 20,
  minMs: 5000,
  maxMs: 3600000
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isInt = (n) => Number.isInteger(n);

export function cleanName(s) {
  return String(s ?? '')
    .replace(/[^\p{L}\p{N} ._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
    .trim();
}

// Returns { field, message } for a bad run, or null.
export function validate(b, R = RULES) {
  const bad = (field, message) => ({ field, message });
  if (!b || typeof b !== 'object') return bad('body', 'Expected a JSON object.');
  if (!UUID.test(b.run_id ?? '')) return bad('run_id', 'run_id must be a UUID.');
  if (!UUID.test(b.player_id ?? '')) return bad('player_id', 'player_id must be a UUID.');
  if (!cleanName(b.name)) return bad('name', 'Pick a name with letters or numbers.');
  if (b.device !== 'touch' && b.device !== 'keyboard') return bad('device', "device must be 'touch' or 'keyboard'.");
  if (typeof b.won !== 'boolean') return bad('won', 'won must be true or false.');
  if (!isInt(b.bonked) || b.bonked < 0 || b.bonked > R.students) return bad('bonked', `bonked must be 0-${R.students}.`);
  if (b.won && b.bonked !== R.students) return bad('bonked', 'A win bonks every student.');
  if (!isInt(b.score) || b.score < 1) return bad('score', 'score must be a positive integer.');
  if (b.won) {
    if (!isInt(b.ms) || b.ms < R.minMs || b.ms > R.maxMs) return bad('ms', `A win needs ms between ${R.minMs} and ${R.maxMs}.`);
  } else if (b.ms !== null) return bad('ms', 'Only a win has a finish time; send null.');
  const p = b.parts;
  if (!p || typeof p !== 'object') return bad('parts', 'parts is required.');
  for (const k of ['bonks', 'combos', 'assists', 'speed']) {
    if (!isInt(p[k]) || p[k] < 0) return bad('parts', `parts.${k} must be a non-negative integer.`);
  }
  if (p.bonks + p.combos + p.assists + p.speed !== b.score) return bad('score', 'score must equal the sum of parts.');
  if (p.bonks !== b.bonked * R.bonk) return bad('parts', 'parts.bonks does not match bonked.');
  const maxCombos = Math.max(0, b.bonked - 1) * (R.comboCap - 1) * R.comboStep;
  if (p.combos % R.comboStep || p.combos > maxCombos) return bad('parts', 'parts.combos is out of range.');
  const firsts = Math.min(b.bonked, R.tools);
  const maxAssists = firsts * R.assistFirst + (b.bonked - firsts) * R.assistRepeat;
  if (p.assists > maxAssists) return bad('parts', 'parts.assists is out of range.');
  const speed = b.won ? Math.max(0, Math.round((R.par - b.ms / 1000) * R.perSecond)) : 0;
  if (Math.abs(p.speed - speed) > 1) return bad('parts', 'parts.speed does not match ms.');
  return null;
}

// The most one run can score: every student, the longest combo, every
// assist, and the fastest win.
export function maxScore(R = RULES) {
  const firsts = Math.min(R.students, R.tools);
  return R.students * R.bonk
    + (R.students - 1) * (R.comboCap - 1) * R.comboStep
    + firsts * R.assistFirst + (R.students - firsts) * R.assistRepeat
    + Math.round((R.par - R.minMs / 1000) * R.perSecond);
}

// A carry-over: a personal best saved by a version of the game from before
// the board. It has no breakdown, so only its range can be checked.
export function validateCarry(b, R = RULES) {
  const bad = (field, message) => ({ field, message });
  if (!b || typeof b !== 'object') return bad('body', 'Expected a JSON object.');
  if (!UUID.test(b.run_id ?? '')) return bad('run_id', 'run_id must be a UUID.');
  if (!UUID.test(b.player_id ?? '')) return bad('player_id', 'player_id must be a UUID.');
  if (!cleanName(b.name)) return bad('name', 'Pick a name with letters or numbers.');
  if (b.device !== 'touch' && b.device !== 'keyboard') return bad('device', "device must be 'touch' or 'keyboard'.");
  const max = maxScore(R);
  if (!isInt(b.score) || b.score < 1 || b.score > max) return bad('score', `score must be 1-${max}.`);
  if (b.ms !== null && (!isInt(b.ms) || b.ms < R.minMs || b.ms > R.maxMs)) return bad('ms', `ms must be null or ${R.minMs}-${R.maxMs}.`);
  return null;
}

// Best first: higher score, then faster finish (no time sorts last), then
// whoever got there first.
export function better(a, b) {
  if (a.score !== b.score) return b.score - a.score;
  if (a.ms !== b.ms) return a.ms == null ? 1 : b.ms == null ? -1 : a.ms - b.ms;
  return a.created_at - b.created_at;
}

export function createStore() {
  const players = new Map(); // player_id -> { name, updated_at }
  const runs = new Map(); // run_id -> run

  function board() {
    const best = new Map();
    for (const r of runs.values()) {
      const cur = best.get(r.player_id);
      if (!cur || better(r, cur) < 0) best.set(r.player_id, r);
    }
    return [...best.values()].sort(better).map((r, i) => ({ ...r, rank: i + 1, name: players.get(r.player_id).name }));
  }

  return {
    runs,
    // One carry-over per player. The same run_id again only renames.
    carry(b, ip) {
      const had = [...runs.values()].find((r) => r.player_id === b.player_id && r.carried);
      if (had && had.run_id !== b.run_id) return null;
      return this.submit({ ...b, won: b.ms !== null, bonked: null, parts: null }, ip, true);
    },
    submit(b, ip, carried = false) {
      const name = cleanName(b.name);
      players.set(b.player_id, { name, updated_at: Date.now() });
      if (!runs.has(b.run_id)) {
        runs.set(b.run_id, {
          run_id: b.run_id, player_id: b.player_id, name, score: b.score, ms: b.ms, won: b.won,
          bonked: b.bonked, parts: b.parts, device: b.device, ip, carried, created_at: Date.now()
        });
      }
      const rows = board();
      const mine = rows.find((r) => r.player_id === b.player_id);
      return {
        id: b.run_id,
        rank: mine.rank,
        total: rows.length,
        best: { score: mine.score, ms: mine.ms },
        is_best: mine.run_id === b.run_id
      };
    },
    list({ page, limit, player }) {
      const rows = board();
      const pages = Math.max(1, Math.ceil(rows.length / limit));
      page = Math.min(Math.max(1, page), pages);
      const items = rows.slice((page - 1) * limit, page * limit).map((r) => ({
        rank: r.rank,
        name: r.name,
        score: r.score,
        ms: r.ms,
        device: r.device,
        carried: r.carried,
        at: new Date(r.created_at).toISOString(),
        you: !!player && r.player_id === player
      }));
      const me = player && rows.find((r) => r.player_id === player);
      return {
        page, limit, total: rows.length, pages, items,
        you: me ? { rank: me.rank, page: Math.ceil(me.rank / limit), score: me.score, ms: me.ms } : null
      };
    }
  };
}

const NAMES = ['Arjun', 'Anjali', 'Vishnu', 'Lakshmi', 'Akhil', 'Aswathy', 'Nikhil', 'Gopika', 'Rahul', 'Athira', 'Sreejith', 'Meenakshi', 'Anoop', 'Parvathy', 'Vineeth', 'Keerthana', 'Abhijith', 'Devika', 'Jithin', 'Haritha', 'Aravind', 'Neethu', 'Midhun', 'Revathy', 'Sajan'];

function seed(store, n) {
  for (let i = 0; i < n; i++) {
    const won = i % 4 !== 3;
    const bonked = won ? RULES.students : 3 + (i % 7);
    const ms = won ? 34000 + ((i * 7919) % 40000) : null;
    const combos = Math.min(bonked - 1, i % 6) * RULES.comboStep;
    const assists = (i % 3) * RULES.assistFirst;
    const speed = won ? Math.max(0, Math.round((RULES.par - ms / 1000) * RULES.perSecond)) : 0;
    const parts = { bonks: bonked * RULES.bonk, combos, assists, speed };
    store.submit({
      run_id: randomUUID(), player_id: randomUUID(), name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${i}` : ''),
      score: parts.bonks + combos + assists + speed, ms, won, bonked, parts, device: i % 2 ? 'touch' : 'keyboard'
    }, '127.0.0.1');
  }
}

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

export function startMockHighscores({ port = 8787, host = '0.0.0.0', seedCount = 23, quiet = false } = {}) {
  const store = createStore();
  seed(store, seedCount);
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const log = (status) => { if (!quiet) console.log(`${req.method} ${url.pathname}${url.search} -> ${status}`); };
    if (req.method === 'OPTIONS') { send(res, 204); return; }
    if (req.method === 'GET' && url.pathname === `${PREFIX}/health`) { log(200); send(res, 200, { ok: true }); return; }
    if (req.method === 'GET' && url.pathname === `${PREFIX}/scores`) {
      const page = parseInt(url.searchParams.get('page'), 10) || 1;
      const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 10));
      const player = url.searchParams.get('player');
      log(200);
      send(res, 200, store.list({ page, limit, player: UUID.test(player ?? '') ? player : null }));
      return;
    }
    const carryover = url.pathname === `${PREFIX}/scores/carryover`;
    if (req.method === 'POST' && (carryover || url.pathname === `${PREFIX}/scores`)) {
      let raw = '';
      req.on('data', (c) => { raw += c; if (raw.length > 4096) req.destroy(); });
      req.on('end', () => {
        let body;
        try { body = JSON.parse(raw); } catch { log(400); send(res, 400, { error: 'bad_json', field: 'body', message: 'Expected JSON.' }); return; }
        const problem = carryover ? validateCarry(body) : validate(body);
        if (problem) { log(422); send(res, 422, { error: 'invalid', ...problem }); return; }
        const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
        const out = carryover ? store.carry(body, ip) : store.submit(body, ip);
        if (!out) { log(409); send(res, 409, { error: 'already_carried', message: 'This player already carried a best over.' }); return; }
        log(200);
        send(res, 200, out);
      });
      return;
    }
    log(404);
    send(res, 404, { error: 'not_found' });
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const { port: p } = server.address();
      resolve({ server, store, url: `http://127.0.0.1:${p}${PREFIX}`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8787;
  const seedCount = process.env.SEED == null ? 23 : Number(process.env.SEED);
  const { url } = await startMockHighscores({ port, seedCount });
  console.log(`Mock high-score API: ${url}  (${seedCount} seeded players)`);
  console.log(`Open the game with:  ?hs=${url.replace('127.0.0.1', 'localhost')}`);
}
