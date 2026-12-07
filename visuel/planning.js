#!/usr/bin/env node
/*
  Visuel Discord du planning de la semaine, style « Session » (overlay de JimmyNovaaa).
  Usage : node planning.js semaine.json [sortie.png]
  semaine.json :
  {
    "lundi": "2026-12-07",              // lundi de la semaine (AAAA-MM-JJ)
    "repos": false,                     // true = afficher aussi les jours sans live (« # repos »)
    "objet_reine": "doudou",            // doudou (par défaut) ou miel
    "lives": [
      { "date": "2026-12-08", "heure": "16:00", "jeu": "How They Built the Pyramids", "appid": "2738590" }
    ]
  }
  Pour chaque live, l'image du jeu vient de Steam : "appid" si connu, sinon recherche par nom.
  On peut aussi donner "image": "chemin/vers/image.jpg" (image paysage, idéalement 616×353).
  Les images téléchargées sont gardées dans cache/ pour les fois suivantes.
*/
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const fs = require('fs');
const path = require('path');

const ICI = __dirname;
for (const p of [400, 700, 800]) GlobalFonts.registerFromPath(path.join(ICI, 'polices', 'jetbrains-mono-latin-' + p + '-normal.woff2'), 'JetBrains Mono');

const [, , fichier, sortieArg] = process.argv;
if (!fichier) { console.error('Usage : node planning.js semaine.json [sortie.png]'); process.exit(1); }
const S = JSON.parse(fs.readFileSync(fichier, 'utf8'));
const sortie = sortieArg || path.join(path.dirname(fichier), 'planning-' + S.lundi + '.png');

const window = {};
const pad2 = (n) => String(n).padStart(2, '0');
window.vjIso = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
window.vjCourt = (iso) => { const [, m, j] = iso.split('-'); return j + '/' + m; };
const [ay, am, aj] = S.lundi.split('-').map(Number);
window.vjJoursSemaine = () => [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(ay, am - 1, aj + i, 12));
window.vjPlanning = () => (S.lives || []).map((l) => ({ type: 'Stream', ...l }));
window.vjImgCache = new Map();
window.vjObjetReine = S.objet_reine || 'doudou';
const document = { createElement: () => createCanvas(1, 1), querySelector: () => ({ checked: !!S.repos }) };

const UA = { 'User-Agent': 'Mozilla/5.0 (planning JimmyNovaaa)', 'Accept-Language': 'fr' };
async function imageSteam(l) {
  if (l.image) return loadImage(path.resolve(path.dirname(fichier), l.image));
  let appid = l.appid;
  if (!appid) {
    const r = await fetch('https://store.steampowered.com/api/storesearch/?l=french&cc=FR&term=' + encodeURIComponent(l.jeu), { headers: UA }).then((x) => x.json());
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const it = (r.items || []).find((i) => norm(i.name) === norm(l.jeu)) || (r.items || [])[0];
    if (!it) return null;
    appid = String(it.id);
  }
  const cache = path.join(ICI, 'cache', appid + '.jpg');
  if (fs.existsSync(cache)) return loadImage(cache);
  let url = null;
  try {
    const h = await fetch('https://store.steampowered.com/app/' + appid + '/?l=french', { headers: { ...UA, Cookie: 'birthtime=0; mature_content=1; wants_mature_content=1' } }).then((x) => x.text());
    const m = h.match(/https:[^"' ]*\/apps\/\d+\/[^"' ]*capsule_616x353[^"' ]*/) || h.match(/https:[^"' ]*\/apps\/\d+\/capsule_616x353[^"' ]*/);
    if (m) url = m[0].replace(/&amp;/g, '&');
  } catch (e) { /* on tente l'autre source */ }
  if (!url) {
    const d = await fetch('https://store.steampowered.com/api/appdetails?appids=' + appid, { headers: UA }).then((x) => x.json());
    url = d[appid] && d[appid].data && d[appid].data.header_image;
  }
  if (!url) return null;
  const buf = Buffer.from(await fetch(url, { headers: UA }).then((x) => x.arrayBuffer()));
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  fs.writeFileSync(cache, buf);
  return loadImage(buf);
}

window.vjSemaineIso = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const j = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - j);
  const a = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - a) / 86400000 + 1) / 7);
};
window.vjPalettesSession = {
  miel: { fond: '#1a1410', txt: '#f0e2c8', acc: '#f2b134', dim: '#7d6a52', cadre: '#5a4632', rose: '#d3869b', fondBarre: '#2a2018', orange: '#e07b39', rouge: '#e06c5a' },
};
window.vjDessinerVisuel = (avecImages) => {
  const P = window.vjPalettesSession.miel;
  const F = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
  const W = 1080, MX = 56, ROW = 150, IH = 128;
  const plan = window.vjPlanning();
  const jours = window.vjJoursSemaine();
  const repos = !!(document.querySelector('#annonce-repos') || {}).checked;
  const montres = ['Stream', 'Collab', 'Événement'];
  const NOMS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const ABR = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  const liste = jours.map((d) => {
    const iso = window.vjIso(d);
    const l = plan.filter((r) => r.date === iso && montres.includes(r.type || 'Stream')).sort((a, b) => (a.heure || '').localeCompare(b.heure || ''));
    return { d, iso, nom: NOMS[d.getDay()], abr: ABR[d.getDay()], court: window.vjCourt(iso), l };
  }).filter((j) => j.l.length || repos);

  // Hauteurs
  const TITRE_Y = 150, BLOC = 16;
  let y0 = 440; const hauteurs = liste.map((j) => j.l.length ? 36 + j.l.length * ROW - (ROW - IH) + 30 : 92);
  const H = y0 + hauteurs.reduce((a, b) => a + b + 26, 0) + 30 + 56;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = P.fond; x.fillRect(0, 0, W, H);
  x.textBaseline = 'alphabetic';

  // Ligne de commande
  x.font = '400 24px ' + F;
  let cx = MX; const seg = (t, col) => { x.fillStyle = col; x.fillText(t, cx, 76); cx += x.measureText(t).width; };
  seg('jimmy@ruche', P.acc); seg(':~$ ', P.dim); seg('ruche --planning', P.txt);
  x.fillStyle = P.acc; x.fillRect(cx + 10, 56, 13, 24);

  // Lettres en blocs, ombre double comme l'ANSI Shadow
  const G = {
    P: ['1111.', '1...1', '1111.', '1....', '1....'], L: ['1....', '1....', '1....', '1....', '11111'],
    A: ['.111.', '1...1', '11111', '1...1', '1...1'], N: ['1...1', '11..1', '1.1.1', '1..11', '1...1'],
    I: ['111', '.1.', '.1.', '.1.', '111'], G: ['.1111', '1....', '1..11', '1...1', '.111.'],
  };
  const mot = 'PLANNING';
  const largeur = (ch) => G[ch][0].length;
  const tot = [...mot].reduce((s, ch) => s + largeur(ch) + 1, -1) * BLOC;
  let lx = MX;
  const ombre = (off, alpha) => {
    x.strokeStyle = P.acc; x.globalAlpha = alpha; x.lineWidth = 2; let ox = lx0;
    for (const ch of mot) {
      const g = G[ch];
      g.forEach((row, r) => [...row].forEach((v, k) => {
        if (v !== '1') return; const px = ox + k * BLOC + off, py = TITRE_Y + r * BLOC + off;
        const on = (rr, kk) => g[rr] && g[rr][kk] === '1';
        x.beginPath();
        if (!on(r - 1, k)) { x.moveTo(px, py + 1); x.lineTo(px + BLOC, py + 1); }
        if (!on(r + 1, k)) { x.moveTo(px, py + BLOC - 1); x.lineTo(px + BLOC, py + BLOC - 1); }
        if (!on(r, k - 1)) { x.moveTo(px + 1, py); x.lineTo(px + 1, py + BLOC); }
        if (!on(r, k + 1)) { x.moveTo(px + BLOC - 1, py); x.lineTo(px + BLOC - 1, py + BLOC); }
        x.stroke();
      }));
      ox += (largeur(ch) + 1) * BLOC;
    }
    x.globalAlpha = 1;
  };
  const lx0 = MX; void lx;
  ombre(10, 0.45); ombre(5, 0.8);
  let ox = lx0;
  for (const ch of mot) {
    G[ch].forEach((row, r) => [...row].forEach((v, k) => {
      if (v !== '1') return; const px = ox + k * BLOC, py = TITRE_Y + r * BLOC;
      x.fillStyle = P.acc; x.fillRect(px, py, BLOC, BLOC);
      x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(px, py + BLOC - 3, BLOC, 3); x.fillRect(px + BLOC - 3, py, 3, BLOC);
    }));
    ox += (largeur(ch) + 1) * BLOC;
  }

  // Reine de l'overlay (même dessin que session.js, grille 14×7) avec son objet
  const reine = (X, Y, p, objet) => {
    const C = { fg: P.txt, bg: P.fond, jaune: P.acc, orange: P.orange, rouge: P.rouge };
    const OBJ = {
      miel: [[10,2,3,1,'orange'],[10,3,3,3,'jaune'],[10,4,3,1,'bg',.35],[13,4,1,1,'jaune',.8],[13,5,1,1,'jaune',.45]],
      doudou: [[10,0,3,1,'#f5f2ec'],[9,1,5,4,'#f5f2ec'],[9,5,1,1,'#f5f2ec'],[11,5,1,1,'#f5f2ec'],[13,5,1,1,'#f5f2ec'],[10,2,1,1,'#1a1410'],[12,2,1,1,'#1a1410'],[9,3,1,1,'rouge',.55],[13,3,1,1,'rouge',.55]],
    };
    const R = (OBJ[objet] || OBJ.miel).concat([
      [2,1,5,1,'orange'],[2,0,1,1,'orange'],[4,0,1,1,'orange'],[6,0,1,1,'orange'],
      [0,3,2,1,'fg',.45],[7,3,2,1,'fg',.45],[0,2,2,1,'fg',.25],[7,2,2,1,'fg',.25],
      [2,2,5,5,'jaune'],[3,2,1,5,'bg',.6],[5,2,1,5,'bg',.6],
    ]);
    R.forEach(([rx, ry, rw, rh, c, o]) => { x.globalAlpha = o || 1; x.fillStyle = C[c] || c; x.fillRect(X + rx * p, Y + ry * p, rw * p, rh * p); });
    x.globalAlpha = 1;
  };
  reine(W - MX - 14 * 12, 150 + (5 * BLOC - 7 * 12) / 2, 12, window.vjObjetReine || 'doudou');

  // Sous-titre
  const lun = jours[1] || jours[0], dimc = jours[jours.length - 1];
  const sem = window.vjSemaineIso(lun);
  x.font = '400 26px ' + F; cx = MX;
  const seg2 = (t, col, wt) => { x.font = (wt || '400') + ' 26px ' + F; x.fillStyle = col; x.fillText(t, cx, 316); cx += x.measureText(t).width; };
  seg2('semaine ', P.dim); seg2(String(sem), P.txt, '700'); seg2('  ·  du ', P.dim); seg2(window.vjCourt(window.vjIso(jours[0])), P.txt, '700'); seg2(' au ', P.dim); seg2(window.vjCourt(window.vjIso(dimc)), P.txt, '700');
  x.font = '400 22px ' + F; x.fillStyle = P.acc; x.fillText('[ ok ]', MX, 364); x.fillStyle = P.dim; x.fillText('planning chargé', MX + 96, 364);

  // Panneaux par jour
  const ajuste = (t, maxw, taille, min, wt) => {
    let s = taille; x.font = wt + ' ' + s + 'px ' + F;
    while (x.measureText(t).width > maxw && s > min) { s--; x.font = wt + ' ' + s + 'px ' + F; }
    if (x.measureText(t).width > maxw) { while (t.length > 1 && x.measureText(t + '…').width > maxw) t = t.slice(0, -1); t += '…'; }
    return t;
  };
  let trouvees = 0, cherchees = 0;
  let Y = y0; const PW = W - 2 * MX;
  liste.forEach((j, i) => {
    const h = hauteurs[i];
    x.strokeStyle = P.cadre; x.lineWidth = 2; x.strokeRect(MX + 1, Y + 1, PW - 2, h - 2);
    const tt = j.nom + ' ' + j.court;
    x.font = '700 24px ' + F; const tw = x.measureText(tt).width;
    x.fillStyle = P.fond; x.fillRect(MX + 22, Y - 14, tw + 64, 30);
    const croc = (X0, sens) => { x.fillStyle = P.cadre; x.fillRect(X0, Y - 14, 2, 30); x.fillRect(sens < 0 ? X0 - 10 : X0, Y, 12, 2); };
    croc(MX + 34, -1); croc(MX + 50 + tw + 12, 1);
    x.font = '700 24px ' + F; x.fillStyle = j.l.length ? P.acc : P.dim; x.fillText(j.nom, MX + 26 + 24, Y + 9);
    const nw = x.measureText(j.nom + ' ').width; x.font = '400 24px ' + F; x.fillStyle = P.dim; x.fillText(j.court, MX + 50 + nw, Y + 9);
    if (!j.l.length) { x.font = '400 24px ' + F; x.fillStyle = P.dim; x.fillText('# repos', MX + 32, Y + 60); Y += h + 26; return; }
    j.l.forEach((r, k) => {
      const ry = Y + 36 + k * ROW; const jeu = r.jeu || '';
      let img = null;
      if (jeu) { cherchees++; const e = window.vjImgCache.get(jeu.toLowerCase()); if (e && e.etat === 'ok' && avecImages) { img = e.img; trouvees++; } }
      const iw = img ? Math.round(img.width * IH / img.height) : 202, ix = MX + 26;
      if (img) x.drawImage(img, ix, ry, iw, IH);
      else {
        x.fillStyle = P.fondBarre; x.fillRect(ix, ry, iw, IH);
        const ini = (jeu || r.titre || r.type).split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase();
        x.fillStyle = P.acc; x.font = '800 40px ' + F; x.textAlign = 'center'; x.fillText(ini, ix + iw / 2, ry + IH / 2 + 14); x.textAlign = 'left';
      }
      x.strokeStyle = P.cadre; x.lineWidth = 2; x.strokeRect(ix - 1, ry - 1, iw + 2, IH + 2);
      const tx = ix + iw + 34, tmax = MX + PW - 30 - tx;
      const hh = (t) => t.replace(/^0?(\d+):(\d\d)$/, (m, a, b) => a + 'h' + (b === '00' ? '' : b));
      x.fillStyle = P.acc; x.beginPath(); x.moveTo(tx, ry + 36); x.lineTo(tx + 16, ry + 47); x.lineTo(tx, ry + 58); x.closePath(); x.fill();
      x.font = '800 52px ' + F; x.fillStyle = P.txt; x.fillText(r.heure ? hh(r.heure) : '—', tx + 34, ry + 66);
      // Collab facultative : champ "avec" (pseudo), écrit après le jeu dans la couleur de l'heure.
      const base = jeu || r.titre || r.type, avec = r.avec ? ' avec ' + r.avec : '';
      const t = ajuste(base + avec, tmax, 26, 16, '400');
      if (avec && t === base + avec) {
        x.fillStyle = P.acc; x.fillText(base, tx, ry + 106);
        x.fillStyle = P.txt; x.fillText(avec, tx + x.measureText(base).width, ry + 106);
      } else { x.fillStyle = P.acc; x.fillText(t, tx, ry + 106); }
    });
    Y += h + 26;
  });

  // Barre tmux
  const by = H - 56, bh = 48;
  x.fillStyle = P.fondBarre; x.fillRect(0, by, W, bh + 8);
  // ruche pixel
  const ru = ['.aaa.', 'aaaaa', 'f.f.f', 'aaaaa', '.aaa.'];
  ru.forEach((row, r) => [...row].forEach((v, k) => { if (v === '.') return; x.fillStyle = v === 'a' ? P.acc : P.fond; x.fillRect(22 + k * 6, by + 10 + r * 6, 6, 6); }));
  x.fillStyle = P.acc; x.fillRect(70, by, 104, bh + 8);
  x.font = '700 24px ' + F; x.fillStyle = P.fond; x.fillText('ruche', 84, by + 34);
  // Pas d'onglets de jours dans la barre : seulement la ruche, « ruche » et le lien de la chaîne.
  x.font = '700 22px ' + F; const lien = 'twitch.tv/jimmynovaaa'; const lw = x.measureText(lien).width + 36;
  x.fillStyle = P.rose; x.fillRect(W - lw, by, lw, bh + 8); x.fillStyle = P.fond; x.fillText(lien, W - lw + 18, by + 34);

  c.vjStats = { trouvees, cherchees };
  return c;
};

(async () => {
  for (const l of S.lives || []) {
    const cle = (l.jeu || '').toLowerCase();
    if (!cle || window.vjImgCache.has(cle)) continue;
    try {
      const img = await imageSteam(l);
      window.vjImgCache.set(cle, img ? { etat: 'ok', img } : { etat: 'absent' });
      if (!img) console.warn('Pas d’image Steam pour « ' + l.jeu + ' » : initiales à la place (ajoute "appid" ou "image").');
    } catch (e) {
      window.vjImgCache.set(cle, { etat: 'absent' });
      console.warn('Image impossible pour « ' + l.jeu + ' » (' + e.message + ') : initiales à la place.');
    }
  }
  const c = window.vjDessinerVisuel(true);
  fs.writeFileSync(sortie, c.toBuffer('image/png'));
  console.log('Visuel écrit : ' + sortie + ' (' + c.width + '×' + c.height + ')');
})();
