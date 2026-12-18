// Rent and Pay — démo fonctionnelle étape 1. Données réelles : fonction rp-api (Supabase Rentanoo).
const API = 'https://tbsgzykqcksmqxpimwry.supabase.co/functions/v1/rp-api';
const COMMISSION = 0; // Rent and Pay ne prend rien sur les paiements : il se rémunère par l'abonnement.
// Frais de carte INCLUS dans le prix : le client paie le montant affiché. Coût Stripe à la charge de l'hôtel.
const STRIPE_PCT = 0.015, STRIPE_FIXED = 0.25; // carte européenne standard (estimation avant paiement)
const stripeEst = (a) => Math.round((Number(a) * STRIPE_PCT + STRIPE_FIXED) * 100) / 100;
// Frais Stripe d'un paiement : le réel quand Stripe l'a donné, sinon l'estimation carte européenne.
const stripeOf = (p) => (p.stripe_fee !== null && p.stripe_fee !== undefined ? Number(p.stripe_fee) : stripeEst(Number(p.amount) + Number(p.fee || 0)));

(function keepCode() {
  const u = new URL(location.href);
  const k = u.searchParams.get('k');
  if (k) { localStorage.setItem('rp_code', k); }
})();
const CODE = localStorage.getItem('rp_code') || '';

// ---------- nationalités → drapeau + langue des messages ----------
// [code pays, nationalité, langue, mots reconnus (sans accents)]
const NAT = [
  ['fr', 'Français', 'fr', 'francais francaise france french'], ['be', 'Belge', 'fr', 'belge belgique belgian belgium'],
  ['ch', 'Suisse', 'fr', 'suisse suisses switzerland swiss'], ['lu', 'Luxembourgeois', 'fr', 'luxembourgeois luxembourgeoise luxembourg'],
  ['mc', 'Monégasque', 'fr', 'monegasque monaco'], ['ca', 'Canadien', 'fr', 'canadien canadienne canada canadian quebecois'],
  ['mg', 'Malgache', 'fr', 'malgache madagascar malagasy'], ['re', 'Réunionnais', 'fr', 'reunionnais reunionnaise reunion'],
  ['yt', 'Mahorais', 'fr', 'mahorais mahoraise mayotte'], ['km', 'Comorien', 'fr', 'comorien comorienne comores comoros'],
  ['mu', 'Mauricien', 'fr', 'mauricien mauricienne maurice mauritius'], ['sn', 'Sénégalais', 'fr', 'senegalais senegalaise senegal'],
  ['ci', 'Ivoirien', 'fr', 'ivoirien ivoirienne cotedivoire'], ['ma', 'Marocain', 'fr', 'marocain marocaine maroc morocco'],
  ['tn', 'Tunisien', 'fr', 'tunisien tunisienne tunisie'], ['dz', 'Algérien', 'fr', 'algerien algerienne algerie'],
  ['it', 'Italien', 'it', 'italien italienne italie italia italian italy italiano'], ['sm', 'Saint-Marinais', 'it', 'saintmarinais sanmarino'],
  ['pl', 'Polonais', 'pl', 'polonais polonaise pologne polska polish poland polak polka'],
  ['gb', 'Britannique', 'en', 'anglais anglaise britannique angleterre royaumeuni english british uk england ecossais'],
  ['ie', 'Irlandais', 'en', 'irlandais irlandaise irlande irish ireland'], ['us', 'Américain', 'en', 'americain americaine etatsunis usa american'],
  ['au', 'Australien', 'en', 'australien australienne australie australian'], ['nz', 'Néo-Zélandais', 'en', 'neozelandais nouvellezelande newzealand'],
  ['za', 'Sud-Africain', 'en', 'sudafricain afriquedusud southafrica'], ['de', 'Allemand', 'en', 'allemand allemande allemagne german germany deutsch'],
  ['at', 'Autrichien', 'en', 'autrichien autrichienne autriche austria'], ['nl', 'Néerlandais', 'en', 'neerlandais hollandais paysbas dutch netherlands'],
  ['es', 'Espagnol', 'en', 'espagnol espagnole espagne spanish spain'], ['pt', 'Portugais', 'en', 'portugais portugaise portugal portuguese'],
  ['se', 'Suédois', 'en', 'suedois suedoise suede swedish sweden'], ['no', 'Norvégien', 'en', 'norvegien norvegienne norvege norwegian'],
  ['dk', 'Danois', 'en', 'danois danoise danemark danish'], ['fi', 'Finlandais', 'en', 'finlandais finlandaise finlande finnish'],
  ['cz', 'Tchèque', 'en', 'tcheque czech'], ['sk', 'Slovaque', 'en', 'slovaque slovak'], ['hu', 'Hongrois', 'en', 'hongrois hongroise hongrie hungarian'],
  ['ro', 'Roumain', 'en', 'roumain roumaine roumanie romanian'], ['gr', 'Grec', 'en', 'grec grecque grece greek'],
  ['ru', 'Russe', 'en', 'russe russie russian'], ['ua', 'Ukrainien', 'en', 'ukrainien ukrainienne ukraine'],
  ['il', 'Israélien', 'en', 'israelien israelienne israel'], ['in', 'Indien', 'en', 'indien indienne inde indian'],
  ['cn', 'Chinois', 'en', 'chinois chinoise chine chinese'], ['jp', 'Japonais', 'en', 'japonais japonaise japon japanese'],
  ['br', 'Brésilien', 'en', 'bresilien bresilienne bresil brazilian'], ['ke', 'Kényan', 'en', 'kenyan kenyane kenya'],
  ['sc', 'Seychellois', 'en', 'seychellois seychelloise seychelles'],
];
const LANGS = [['fr', 'fr', 'Français'], ['en', 'gb', 'English'], ['it', 'it', 'Italiano'], ['pl', 'pl', 'Polski']];
const LANG_NAME = { fr: 'en français', en: 'en anglais', it: 'en italien', pl: 'en polonais' };
const flag = (cc) => typeof cc === 'string' && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '';
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
function findNat(txt) {
  const q = norm(txt); if (q.length < 3) return null;
  const words = (n) => n[3].split(' ').concat(norm(n[1]));
  return NAT.find((n) => words(n).includes(q)) || NAT.find((n) => words(n).some((w) => w.startsWith(q))) || null;
}

const blankForm = () => ({ hotel: localStorage.getItem('rp_hotel') || 'Hôtel Lagon Bleu', prenom: '', nom: '', whatsapp: '', email: '', nat: '', pays: '', nationalite: '', langue: 'fr', arrivee: '', heure_arrivee: '14:00', depart: '', heure_depart: '11:00', prix_nuit: '' });
const S = {
  role: localStorage.getItem('rp_role') || 'recep',
  screen: 'resas', sel: null, data: null, seenPays: null, err: '',
  form: blankForm(), edit: null, notify: true,
  modal: null, busy: false,
};
const F = () => (S.screen === 'edit' ? S.edit : S.form);

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (n) => Math.round(Number(n) * 100) / 100;
const fmt = (n) => { const r = r2(n); return r.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }) + ' €'; };
const dmy = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
const hh = (t) => String(t || '').slice(0, 5);
const dayName = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' });
const dt = (iso) => { const d = new Date(iso); return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
const today = () => new Date().toISOString().slice(0, 10);
const nightsOf = (a, d) => (a && d ? Math.round((Date.parse(d) - Date.parse(a)) / 86400000) : 0);
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

async function api(action, extra = {}) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, code: CODE, ...extra }) });
  const j = await r.json().catch(() => ({ error: 'Réponse illisible' }));
  if (!r.ok || j.error) throw new Error(j.error || `Erreur ${r.status}`);
  return j;
}

let toastT;
function toast(msg, pay = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (pay ? ' pay' : ''); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, pay ? 9000 : 6000);
}

// ---------- calculs ----------
function model() {
  const d = S.data || { bookings: [], links: [], payments: [], virements: [], events: [], credits: [] };
  const bookings = d.bookings.map((b) => {
    const pays = d.payments.filter((p) => p.booking_id === b.id);
    const links = d.links.filter((l) => l.booking_id === b.id);
    const credits = (d.credits || []).filter((c) => c.booking_id === b.id);
    const events = (d.events || []).filter((e) => e.booking_id === b.id);
    const gross = r2(pays.reduce((t, p) => t + Number(p.amount), 0));
    const credited = r2(credits.reduce((t, c) => t + Number(c.amount), 0));
    const paid = r2(gross - credited);
    const total = Number(b.total);
    const reste = r2(Math.max(0, total - paid));
    const avoirDu = r2(Math.max(0, paid - total));
    const toRefund = credits.filter((c) => c.status === 'a_rembourser');
    const pending = links.filter((l) => l.status === 'envoye').slice(-1)[0] || null;
    const late = reste > 0 && b.depart < today();
    let st;
    if (avoirDu > 0) st = ['Avoir à faire', '#FDECEA', '#A0281C'];
    else if (toRefund.length) st = ['À rembourser', '#FDECEA', '#A0281C'];
    else if (reste <= 0 && total > 0) st = ['Soldé', '#E2F2F0', '#0A5F5B'];
    else if (late) st = ['En retard', '#FDECEA', '#A0281C'];
    else if (pending) st = ['Lien envoyé', '#FCF1DC', '#8A5300'];
    else if (paid > 0) st = ['Acompte reçu', '#E7EEFC', '#1E40AF'];
    else st = ['Aucun lien', '#EEF2F4', '#45535F'];
    const nuits = nightsOf(b.arrivee, b.depart);
    return { ...b, cc: b.pays, name: `${b.prenom} ${b.nom}`, pays, links, credits, events, gross, credited, paid, total, reste, avoirDu, toRefund, pending, late, st, nuits, pct: total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0 };
  });
  return { d, bookings };
}

// ---------- rendu ----------
function render() {
  document.querySelectorAll('.roles button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === S.role)));
  $('#space').textContent = S.role === 'admin' ? 'Rentanoo · super-admin, tous les hôtels' : `${S.form.hotel} · espace de l’hôtel`;
  const tabsDef = {
    recep: [['resas', 'Réservations'], ['new', 'Nouvelle réservation']],
    manager: [['resas', 'Réservations'], ['new', 'Nouvelle réservation'], ['activite', 'Activité']],
    patron: [['resas', 'Réservations'], ['new', 'Nouvelle réservation'], ['activite', 'Activité'], ['chiffres', 'Chiffres et documents']],
    admin: [['admin', 'Hôtels et virements'], ['docs', 'Factures et documents']],
  }[S.role];
  const cur = ['detail', 'edit'].includes(S.screen) ? 'resas' : S.screen;
  $('#tabs').innerHTML = tabsDef.map(([k, l]) => `<button data-tab="${k}" aria-current="${cur === k ? 'page' : 'false'}">${l}</button>`).join('');
  const live = $('#live');
  if (S.data) { live.hidden = false; live.innerHTML = `<span class="dot"></span> Données en direct, mises à jour toutes les 4 secondes ${S.data.live ? '<span class="badge-live">Paiements réels</span>' : ''}`; }
  const m = model();
  const view = { resas: vResas, new: vNew, edit: vEdit, detail: vDetail, activite: vActivite, chiffres: vChiffres, admin: vAdmin, docs: vDocs }[S.screen] || vResas;
  $('#main').innerHTML = S.err ? `<div class="card"><p class="err">${esc(S.err)}</p></div>` : testBar(m) + view(m);
  renderModal(m);
}

// ---------- BANDEAU DE TEST : coût réel des encaissements Stripe (à retirer après les tests) ----------
const FEE_TYPE = { stripe_fee: 'Frais de traitement Stripe', application_fee: 'Commission plateforme', tax: 'Taxe sur les frais' };
const cur = (n, c) => (c && c.toLowerCase() !== 'eur' ? `${r2(n).toLocaleString('fr-FR')} ${c.toUpperCase()}` : fmt(n));
function testBar(m) {
  const pays = m.d.payments;
  const known = pays.filter((p) => p.stripe_fee !== null && p.stripe_fee !== undefined);
  const sum = (a, k) => r2(a.reduce((t, p) => t + Number(p[k] || 0), 0));
  const charged = sum(known, 'stripe_charged'), fee = sum(known, 'stripe_fee'), net = sum(known, 'stripe_net'), clientFees = sum(known, 'fee');
  const bal = r2(clientFees - fee);
  const pct = charged > 0 ? ((fee / charged) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : '0';
  const rows = known.slice().reverse().map((p) => {
    const b = m.bookings.find((x) => x.id === p.booking_id);
    const det = (p.stripe_fee_details || []).map((f) => `<div>${esc(FEE_TYPE[f.type] || f.type)}${f.description ? ` <span class="note">(${esc(f.description)})</span>` : ''} : <strong>${cur(f.amount, f.currency)}</strong></div>`).join('');
    const conv = p.client_currency && p.client_currency !== p.stripe_currency ? `<div class="note">Le client a payé en ${p.client_currency.toUpperCase()} : ${cur(p.client_amount, p.client_currency)} (conversion par Stripe)</div>` : '';
    const ppct = Number(p.stripe_charged) > 0 ? ((Number(p.stripe_fee) / Number(p.stripe_charged)) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : '0';
    return `<tr><td class="num">${dt(p.paid_at)}<div class="note">${esc(p.receipt)}</div></td><td>${b ? esc(b.name) : p.booking_id}<div class="note">${esc(p.kind)} ${fmt(p.amount)}${Number(p.fee) > 0 ? ` + frais client ${fmt(p.fee)} (ancien lien)` : ''}</div></td>
      <td class="num r">${cur(p.stripe_charged, p.stripe_currency)}${conv}</td><td class="num">${det || '—'}<div style="margin-top:2px">Total : <strong style="color:#A0281C">${cur(p.stripe_fee, p.stripe_currency)}</strong> <span class="note">(${ppct} %)</span></div></td>
      <td class="num r" style="font-weight:700">${cur(p.stripe_net, p.stripe_currency)}</td><td class="num r" style="color:#A0281C;font-weight:700">${ppct} %</td></tr>`;
  }).join('');
  const waiting = pays.length - known.length;
  return `<section class="testbar" aria-label="Coût des encaissements Stripe (test)">
    <div class="tb-head"><span class="tb-tag">TEST</span><strong>Ce que coûtent les encaissements</strong><span class="note">Frais Stripe réels, lus sur chaque transaction. Bandeau provisoire.</span></div>
    ${known.length ? `<div class="tb-kpis">
      <div><span>Débité aux clients</span><b>${fmt(charged)}</b><small>${known.length} paiement(s)</small></div>
      <div><span>Frais Stripe</span><b style="color:#A0281C">− ${fmt(fee)}</b><small>${pct} % du débité</small></div>
      <div><span>Net reçu (Stripe)</span><b>${fmt(net)}</b><small>Ce qui arrive sur le compte</small></div>
      <div><span>Coût pour l’hôtel</span><b style="color:#A0281C">${pct} %</b><small>Frais inclus dans le prix, déduits du versement</small></div></div>
    <details ${S.screen === 'resas' ? 'open' : ''}><summary>Détail par paiement</summary><div class="scroll"><table class="t" style="min-width:860px"><thead><tr><th>Date</th><th>Client</th><th class="r">Débité</th><th>Frais Stripe (détail)</th><th class="r">Net reçu</th><th class="r">Coût en %</th></tr></thead><tbody>${rows}</tbody></table></div></details>`
    : `<p class="note" style="margin:6px 0 0">${pays.length ? 'Frais en cours de lecture chez Stripe…' : 'Aucun encaissement pour l’instant. Les frais Stripe réels s’afficheront ici dès le premier paiement.'}</p>`}
    ${known.length && waiting ? `<p class="note" style="margin:6px 0 0">${waiting} paiement(s) en cours de lecture chez Stripe.</p>` : ''}
  </section>`;
}

// Encart « frais de paiement » : la réponse à « les frais sont à combien ? ».
function feesBox() {
  const ex = 500, f = stripeEst(ex);
  return `<section class="card fees" aria-label="Frais de carte">
    <div class="fees-h"><strong>Frais de carte bancaire</strong><span class="pill" style="background:#E2F2F0;color:#0A5F5B">Inclus dans le prix</span></div>
    <p class="note" style="margin:4px 0 10px">Le client paie le prix affiché, rien de plus. Les frais de la banque des cartes (Stripe) sont déduits du versement à l’hôtel. Rent and Pay ne prend rien sur les paiements.</p>
    <div class="fees-g">
      <div><span>Carte européenne</span><b>1,5 % + 0,25 €</b><small>Carte premium : 2,8 % + 0,25 €</small></div>
      <div><span>Carte britannique</span><b>2,5 % + 0,25 €</b><small>Royaume-Uni</small></div>
      <div><span>Carte hors Europe</span><b>3,15 % + 0,25 €</b><small>États-Unis, Afrique… (+ 2 % si autre devise)</small></div>
      <div><span>Exemple : séjour de ${fmt(ex)}</span><b>− ${fmt(f)}</b><small>Le client paie ${fmt(ex)}, l’hôtel reçoit ${fmt(ex - f)} (carte européenne)</small></div>
    </div></section>`;
}
function feeLine(a) {
  if (!(Number(a) > 0)) return '<div class="feewrap note">Frais de carte inclus : le client paie le montant, sans supplément.</div>';
  const f = stripeEst(a);
  return `<div class="feewrap feeline num"><div><span>Le client paie</span><b>${fmt(a)}</b></div><div><span>Supplément client</span><b>0 €</b></div><div><span>− Frais de carte (estim.)</span><b>${fmt(f)}</b></div><div><span>L’hôtel reçoit</span><b style="color:#0A5F5B">≈ ${fmt(Number(a) - f)}</b></div></div>`;
}

function pill(b) { return `<span class="pill" style="background:${b.st[1]};color:${b.st[2]}">${b.st[0]}</span>`; }
function gauge(b, big) { return `<div class="gauge${big ? ' big' : ''}"><div style="width:${b.pct}%"></div></div>`; }
const natFlag = (b) => (typeof b.cc === 'string' && b.cc) ? `<span class="flag" title="${esc(b.nationalite || '')}">${flag(b.cc)}</span>` : '';

function vResas(m) {
  const rows = m.bookings.map((b) => `<tr>
    <td>${natFlag(b)}<button class="lnk" data-open="${b.id}">${esc(b.name)}</button><div class="note">${b.id} · messages ${LANG_NAME[b.langue] || 'en français'}</div></td>
    <td class="num">${dmy(b.arrivee)} → ${dmy(b.depart)}<div class="note">${plural(b.nuits, 'nuit')} · ${hh(b.heure_arrivee)} → ${hh(b.heure_depart)}</div></td>
    <td>${gauge(b)}<div class="note num" style="margin-top:6px">${fmt(b.paid)} payés</div></td>
    <td class="num r">${fmt(b.total)}</td><td class="num r" style="font-weight:700">${b.avoirDu > 0 ? `<span style="color:#A0281C">avoir ${fmt(b.avoirDu)}</span>` : fmt(b.reste)}</td><td>${pill(b)}</td></tr>`).join('');
  return `<div class="head"><div><h1 class="page disp">Réservations</h1><p class="muted" style="margin:4px 0 0">Ce que chaque client a payé et ce qu’il reste à payer.</p></div><button class="pri" data-tab="new">Nouvelle réservation</button></div>
  ${feesBox()}<div class="card scroll" style="padding:6px 12px;margin-top:14px">${m.bookings.length ? `<table class="t" style="min-width:820px"><thead><tr><th style="width:26%">Client</th><th style="width:16%">Séjour</th><th style="width:22%">Payé</th><th class="r" style="width:11%">Total</th><th class="r" style="width:11%">Reste</th><th style="width:14%">Statut</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="muted" style="margin:16px 8px">Aucune réservation pour l’instant. Créez la première : le client recevra son lien de paiement sur WhatsApp et par e-mail.</p><div style="padding:0 8px 12px"><button class="pri" data-tab="new">Nouvelle réservation</button></div>`}</div>`;
}

// Bloc de calcul : nuits, total, et pour une modification l'écart avec ce qui est déjà payé.
function calcHTML(f, b) {
  const n = nightsOf(f.arrivee, f.depart);
  const p = Number(String(f.prix_nuit).replace(',', '.'));
  if (f.arrivee && f.depart && n <= 0) return '<span class="err">Le départ doit être après l’arrivée.</span>';
  if (!(n > 0 && p > 0)) return 'Le total se calcule avec les dates et le prix de la nuitée.';
  const total = r2(n * p);
  let html = `<div><strong>${plural(n, 'nuit')}</strong> (${n + 1} jours) · du ${dayName(f.arrivee)} ${dmy(f.arrivee)} à ${hh(f.heure_arrivee) || '14:00'} au ${dayName(f.depart)} ${dmy(f.depart)} à ${hh(f.heure_depart) || '11:00'}</div><div style="margin-top:4px">${n} × ${fmt(p)} = <strong style="font-size:18px">${fmt(total)}</strong></div>`;
  if (b) {
    const diff = r2(total - b.total);
    html += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #F0D9A8">Avant : ${fmt(b.total)} · ${diff === 0 ? 'total inchangé' : diff > 0 ? `<strong>+ ${fmt(diff)}</strong>` : `<strong>− ${fmt(-diff)}</strong>`} · déjà payé ${fmt(b.paid)}</div>`;
    if (b.paid > total) html += `<div style="margin-top:4px;color:#A0281C"><strong>Le client a trop payé : avoir à faire de ${fmt(b.paid - total)}.</strong> Vous pourrez l’établir après l’enregistrement.</div>`;
    else html += `<div style="margin-top:4px">Nouveau reste à payer : <strong>${fmt(total - b.paid)}</strong></div>`;
    if (b.pending && Number(b.pending.amount) > total - b.paid + 0.001) html += `<div class="note" style="margin-top:4px">Le lien en attente de ${fmt(b.pending.amount)} dépasse le nouveau reste : il sera annulé.</div>`;
  }
  return html;
}

function formHTML(f, id, submitLabel, b) {
  const inp = (k, label, type = 'text', extra = '') => `<label>${label}<input data-f="${k}" type="${type}" value="${esc(f[k])}" ${extra}></label>`;
  const nat = findNat(f.nat);
  const langs = LANGS.map(([l, cc, name]) => `<button type="button" class="lang" data-lang="${l}" aria-pressed="${f.langue === l}" title="${name}"><span class="flag">${flag(cc)}</span>${l.toUpperCase()}</button>`).join('');
  return `<form id="${id}" class="card grid-f" novalidate>
    ${inp('hotel', 'Hôtel')}${inp('prenom', 'Prénom', 'text', 'autocomplete="off"')}${inp('nom', 'Nom', 'text', 'autocomplete="off"')}
    ${inp('whatsapp', 'WhatsApp du client', 'tel', 'placeholder="+39 333 123 4567"')}
    ${inp('email', 'E-mail du client', 'email', 'placeholder="nom@domaine.com"')}
    <label>Nationalité<span class="natwrap"><span class="flag nat-flag" id="natflag" aria-hidden="true">${nat ? flag(nat[0]) : ''}</span><input data-f="nat" list="natlist" value="${esc(f.nat)}" placeholder="ex. italien" autocomplete="off"></span><span class="note" id="nathint">${nat ? `${esc(nat[1])} · messages ${LANG_NAME[nat[2]]}` : 'Tapez la nationalité : la langue se choisit toute seule.'}</span></label>
    <div class="lab"><span>Langue des messages</span><div class="langs" role="group" aria-label="Langue des messages">${langs}</div><span class="note">WhatsApp, e-mail, paiement, reçus.</span></div>
    ${inp('prix_nuit', 'Prix de la nuitée (€)', 'text', 'inputmode="decimal" placeholder="20"')}
    ${inp('arrivee', 'Arrivée', 'date')}${inp('heure_arrivee', 'Heure d’arrivée', 'time', 'step="900"')}
    ${inp('depart', 'Départ', 'date')}${inp('heure_depart', 'Heure de départ', 'time', 'step="900"')}
    <div style="grid-column:1/-1" class="warn num" id="calc">${calcHTML(f, b)}</div>
    ${b ? `<label class="check" style="grid-column:1/-1"><input type="checkbox" id="notify" ${S.notify ? 'checked' : ''}><span id="notifytxt">Prévenir le client par e-mail (${LANG_NAME[f.langue]}) du nouveau total et du reste à payer</span></label>` : ''}
    <p class="err" id="ferr" style="grid-column:1/-1" ${S.ferr ? '' : 'hidden'}>${esc(S.ferr || '')}</p>
    <div style="grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap"><button class="pri" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Enregistrement…' : submitLabel}</button>${b ? `<button type="button" data-open="${b.id}">Annuler</button>` : ''}</div>
  </form><datalist id="natlist">${NAT.map((n) => `<option value="${esc(n[1])}">${flag(n[0])} ${esc(n[1])}</option>`).join('')}</datalist>`;
}

function vNew() {
  return `<h1 class="page disp">Nouvelle réservation</h1><p class="muted" style="margin:4px 0 18px">L’e-mail est obligatoire : le client y reçoit son lien, ses reçus et sa facture.</p>${formHTML(S.form, 'fnew', 'Créer la réservation')}<div style="margin-top:14px">${feesBox()}</div>`;
}

function vEdit(m) {
  const b = m.bookings.find((x) => x.id === S.sel);
  if (!b || !S.edit) return `<p class="muted">Réservation introuvable.</p>`;
  return `<button data-open="${b.id}" class="back">← ${esc(b.name)}</button><h1 class="page disp">Modifier la réservation ${b.id}</h1>
  <p class="muted" style="margin:4px 0 18px">Changez ce que vous voulez : le total, le reste à payer et l’éventuel avoir sont recalculés. Les paiements déjà reçus ne bougent pas.</p>${formHTML(S.edit, 'fedit', 'Enregistrer les modifications', b)}`;
}

const pdfBtn = (num, label = 'PDF') => `<button class="sm" data-pdf="${esc(num)}" title="Ouvrir le PDF imprimable">${label}</button>`;

function vDetail(m) {
  const b = m.bookings.find((x) => x.id === S.sel);
  if (!b) return `<p class="muted">Réservation introuvable.</p>`;
  const links = b.links.slice().reverse().map((l) => {
    const st = l.status === 'paye' ? `<span class="pill" style="background:#E2F2F0;color:#0A5F5B">Payé ${l.paid_at ? dt(l.paid_at) : ''}</span>` : l.status === 'expire' ? `<span class="pill" style="background:#EEF2F4;color:#45535F">Annulé ou expiré</span>` : `<span class="pill" style="background:#FCF1DC;color:#8A5300">En attente de paiement</span>`;
    return `<div class="row" style="align-items:flex-start;flex-wrap:wrap"><div><strong>${esc(l.kind)} · ${fmt(l.amount)}</strong> <span class="note">+ ${fmt(l.fee)} de frais · envoyé le ${dt(l.created_at)}</span>
      <div class="note">WhatsApp : ${esc(l.wa_status || '—')} ${l.wa_detail ? '· ' + esc(l.wa_detail) : ''}<br>E-mail : ${esc(l.mail_status || '—')}</div></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${st}${l.status === 'envoye' ? `<button class="sm" data-resend="${l.id}">Renvoyer</button>${l.url ? `<button class="sm" data-copy="${esc(l.url)}">Copier le lien</button>` : ''}<button class="sm" data-cancel="${l.id}">Annuler le lien</button>` : ''}</div></div>`;
  }).join('');
  const pays = b.pays.map((p) => `<tr><td class="num">${dt(p.paid_at)}</td><td>${esc(p.kind)}</td><td class="num r" style="font-weight:700">${fmt(p.amount)}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${pdfBtn(p.receipt, 'Reçu ' + p.receipt)}${p.invoice ? pdfBtn(p.invoice, 'Facture ' + p.invoice) : ''}</div></td></tr>`).join('');
  const credits = b.credits.map((c) => `<div class="row" style="flex-wrap:wrap"><div><strong>Avoir ${esc(c.number)} · ${fmt(c.amount)}</strong><div class="note">Établi le ${dt(c.created_at)}${c.refunded_at ? ' · remboursé le ' + dt(c.refunded_at) : ''}</div></div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${c.status === 'rembourse' ? '<span class="pill" style="background:#E2F2F0;color:#0A5F5B">Remboursé</span>' : `<span class="pill" style="background:#FDECEA;color:#A0281C">À rembourser</span><button class="sm" data-refunded="${c.id}">Marquer comme remboursé</button>`}${pdfBtn(c.number)}</div></div>`).join('');
  const journal = b.events.map((e) => `<div class="row" style="align-items:flex-start"><div class="note num" style="min-width:92px">${dt(e.at)}</div><div style="flex:1;font-size:14px"><strong>${{ creation: 'Création', modification: 'Modification', lien: 'Lien', paiement: 'Paiement', avoir: 'Avoir' }[e.kind] || esc(e.kind)}</strong> · ${esc(e.detail)}</div></div>`).join('');
  return `<button data-tab="resas" class="back">← Toutes les réservations</button>
  <div class="card" style="display:flex;flex-direction:column;gap:18px">
    <div class="head" style="margin:0"><div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${natFlag(b)}<h1 class="page disp">${esc(b.name)}</h1>${pill(b)}</div>
      <div class="muted num" style="margin-top:4px">${b.id} · ${esc(b.hotel)} · arrivée ${dayName(b.arrivee)} ${dmy(b.arrivee)} à ${hh(b.heure_arrivee)}, départ ${dayName(b.depart)} ${dmy(b.depart)} à ${hh(b.heure_depart)} · ${plural(b.nuits, 'nuit')} × ${fmt(b.prix_nuit)}</div>
      <div class="muted" style="margin-top:2px">${esc(b.whatsapp)} · ${esc(b.email)} · ${b.nationalite ? esc(b.nationalite) + ' · ' : ''}messages ${LANG_NAME[b.langue] || 'en français'}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button data-edit="${b.id}">Modifier</button><button class="pri" data-modal="${b.id}" ${b.reste <= 0 ? 'disabled' : ''}>Envoyer un lien</button></div></div>
    <div class="three"><div><div class="note" style="font-weight:600">Total du séjour</div><div class="disp num big-n">${fmt(b.total)}</div></div>
      <div><div class="note" style="font-weight:600;color:#0A5F5B">Payé${b.credited > 0 ? ' (net des avoirs)' : ''}</div><div class="disp num big-n" style="color:#0A5F5B">${fmt(b.paid)}</div></div>
      <div><div class="note" style="font-weight:600;color:${b.avoirDu > 0 ? '#A0281C' : '#8A5300'}">${b.avoirDu > 0 ? 'Trop payé' : 'Reste à payer'}</div><div class="disp num big-n" style="color:${b.avoirDu > 0 ? '#A0281C' : '#8A5300'}">${fmt(b.avoirDu > 0 ? b.avoirDu : b.reste)}</div></div></div>
    ${gauge(b, true)}
    ${b.avoirDu > 0 ? `<div class="bad"><div><strong>Avoir à faire : ${fmt(b.avoirDu)}.</strong> Le client a payé ${fmt(b.paid)}, le séjour coûte maintenant ${fmt(b.total)}.</div><button class="pri" data-credit="${b.id}">Établir l’avoir de ${fmt(b.avoirDu)}</button></div>` : ''}
    ${b.toRefund.length ? `<div class="bad"><div><strong>Remboursement à faire : ${fmt(b.toRefund.reduce((s, c) => s + Number(c.amount), 0))}.</strong> Faites-le dans Stripe (Paiements → le paiement du client → Rembourser), puis cliquez sur « Marquer comme remboursé ».</div></div>` : ''}
    ${b.reste <= 0 && b.avoirDu <= 0 && b.total > 0 && !b.toRefund.length ? `<div class="ok"><strong>Séjour soldé.</strong> Le reçu et la facture finale (PDF) sont partis par e-mail.</div>` : ''}
  </div>
  <h2 class="sec disp">Liens de paiement envoyés</h2><div class="card" style="padding:8px 20px">${links || '<p class="muted">Aucun lien envoyé. Cliquez sur « Envoyer un lien ».</p>'}</div>
  <h2 class="sec disp">Paiements, reçus et factures</h2><div class="card scroll" style="padding:6px 12px">${pays ? `<table class="t" style="min-width:620px"><thead><tr><th style="width:20%">Date</th><th style="width:18%">Paiement</th><th class="r" style="width:16%">Montant</th><th style="width:46%">Documents PDF</th></tr></thead><tbody>${pays}</tbody></table>` : '<p class="muted" style="margin:14px 8px">Aucun paiement pour l’instant.</p>'}</div>
  ${credits ? `<h2 class="sec disp">Avoirs</h2><div class="card" style="padding:8px 20px">${credits}</div>` : ''}
  <h2 class="sec disp">Journal de la réservation</h2><div class="card" style="padding:8px 20px">${journal || '<p class="muted">Rien pour l’instant.</p>'}</div>`;
}

function vActivite(m) {
  const allPays = m.d.payments;
  const t = today(), mo = t.slice(0, 7);
  const sum = (a) => a.reduce((s, p) => s + Number(p.amount), 0);
  const pend = m.bookings.filter((b) => b.pending);
  const lates = m.bookings.filter((b) => b.late);
  const owed = m.bookings.filter((b) => b.avoirDu > 0 || b.toRefund.length);
  const feed = allPays.slice().reverse().slice(0, 6).map((p) => { const b = m.bookings.find((x) => x.id === p.booking_id); return `<div class="row"><div><div style="font-weight:600">${b ? natFlag(b) : ''}${esc(b ? b.name : p.booking_id)}</div><div class="note">${dt(p.paid_at)} · ${esc(p.kind)}</div></div><div class="num" style="font-weight:700;color:#0A5F5B">${fmt(p.amount)}</div></div>`; }).join('');
  const kpi = (l, v, s, c = '#12263A') => `<div class="card kpi"><div class="l">${l}</div><div class="v disp num" style="color:${c}">${v}</div><div class="s">${s}</div></div>`;
  return `<h1 class="page disp">Activité</h1><p class="muted" style="margin:4px 0 18px">Paiements, acomptes en attente, retards et avoirs, en direct.</p>
  <div class="kpis">${kpi("Paiements aujourd'hui", fmt(sum(allPays.filter((p) => p.paid_at.slice(0, 10) === t))), new Date().toLocaleDateString('fr-FR'), '#0A5F5B')}
  ${kpi('Paiements du mois', fmt(sum(allPays.filter((p) => p.paid_at.slice(0, 7) === mo))), `${allPays.filter((p) => p.paid_at.slice(0, 7) === mo).length} paiement(s)`)}
  ${kpi('Liens en attente', fmt(pend.reduce((s, b) => s + Number(b.pending.amount), 0)), `${pend.length} lien(s) non payé(s)`, '#8A5300')}
  ${kpi('Restes à payer', fmt(m.bookings.reduce((s, b) => s + b.reste, 0)), `${lates.length} client(s) en retard`, lates.length ? '#A0281C' : '#12263A')}</div>
  <div class="cols"><div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 8px">Liens en attente</h2>${pend.map((b) => `<div class="row"><div><div style="font-weight:700">${esc(b.name)}</div><div class="note num" style="color:#8A5300">${fmt(b.pending.amount)} · envoyé le ${dt(b.pending.created_at)}</div></div><button class="sm" data-open="${b.id}">Voir</button></div>`).join('') || '<p class="muted">Aucun.</p>'}</div>
  <div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 8px">Retards et avoirs</h2>${lates.map((b) => `<div class="row"><div><div style="font-weight:700">${esc(b.name)}</div><div class="note num" style="color:#A0281C">Parti le ${dmy(b.depart)} · reste ${fmt(b.reste)}</div></div><button class="sm" data-open="${b.id}">Relancer</button></div>`).join('')}${owed.map((b) => `<div class="row"><div><div style="font-weight:700">${esc(b.name)}</div><div class="note num" style="color:#A0281C">${b.avoirDu > 0 ? 'Avoir à faire : ' + fmt(b.avoirDu) : 'À rembourser'}</div></div><button class="sm" data-open="${b.id}">Voir</button></div>`).join('') || (lates.length ? '' : '<p class="muted">Aucun.</p>')}</div>
  <div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 8px">Derniers paiements</h2>${feed || '<p class="muted">Aucun paiement.</p>'}</div></div>`;
}

function hotelFigures(m, hotel) {
  const bk = m.bookings.filter((b) => b.hotel === hotel);
  const pays = m.d.payments.filter((p) => bk.some((b) => b.id === p.booking_id));
  const credits = (m.d.credits || []).filter((c) => bk.some((b) => b.id === c.booking_id));
  const enc = r2(pays.reduce((s, p) => s + Number(p.amount), 0) - credits.reduce((s, c) => s + Number(c.amount), 0));
  const com = r2(pays.reduce((t, p) => t + stripeOf(p) - Number(p.fee || 0), 0)); // frais de carte à la charge de l'hôtel
  const vir = r2(m.d.virements.filter((v) => v.hotel === hotel).reduce((s, v) => s + Number(v.amount), 0));
  return { pays, credits, enc, com, vir, solde: r2(Math.max(0, enc - com - vir)), virs: m.d.virements.filter((v) => v.hotel === hotel) };
}

// Tous les documents (factures, reçus, avoirs), du plus récent au plus ancien.
function docRows(m, hotel) {
  const rows = [];
  m.d.payments.forEach((p) => {
    const b = m.bookings.find((x) => x.id === p.booking_id); if (!b || (hotel && b.hotel !== hotel)) return;
    if (p.invoice) rows.push({ at: p.paid_at, num: p.invoice, type: 'Facture finale', b, amt: b.total });
    rows.push({ at: p.paid_at, num: p.receipt, type: 'Reçu', b, amt: p.amount });
  });
  (m.d.credits || []).forEach((c) => {
    const b = m.bookings.find((x) => x.id === c.booking_id); if (!b || (hotel && b.hotel !== hotel)) return;
    rows.push({ at: c.created_at, num: c.number, type: 'Avoir', b, amt: -c.amount });
  });
  return rows.sort((a, z) => (a.at < z.at ? 1 : -1));
}
function docTable(rows, withHotel) {
  if (!rows.length) return '<p class="muted" style="margin:14px 8px">Aucun document pour l’instant. Ils apparaissent ici dès le premier paiement.</p>';
  return `<table class="t" style="min-width:${withHotel ? 820 : 640}px"><thead><tr><th>Numéro</th><th>Type</th><th>Client</th>${withHotel ? '<th>Hôtel</th>' : ''}<th>Date</th><th class="r">Montant</th><th></th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td style="font-weight:700">${esc(r.num)}</td><td>${r.type === 'Facture finale' ? '<strong>Facture finale</strong>' : r.type}</td><td>${natFlag(r.b)}${esc(r.b.name)}<div class="note">${r.b.id}</div></td>${withHotel ? `<td>${esc(r.b.hotel)}</td>` : ''}<td class="num">${dt(r.at)}</td><td class="num r" style="${r.amt < 0 ? 'color:#A0281C' : ''}">${r.amt < 0 ? '− ' + fmt(-r.amt) : fmt(r.amt)}</td><td class="r">${pdfBtn(r.num, 'Ouvrir le PDF')}</td></tr>`).join('')}</tbody></table>`;
}

function vChiffres(m) {
  const h = hotelFigures(m, S.form.hotel);
  const months = {};
  h.pays.forEach((p) => { const k = p.paid_at.slice(0, 7); months[k] = (months[k] || 0) + Number(p.amount); });
  const keys = Object.keys(months).sort().slice(-6);
  const mx = Math.max(1, ...keys.map((k) => months[k]));
  const chart = keys.length ? `<div class="chart">${keys.map((k) => `<div class="bar"><div class="num note" style="font-weight:700;color:#12263A">${fmt(months[k])}</div><div style="height:${Math.max(4, Math.round(months[k] / mx * 140))}px"></div><div class="note">${new Date(k + '-01').toLocaleDateString('fr-FR', { month: 'short' })}</div></div>`).join('')}</div>` : '<p class="muted">Aucun encaissement pour l’instant.</p>';
  const kpi = (l, v, s, c = '#12263A') => `<div class="card kpi"><div class="l">${l}</div><div class="v disp num" style="color:${c}">${v}</div><div class="s">${s}</div></div>`;
  return `<h1 class="page disp">Chiffres de l’hôtel</h1><p class="muted" style="margin:4px 0 18px">${esc(S.form.hotel)} : encaissé, solde dû par Rentanoo, virements, documents.</p>
  <div class="kpis">${kpi('Encaissé (net des avoirs)', fmt(h.enc), `${h.pays.length} paiement(s)`)}${kpi('Solde dû par Rentanoo', fmt(h.solde), 'Versé sous 30 jours, regroupé', '#0A5F5B')}${kpi('Virements reçus', fmt(h.vir), `${h.virs.length} virement(s)`)}${kpi('Frais de carte (Stripe)', fmt(h.com), 'Inclus dans les prix, déduits du versement', '#5B6B7A')}</div>
  <div class="cols"><div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 14px">Encaissé par mois</h2>${chart}</div>
  <div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 6px">Virements reçus</h2><p class="note" style="margin:0 0 6px">Sur votre compte en devises à Madagascar.</p>${h.virs.map((v) => `<div class="row"><span class="num">${dt(v.done_at)}</span><strong class="num">${fmt(v.amount)}</strong></div>`).join('') || '<p class="muted">Aucun virement pour l’instant.</p>'}</div></div>
  <h2 class="sec disp">Factures, reçus et avoirs</h2><div class="card scroll" style="padding:6px 12px">${docTable(docRows(m, S.form.hotel), false)}</div>`;
}

function vAdmin(m) {
  const hotels = [...new Set(m.bookings.map((b) => b.hotel))];
  const figs = hotels.map((h) => ({ h, ...hotelFigures(m, h), n: m.bookings.filter((b) => b.hotel === h).length }));
  const kpi = (l, v, s, c = '#12263A') => `<div class="card kpi"><div class="l">${l}</div><div class="v disp num" style="color:${c}">${v}</div><div class="s">${s}</div></div>`;
  return `<h1 class="page disp">Hôtels et virements</h1><p class="muted" style="margin:4px 0 18px">Le solde dû à chaque hôtel, tenu par le logiciel. Marquez le virement quand il est fait.</p>
  <div class="kpis">${kpi('À verser aux hôtels', fmt(figs.reduce((s, f) => s + f.solde, 0)), 'Virements regroupés, sous 30 jours')}${kpi('Frais de carte déduits', fmt(figs.reduce((t, f) => t + f.com, 0)), 'Rent and Pay ne prend rien : abonnement à part', '#0A5F5B')}${kpi('Hôtels', String(hotels.length), 'Chacun dans son espace isolé')}</div>
  <div class="card scroll" style="padding:6px 12px">${figs.length ? `<table class="t" style="min-width:720px"><thead><tr><th>Hôtel</th><th class="r">Encaissé</th><th class="r">Frais de carte</th><th class="r">Solde à verser</th><th>Dernier virement</th><th></th></tr></thead><tbody>
  ${figs.map((f) => `<tr><td style="font-weight:700">${esc(f.h)}<div class="note" style="font-weight:400">${f.n} réservation(s)</div></td><td class="num r">${fmt(f.enc)}</td><td class="num r">${fmt(f.com)}</td><td class="num r" style="font-weight:700;color:${f.solde > 0 ? '#12263A' : '#0A5F5B'}">${f.solde > 0 ? fmt(f.solde) : 'À jour'}</td><td class="num">${f.virs[0] ? dt(f.virs[0].done_at) : '—'}</td><td><button class="sm" data-vir="${esc(f.h)}" data-amt="${f.solde}" ${f.solde > 0 ? '' : 'disabled'}>Marquer le virement fait</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="margin:14px 8px">Aucun hôtel actif.</p>'}</div>`;
}

function vDocs(m) {
  const rows = docRows(m, null);
  return `<h1 class="page disp">Factures et documents</h1><p class="muted" style="margin:4px 0 18px">Tous les hôtels. Chaque document s’ouvre en PDF, prêt à imprimer ou à enregistrer. Le client a reçu le même PDF en pièce jointe de son e-mail.</p>
  <div class="kpis"><div class="card kpi"><div class="l">Factures finales</div><div class="v disp num">${rows.filter((r) => r.type === 'Facture finale').length}</div><div class="s">Une par séjour soldé</div></div><div class="card kpi"><div class="l">Reçus</div><div class="v disp num">${rows.filter((r) => r.type === 'Reçu').length}</div><div class="s">Un par paiement</div></div><div class="card kpi"><div class="l">Avoirs</div><div class="v disp num" style="color:#A0281C">${rows.filter((r) => r.type === 'Avoir').length}</div><div class="s">Après une modification de séjour</div></div></div>
  <div class="card scroll" style="padding:6px 12px">${docTable(rows, true)}</div>`;
}

function renderModal(m) {
  const el = $('#modal');
  if (!S.modal) { el.hidden = true; el.innerHTML = ''; el.dataset.for = ''; return; }
  const b = m.bookings.find((x) => x.id === S.modal.id);
  if (!b) { S.modal = null; el.hidden = true; return; }
  const sig = b.id + S.modal.kind + (S.modal.busy ? 1 : 0) + (S.modal.err || '') + b.reste;
  if (el.dataset.for === sig) return; // évite de réécrire pendant la saisie
  el.dataset.for = sig;
  const opts = [];
  if (b.paid === 0) opts.push(['acompte', 'Acompte', '40 % du séjour', r2(b.total * 0.4)]);
  opts.push(['reste', 'Reste à payer', b.paid > 0 ? 'Le solde du séjour' : 'La totalité du séjour', b.reste]);
  opts.push(['libre', 'Montant libre', 'Vous tapez le montant', null]);
  if (!opts.some((o) => o[0] === S.modal.kind)) S.modal.kind = opts[0][0];
  el.hidden = false;
  el.innerHTML = `<div class="card dialog" role="dialog" aria-modal="true" aria-label="Envoyer un lien de paiement">
    <div><h2 class="disp" style="margin:0;font-size:24px">${natFlag(b)}Envoyer un lien à ${esc(b.name)}</h2><div class="note num">Total ${fmt(b.total)} · payé ${fmt(b.paid)} · reste ${fmt(b.reste)}</div></div>
    <div role="radiogroup" aria-label="Montant" style="display:flex;flex-direction:column;gap:8px">${opts.map(([k, l, s, a]) => `<button class="opt" role="radio" aria-checked="${S.modal.kind === k}" data-kind="${k}"><span>${l}<small>${s}</small></span><span class="num">${a === null ? '' : fmt(a)}</span></button>`).join('')}</div>
    ${S.modal.kind === 'libre' ? `<label>Montant libre (€)<input id="libre" inputmode="decimal" placeholder="20" value="${esc(S.modal.libre || '')}"></label>` : ''}
    ${S.modal.err ? `<p class="err" role="alert">${esc(S.modal.err)}</p>` : ''}
    ${feeLine(S.modal.kind === 'libre' ? Number(String(S.modal.libre || '').replace(',', '.')) : (opts.find((o) => o[0] === S.modal.kind) || [])[3])}<div class="note">Le lien part <strong>${LANG_NAME[b.langue] || 'en français'}</strong> sur WhatsApp (${esc(b.whatsapp)}) et par e-mail (${esc(b.email)}).</div>
    <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap"><button data-close>Annuler</button><button class="pri" data-send ${S.modal.busy ? 'disabled' : ''}>${S.modal.busy ? 'Envoi en cours…' : 'Envoyer sur WhatsApp et par e-mail'}</button></div></div>`;
  if (S.modal.kind === 'libre') setTimeout(() => $('#libre')?.focus(), 0);
}

// ---------- données ----------
async function load(first = false) {
  if (!CODE) { S.err = 'Lien de démo incomplet : ouvrez le lien complet qui vous a été envoyé.'; render(); return; }
  try {
    const d = await api('list');
    const ids = new Set(d.payments.map((p) => p.id));
    if (S.seenPays && !first) {
      d.payments.filter((p) => !S.seenPays.has(p.id)).forEach((p) => {
        const b = d.bookings.find((x) => x.id === p.booking_id);
        toast(`Paiement reçu : ${fmt(p.amount)} de ${b ? b.prenom + ' ' + b.nom : p.booking_id}. Reçu ${p.receipt}${p.invoice ? ' et facture ' + p.invoice : ''} envoyés par e-mail (PDF) et WhatsApp.`, true);
      });
    }
    S.seenPays = ids; S.data = d; S.err = '';
  } catch (e) { if (first || !S.data) S.err = e.message; }
  const typing = S.screen === 'new' || S.screen === 'edit' || (S.modal && S.modal.kind === 'libre');
  if (!typing || first) render(); else if (S.modal) renderModal(model());
}
setInterval(() => { if (!document.hidden) load(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

async function openPdf(num, btn) {
  const w = window.open('', '_blank'); // ouvert tout de suite, sinon le navigateur bloque la fenêtre
  if (btn) btn.disabled = true;
  try {
    const r = await api('pdf', { number: num });
    const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    if (w) w.location.href = url; else location.href = url;
  } catch (err) { if (w) w.close(); toast(err.message); }
  if (btn) btn.disabled = false;
}

function editFrom(b) {
  const n = NAT.find((x) => x[0] === b.cc);
  return { hotel: b.hotel, prenom: b.prenom, nom: b.nom, whatsapp: b.whatsapp, email: b.email, nat: b.nationalite || (n ? n[1] : ''), pays: b.cc || '', nationalite: b.nationalite || '', langue: b.langue || 'fr', arrivee: b.arrivee, heure_arrivee: hh(b.heure_arrivee), depart: b.depart, heure_depart: hh(b.heure_depart), prix_nuit: String(b.prix_nuit) };
}

// ---------- actions ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.role) { S.role = t.dataset.role; localStorage.setItem('rp_role', S.role); S.screen = S.role === 'admin' ? 'admin' : 'resas'; S.modal = null; render(); return; }
  if (t.dataset.tab) { S.screen = t.dataset.tab; S.ferr = ''; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.open) { S.sel = t.dataset.open; S.screen = 'detail'; S.ferr = ''; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.edit) { const b = model().bookings.find((x) => x.id === t.dataset.edit); if (!b) return; S.sel = b.id; S.edit = editFrom(b); S.notify = true; S.ferr = ''; S.screen = 'edit'; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.lang) {
    const f = F(); f.langue = t.dataset.lang;
    document.querySelectorAll('[data-lang]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.lang === f.langue)));
    const nt = $('#notifytxt'); if (nt) nt.textContent = `Prévenir le client par e-mail (${LANG_NAME[f.langue]}) du nouveau total et du reste à payer`;
    return;
  }
  if (t.dataset.pdf) { openPdf(t.dataset.pdf, t); return; }
  if (t.dataset.modal) { const b = model().bookings.find((x) => x.id === t.dataset.modal); S.modal = { id: t.dataset.modal, kind: b && b.paid > 0 ? 'reste' : 'acompte', libre: '' }; renderModal(model()); return; }
  if (t.dataset.kind) { S.modal.kind = t.dataset.kind; S.modal.err = ''; renderModal(model()); return; }
  if (t.hasAttribute('data-close')) { S.modal = null; renderModal(model()); return; }
  if (t.hasAttribute('data-send')) {
    if (S.modal.kind === 'libre') S.modal.libre = $('#libre')?.value || '';
    S.modal.busy = true; S.modal.err = ''; renderModal(model());
    try {
      const r = await api('send', { booking_id: S.modal.id, kind: S.modal.kind, amount: S.modal.libre });
      S.modal = null; renderModal(model());
      toast(`Lien envoyé. WhatsApp : ${r.wa_status}${r.wa_status === 'échec' ? ' (' + r.wa_detail + ')' : ''} · E-mail : ${r.mail_status}.`);
      await load();
    } catch (err) { S.modal.busy = false; S.modal.err = err.message; renderModal(model()); }
    return;
  }
  if (t.dataset.resend) { t.disabled = true; try { const r = await api('resend', { link_id: t.dataset.resend }); toast(`Lien renvoyé. WhatsApp : ${r.wa_status} · E-mail : ${r.mail_status}.`); await load(); } catch (err) { toast(err.message); t.disabled = false; } return; }
  if (t.dataset.cancel) { if (!confirm('Annuler ce lien ? Le client ne pourra plus payer avec.')) return; t.disabled = true; try { await api('cancel_link', { link_id: t.dataset.cancel }); toast('Lien annulé.'); await load(); } catch (err) { toast(err.message); t.disabled = false; } return; }
  if (t.dataset.credit) {
    const b = model().bookings.find((x) => x.id === t.dataset.credit);
    if (!confirm(`Établir un avoir de ${fmt(b.avoirDu)} pour ${b.name} ? Il reçoit l’avoir en PDF par e-mail.`)) return;
    t.disabled = true;
    try { const r = await api('credit', { booking_id: b.id }); toast(`Avoir ${r.credit.number} de ${fmt(r.credit.amount)} établi. E-mail : ${r.mail}. Remboursez-le dans Stripe.`); await load(); } catch (err) { toast(err.message); t.disabled = false; }
    return;
  }
  if (t.dataset.refunded) { if (!confirm('Le remboursement a bien été fait dans Stripe ?')) return; t.disabled = true; try { await api('credit_done', { credit_id: t.dataset.refunded }); toast('Avoir marqué comme remboursé.'); await load(); } catch (err) { toast(err.message); t.disabled = false; } return; }
  if (t.dataset.copy) { try { await navigator.clipboard.writeText(t.dataset.copy); toast('Lien de paiement copié.'); } catch { prompt('Lien de paiement :', t.dataset.copy); } return; }
  if (t.dataset.vir) { if (!confirm(`Confirmer le virement de ${fmt(t.dataset.amt)} à ${t.dataset.vir} ?`)) return; try { await api('virement', { hotel: t.dataset.vir, amount: t.dataset.amt }); toast(`Virement de ${fmt(t.dataset.amt)} à ${t.dataset.vir} marqué comme fait.`); await load(); } catch (err) { toast(err.message); } return; }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'libre' && S.modal) { S.modal.libre = e.target.value; const w = document.querySelector('.dialog .feewrap'); if (w) w.outerHTML = feeLine(Number(String(e.target.value).replace(',', '.'))); return; }
  const k = e.target.dataset.f; if (!k) return;
  const f = F(); f[k] = e.target.value;
  if (k === 'hotel' && f === S.form) localStorage.setItem('rp_hotel', e.target.value);
  if (k === 'nat') {
    const n = findNat(e.target.value);
    f.pays = n ? n[0] : ''; f.nationalite = n ? n[1] : e.target.value.trim();
    if (n) { f.langue = n[2]; document.querySelectorAll('[data-lang]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.lang === f.langue))); }
    $('#natflag').textContent = n ? flag(n[0]) : '';
    $('#nathint').textContent = n ? `${n[1]} · messages ${LANG_NAME[n[2]]}` : 'Tapez la nationalité : la langue se choisit toute seule.';
    const nt = $('#notifytxt'); if (nt) nt.textContent = `Prévenir le client par e-mail (${LANG_NAME[f.langue]}) du nouveau total et du reste à payer`;
  }
  const b = S.screen === 'edit' ? model().bookings.find((x) => x.id === S.sel) : null;
  const c = $('#calc'); if (c) c.innerHTML = calcHTML(f, b);
});
document.addEventListener('change', (e) => { if (e.target.id === 'notify') S.notify = e.target.checked; });

const payload = (f) => ({ hotel: f.hotel, prenom: f.prenom, nom: f.nom, whatsapp: f.whatsapp, email: f.email, nationalite: f.nationalite || f.nat, pays: f.pays, langue: f.langue, arrivee: f.arrivee, heure_arrivee: f.heure_arrivee, depart: f.depart, heure_depart: f.heure_depart, prix_nuit: f.prix_nuit });

document.addEventListener('submit', async (e) => {
  if (!['fnew', 'fedit'].includes(e.target.id)) return;
  e.preventDefault();
  S.busy = true; S.ferr = ''; render();
  if (e.target.id === 'fedit') {
    try {
      const r = await api('update', { booking_id: S.sel, booking: payload(S.edit), notify: S.notify });
      S.busy = false; S.screen = 'detail';
      await load(true);
      if (r.unchanged) toast('Aucun changement.');
      else toast(`Réservation modifiée. Total ${fmt(r.total)} · ${r.avoir_du > 0 ? 'avoir à faire ' + fmt(r.avoir_du) : 'reste ' + fmt(r.reste)}${r.links_cancelled ? ' · ancien lien annulé' : ''}${r.mail ? ' · client prévenu (' + r.mail + ')' : ''}.`);
      window.scrollTo(0, 0);
    } catch (err) { S.busy = false; S.ferr = err.message; render(); }
    return;
  }
  try {
    const r = await api('create', { booking: payload(S.form) });
    S.form = { ...blankForm(), hotel: S.form.hotel };
    S.busy = false;
    if (S.data) S.data.bookings = [r.booking, ...S.data.bookings.filter((b) => b.id !== r.booking.id)];
    S.sel = r.booking.id; S.screen = 'detail'; render(); load();
    S.modal = { id: r.booking.id, kind: 'acompte', libre: '' }; renderModal(model());
    toast(`Réservation ${r.booking.id} créée. Choisissez le montant du lien à envoyer.`);
  } catch (err) { S.busy = false; S.ferr = err.message; render(); }
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.modal) { S.modal = null; renderModal(model()); } });

render();
load(true);
