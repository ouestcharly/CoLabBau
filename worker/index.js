// CoLabBau : serveur de partage des projets.
// - Les fichiers du site (index.html, lib/) sont servis tels quels (assets).
// - /api/... : un projet = un Durable Object (base SQLite interne) qui garde
//   participants, annotations, réponses, tchat et points de vue, et diffuse
//   les changements en temps réel par WebSocket.
// - Les maquettes (IFC, GLB) sont rangées dans R2 sous p/<projet>/<fichier>.

const JSONH = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: JSONH });
const err = (m, s = 400) => json({ erreur: m }, s);
const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const clip = (s, n) => String(s ?? '').slice(0, n);
const MAX_FICHIER = 95 * 1024 * 1024;

// Le site peut aussi être servi ailleurs (GitHub Pages) : l'API accepte les appels d'autres origines.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,x-cle,x-jeton', 'access-control-max-age': '86400' };
function avecCors(r) { if (r.status === 101) return r; const h = new Headers(r.headers); for (const k in CORS) h.set(k, CORS[k]); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); }

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(req) : new Response('CoLabBau API', { status: 404 });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    return avecCors(await api(req, env, url));
  }
};

async function api(req, env, url) {
  {
    const p = url.pathname.split('/').filter(Boolean); // ['api', ...]
    if (p[1] === 'ping') return json({ ok: true, fichiers: !!env.FICHIERS });
    if (p[1] === 'projets' && req.method === 'POST') {
      const id = rnd(8);
      const stub = env.PROJET.get(env.PROJET.idFromName(id));
      return stub.fetch(new Request(`https://do/${id}/creer`, { method: 'POST', body: await req.text(), headers: { 'content-type': 'application/json' } }));
    }
    if (p[1] === 'p' && /^[a-z0-9]{6,16}$/.test(p[2] || '')) {
      const id = p[2], rest = p.slice(3);
      // fichiers : lecture directe dans R2, écriture après contrôle de la clé par le projet
      if (rest[0] === 'fichiers' && rest[1]) {
        const nom = decodeURIComponent(rest.slice(1).join('/'));
        if (!/^[\w .()+-]{1,120}\.(ifc|glb|gltf)$/i.test(nom)) return err('Nom de fichier refusé');
        const cle = `p/${id}/${nom}`;
        if (!env.FICHIERS) return err('Stockage des fichiers non configuré (R2)', 501);
        if (req.method === 'GET') {
          const o = await env.FICHIERS.get(cle);
          if (!o) return err('Fichier introuvable', 404);
          return new Response(o.body, { headers: { 'content-type': 'application/octet-stream', 'content-length': o.size, 'cache-control': 'public, max-age=300', etag: o.httpEtag } });
        }
        const stub = env.PROJET.get(env.PROJET.idFromName(id));
        const ok = await stub.fetch(new Request(`https://do/${id}/autoriser`, { method: 'POST', headers: { 'x-cle': req.headers.get('x-cle') || '' } }));
        if (!ok.ok) return ok;
        if (req.method === 'PUT') {
          const taille = +(req.headers.get('content-length') || 0);
          if (taille > MAX_FICHIER) return err('Fichier trop lourd (95 Mo au plus)', 413);
          const o = await env.FICHIERS.put(cle, req.body);
          return stub.fetch(new Request(`https://do/${id}/fichier`, { method: 'POST', body: JSON.stringify({ nom, taille: o.size }), headers: { 'x-cle': req.headers.get('x-cle') || '' } }));
        }
        if (req.method === 'DELETE') {
          await env.FICHIERS.delete(cle);
          return stub.fetch(new Request(`https://do/${id}/fichier`, { method: 'DELETE', body: JSON.stringify({ nom }), headers: { 'x-cle': req.headers.get('x-cle') || '' } }));
        }
        return err('Méthode non prise en charge', 405);
      }
      const stub = env.PROJET.get(env.PROJET.idFromName(id));
      const u = new URL(req.url); u.pathname = `/${id}/${rest.join('/')}`;
      return stub.fetch(new Request(u.toString().replace(u.origin, 'https://do'), req));
    }
    return err('Adresse inconnue', 404);
  }
}

export class Projet {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS membres(jeton TEXT PRIMARY KEY, uid TEXT, nom TEXT, info TEXT, role TEXT, ts INTEGER);
      CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, sorte TEXT, data TEXT, ts INTEGER);`);
  }
  get(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k=?', k).toArray(); return r.length ? JSON.parse(r[0].v) : null; }
  set(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta(k,v) VALUES(?,?)', k, JSON.stringify(v)); }
  membre(jeton) { if (!jeton) return null; const r = this.sql.exec('SELECT uid,nom,info,role FROM membres WHERE jeton=?', jeton).toArray(); return r[0] || null; }
  async estAnimateur(cle) { const h = this.get('cleHash'); return !!(cle && h && await sha(cle) === h); }
  items(sorte) { return this.sql.exec('SELECT data FROM items WHERE sorte=? ORDER BY ts', sorte).toArray().map(r => JSON.parse(r.data)); }
  publicMeta() { const m = this.get('meta') || {}; return { ...m, protege: !!this.get('codeHash') }; }
  diffuser(msg, sauf) { const s = JSON.stringify(msg); for (const ws of this.ctx.getWebSockets()) { if (ws === sauf) continue; try { ws.send(s); } catch (e) { } } }
  presence() {
    const vus = new Map();
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a) vus.set(a.uid, { uid: a.uid, nom: a.nom, role: a.role }); }
    return [...vus.values()];
  }

  async fetch(req) {
    const url = new URL(req.url), [, , action = '', sous = ''] = url.pathname.split('/');
    const cle = req.headers.get('x-cle') || '';
    const id = url.pathname.split('/')[1];

    if (action === 'creer') {
      if (this.get('meta')) return err('Projet déjà existant', 409);
      const b = await req.json().catch(() => ({}));
      const cleA = rnd(20);
      this.set('cleHash', await sha(cleA));
      if (b.code) this.set('codeHash', await sha(clip(b.code, 60)));
      const meta = { id, titre: clip(b.titre, 120) || 'Projet sans titre', accueil: clip(b.accueil, 600), demo: !!b.demo, fichiers: [], cree: Date.now(), env: b.env || null };
      this.set('meta', meta);
      return json({ id, cle: cleA, meta });
    }
    const meta = this.get('meta');
    if (!meta) return err('Projet introuvable', 404);

    if (action === 'autoriser') return (await this.estAnimateur(cle)) ? json({ ok: true }) : err('Clé d’animateur requise', 403);
    if (action === 'fichier') {
      if (!(await this.estAnimateur(cle))) return err('Clé d’animateur requise', 403);
      const b = await req.json();
      meta.fichiers = meta.fichiers.filter(f => f.nom !== b.nom);
      if (req.method === 'POST') { meta.fichiers.push({ nom: b.nom, taille: b.taille, ts: Date.now() }); if (meta.demo) meta.demo = false; }
      this.set('meta', meta); this.diffuser({ t: 'meta', meta: this.publicMeta() });
      return json({ ok: true, meta: this.publicMeta() });
    }

    if (action === '' && req.method === 'GET') {
      const anim = await this.estAnimateur(cle);
      return json({ meta: this.publicMeta(), animateur: anim, notes: this.items('note'), chat: this.items('chat'), vues: this.items('vue'), presence: this.presence() });
    }
    if (action === 'meta' && req.method === 'PATCH') {
      if (!(await this.estAnimateur(cle))) return err('Clé d’animateur requise', 403);
      const b = await req.json();
      if (b.titre != null) meta.titre = clip(b.titre, 120) || meta.titre;
      if (b.accueil != null) meta.accueil = clip(b.accueil, 600);
      if (b.env) meta.env = b.env;
      if (b.code !== undefined) { if (b.code) this.set('codeHash', await sha(clip(b.code, 60))); else this.sql.exec("DELETE FROM meta WHERE k='codeHash'"); }
      this.set('meta', meta); this.diffuser({ t: 'meta', meta: this.publicMeta() });
      return json({ meta: this.publicMeta() });
    }
    if (action === 'rejoindre' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const nom = clip(b.nom, 60).trim();
      if (!nom) return err('Indiquez votre nom');
      const anim = await this.estAnimateur(cle);
      const ch = this.get('codeHash');
      if (ch && !anim && await sha(clip(b.code, 60)) !== ch) return err('Code d’accès incorrect', 403);
      const jeton = rnd(24), uid = rnd(10), role = anim ? 'animateur' : 'participant';
      this.sql.exec('INSERT INTO membres(jeton,uid,nom,info,role,ts) VALUES(?,?,?,?,?,?)', jeton, uid, nom, clip(b.info, 80), role, Date.now());
      return json({ jeton, uid, nom, role });
    }
    if (action === 'ws') {
      if (req.headers.get('upgrade') !== 'websocket') return err('WebSocket attendu', 426);
      const m = this.membre(url.searchParams.get('jeton'));
      if (!m) return err('Jeton inconnu : rejoignez d’abord le projet', 403);
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ uid: m.uid, nom: m.nom, role: m.role, jeton: url.searchParams.get('jeton') });
      queueMicrotask(() => this.diffuser({ t: 'presence', presence: this.presence() }));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (action === 'action' && req.method === 'POST') {
      const m = this.membre(req.headers.get('x-jeton'));
      if (!m) return err('Rejoignez d’abord le projet', 403);
      const r = await this.agir(m, await req.json(), await this.estAnimateur(cle));
      return r.erreur ? err(r.erreur, 403) : json(r);
    }
    return err('Action inconnue', 404);
  }

  // Une contribution : l'auteur et l'heure sont fixés ici, jamais par le navigateur.
  async agir(m, a, anim) {
    const now = Date.now(), auteur = { uid: m.uid, who: m.nom, role: m.role };
    const peut = (it) => it && (it.uid === m.uid || m.role === 'animateur' || anim);
    const charger = (id) => { const r = this.sql.exec('SELECT data FROM items WHERE id=?', id).toArray(); return r[0] ? JSON.parse(r[0].data) : null; };
    const ecrire = (it, sorte) => this.sql.exec('INSERT OR REPLACE INTO items(id,sorte,data,ts) VALUES(?,?,?,?)', it.id, sorte, JSON.stringify(it), it.ts);
    let out;
    switch (a.t) {
      case 'note': {
        const p = Array.isArray(a.p) && a.p.length === 3 ? a.p.map(Number) : null; if (!p || !String(a.text || '').trim()) return { erreur: 'Annotation vide' };
        const it = { id: 'n' + rnd(10), p, text: clip(a.text, 2000), statut: 'ouverte', rep: [], ts: now, ...auteur };
        ecrire(it, 'note'); out = { t: 'note', item: it }; break;
      }
      case 'reponse': {
        const it = charger(a.id); if (!it) return { erreur: 'Annotation introuvable' };
        if (!String(a.text || '').trim()) return { erreur: 'Réponse vide' };
        it.rep = it.rep || []; it.rep.push({ id: 'r' + rnd(8), text: clip(a.text, 2000), ts: now, ...auteur });
        ecrire(it, 'note'); out = { t: 'note', item: it }; break;
      }
      case 'statut': {
        const it = charger(a.id); if (!it) return { erreur: 'Annotation introuvable' };
        if (!(m.role === 'animateur' || anim || it.uid === m.uid)) return { erreur: 'Seul l’auteur ou l’animateur peut changer le statut' };
        it.statut = a.statut === 'resolue' ? 'resolue' : 'ouverte'; ecrire(it, 'note'); out = { t: 'note', item: it }; break;
      }
      case 'chat': {
        if (!String(a.text || '').trim()) return { erreur: 'Message vide' };
        const it = { id: 'c' + rnd(10), text: clip(a.text, 2000), view: a.view ? clip(a.view, 40) : null, ts: now, ...auteur };
        ecrire(it, 'chat'); out = { t: 'chat', item: it }; break;
      }
      case 'vue': {
        const v = a.vue || {}; const s = JSON.stringify(v); if (s.length > 1_500_000) return { erreur: 'Point de vue trop lourd' };
        const it = { ...v, id: 'v' + rnd(10), name: clip(v.name, 80) || 'Vue', ts: now, ...auteur };
        ecrire(it, 'vue'); out = { t: 'vue', item: it }; break;
      }
      case 'suppr': {
        const it = charger(a.id); if (!it) return { erreur: 'Élément introuvable' };
        if (!peut(it)) return { erreur: 'Seul l’auteur ou l’animateur peut supprimer' };
        this.sql.exec('DELETE FROM items WHERE id=?', a.id); out = { t: 'suppr', id: a.id }; break;
      }
      default: return { erreur: 'Action inconnue' };
    }
    this.diffuser(out);
    return { ok: true, ...out };
  }

  async webSocketMessage(ws, data) {
    let a; try { a = JSON.parse(data); } catch (e) { return; }
    const at = ws.deserializeAttachment(); const m = at && this.membre(at.jeton); if (!m) return;
    if (a.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    if (a.t === 'curseur') { this.diffuser({ t: 'curseur', uid: m.uid, nom: m.nom, p: a.p }, ws); return; }
    const r = await this.agir(m, a, m.role === 'animateur');
    if (r.erreur) ws.send(JSON.stringify({ t: 'erreur', message: r.erreur, ref: a.ref }));
    else if (a.ref) ws.send(JSON.stringify({ t: 'ack', ref: a.ref, item: r.item }));
  }
  webSocketClose() { this.diffuser({ t: 'presence', presence: this.presence() }); }
  webSocketError() { this.diffuser({ t: 'presence', presence: this.presence() }); }
}
