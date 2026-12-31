/* Counters Soccer: saved progress for players who sign in with Google. One small object per player.
   Google's token is checked once, at sign-in. After that the browser holds a key of our own.
   Kept: a one-way code made from the Google account's id, the team, the corks won, the last choices, the match record
   and a nickname if the player typed one. No Google name, email or photo.

   POST   /me/in   { credential }   signs in, answers { key, save, rev }
   GET    /me                       { save, rev }
   PUT    /me      { save }         keeps it, answers { rev, rec }: the record joined with what other phones sent
   POST   /me/out                   signs this browser out
   DELETE /me                       forgets the player
   All but the first need the header  authorization: Bearer KEY */
import { DurableObject } from 'cloudflare:workers';
import '../record.js';

const Rec = globalThis.Rec;

const KEEP = 180 * 24 * 3600e3, DAY = 24 * 3600e3, GOOGLE = 'https://www.googleapis.com/oauth2/v3/certs';
export const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
export const hash = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const bytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const read = t => JSON.parse(new TextDecoder().decode(bytes(t)));

let certs = { at: 0, until: 0, keys: [] };
async function certFor(kid, url) {
  const now = Date.now(), have = () => certs.keys.find(k => k.kid === kid);
  // Google changes its keys now and then: ask again when they are old, or when one is unknown (at most once a minute)
  if (now > certs.until || !have() && now > certs.at + 60e3) {
    const r = await fetch(url); if (!r.ok) throw new Error('certs');
    const age = +(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [0, 3600])[1];
    certs = { at: now, until: now + age * 1000, keys: (await r.json()).keys };
  }
  return have();
}
/* The account's own id if the token is really from Google, for this game, and still fresh. Otherwise null. */
export async function whoIs(token, env) {
  try {
    if (!env.GOOGLE_ID || typeof token !== 'string' || token.length > 4000) return null;
    const [h, p, s, more] = token.split('.'); if (!s || more !== undefined) return null;
    const head = read(h), v = read(p), now = Date.now() / 1000;
    if (head.alg !== 'RS256' || v.aud !== env.GOOGLE_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(v.iss)) return null;
    if (!(v.exp > now) || !(v.iat < now + 300) || typeof v.sub !== 'string' || !v.sub) return null;
    const jwk = await certFor(head.kid, env.CERTS_URL || GOOGLE); if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(s), new TextEncoder().encode(`${h}.${p}`)) ? v.sub : null;
  } catch (e) { if (e.message === 'certs') throw e; return null; }
}

const CLUB = ['name', 'short', 'c1', 'c2', 'shape', 'sign', 'cap', 'brand'], WORDS = ['level', 'pitch', 'f8', 'f11', 'g8', 'g11'];
export function tidySave(s) {
  if (!s || typeof s !== 'object' || !s.club || typeof s.club !== 'object') return null; const o = { club: {}, champ: s.champ === true, won: '', rival: 0 };
  for (const k of CLUB) if (typeof s.club[k] === 'string') o.club[k] = s.club[k].slice(0, 24);
  for (const k of WORDS) if (typeof s[k] === 'string') o[k] = s[k].slice(0, 16);
  if (typeof s.won === 'string' && /^[a-z0-9,-]{0,200}$/.test(s.won)) o.won = s.won;
  if (typeof s.nick === 'string') o.nick = s.nick.replace(/\s+/g, ' ').trim().slice(0, 18);
  if (typeof s.rec === 'string') o.rec = Rec.clean(s.rec);
  if (Number.isInteger(s.rival) && s.rival >= 0 && s.rival < 500) o.rival = s.rival;
  return o;
}

export async function me(req, env, path, json, no) {
  const at = uid => env.PLAYERS.get(env.PLAYERS.idFromName(uid));
  const body = async () => { const t = await req.text(); if (t.length > 8000) return null; try { return JSON.parse(t); } catch (e) { return null; } };
  if (path === '/me/in' && req.method === 'POST') {
    const b = await body(); let sub; try { sub = await whoIs(b && b.credential, env); } catch (e) { return no(503); }
    if (!sub) return no(401); const uid = await hash('google:' + sub), secret = hex(crypto.getRandomValues(new Uint8Array(24)));
    const { first, ...r } = await at(uid).enter(await hash(secret)); if (first && env.DESK) await env.DESK.get(env.DESK.idFromName('main')).account().catch(() => { });
    return json({ key: `${uid}.${secret}`, ...r });
  }
  const [, uid, secret] = /^Bearer ([0-9a-f]{64})\.([0-9a-f]{48})$/.exec(req.headers.get('authorization') || '') || []; if (!uid) return no(401);
  const it = at(uid), k = await hash(secret); let r = null;
  if (path === '/me' && req.method === 'GET') r = await it.load(k);
  else if (path === '/me' && req.method === 'PUT') { const b = await body(), s = tidySave(b && b.save); if (!s) return no(400); r = await it.keep(k, s); }
  else if (path === '/me' && req.method === 'DELETE') r = await it.forget(k);
  else if (path === '/me/out' && req.method === 'POST') r = await it.leave(k);
  else return no(404);
  return r ? json(r) : no(401);
}

export class Player extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.blockConcurrencyWhile(async () => { this.p = await ctx.storage.get('player') || null; }); }
  write() { return this.ctx.storage.put('player', this.p); }
  async enter(k) {
    const now = Date.now(), first = !this.p; this.p ||= { save: null, rev: 0, keys: [] };
    this.p.keys = [{ k, at: now }, ...this.p.keys.filter(x => now - x.at < KEEP)].slice(0, 10); await this.write(); return { first, save: this.p.save, rev: this.p.rev };
  }
  async known(k) { const x = this.p && this.p.keys.find(x => x.k === k), now = Date.now(); if (!x || now - x.at > KEEP) return false; if (now - x.at > DAY) { x.at = now; await this.write(); } return true; }
  async load(k) { return await this.known(k) && { save: this.p.save, rev: this.p.rev }; }
  async keep(k, save) { if (!await this.known(k)) return false; const was = this.p.save || {};
    // a page opened before records existed sends none: keep the one we have
    save.rec = Rec.join(was.rec, save.rec); if (save.nick === undefined && was.nick) save.nick = was.nick;
    this.p.save = save; this.p.rev++; await this.write(); return { rev: this.p.rev, rec: save.rec }; }
  async leave(k) { if (!await this.known(k)) return false; this.p.keys = this.p.keys.filter(x => x.k !== k); await this.write(); return { ok: true }; }
  async forget(k) { if (!await this.known(k)) return false; this.p = null; await this.ctx.storage.deleteAll(); return { ok: true }; }
}
