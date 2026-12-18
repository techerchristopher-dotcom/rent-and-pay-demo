// Rent and Pay — démo fonctionnelle étape 1. Données réelles : fonction rp-api (Supabase Rentanoo).
const API = 'https://tbsgzykqcksmqxpimwry.supabase.co/functions/v1/rp-api';
const COMMISSION = 0.03;

(function keepCode() {
  const u = new URL(location.href);
  const k = u.searchParams.get('k');
  if (k) { localStorage.setItem('rp_code', k); }
})();
const CODE = localStorage.getItem('rp_code') || '';

const S = {
  role: localStorage.getItem('rp_role') || 'recep',
  screen: 'resas', sel: null, data: null, seenPays: null, err: '',
  form: { hotel: localStorage.getItem('rp_hotel') || 'Hôtel Lagon Bleu', prenom: '', nom: '', whatsapp: '', email: '', arrivee: '', depart: '', prix_nuit: '' },
  modal: null, busy: false,
};

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (n) => Math.round(Number(n) * 100) / 100;
const fmt = (n) => { const r = r2(n); return r.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 }) + ' €'; };
const dmy = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
const dt = (iso) => { const d = new Date(iso); return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
const today = () => new Date().toISOString().slice(0, 10);

async function api(action, extra = {}) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, code: CODE, ...extra }) });
  const j = await r.json().catch(() => ({ error: 'Réponse illisible' }));
  if (!r.ok || j.error) throw new Error(j.error || `Erreur ${r.status}`);
  return j;
}

let toastT;
function toast(msg, pay = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (pay ? ' pay' : ''); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, pay ? 9000 : 5000);
}

// ---------- calculs ----------
function model() {
  const d = S.data || { bookings: [], links: [], payments: [], virements: [] };
  const bookings = d.bookings.map((b) => {
    const pays = d.payments.filter((p) => p.booking_id === b.id);
    const links = d.links.filter((l) => l.booking_id === b.id);
    const paid = r2(pays.reduce((t, p) => t + Number(p.amount), 0));
    const total = Number(b.total);
    const reste = r2(Math.max(0, total - paid));
    const pending = links.filter((l) => l.status === 'envoye').slice(-1)[0] || null;
    const late = reste > 0 && b.depart < today();
    let st;
    if (reste <= 0) st = ['Soldé', '#E2F2F0', '#0A5F5B'];
    else if (late) st = ['En retard', '#FDECEA', '#A0281C'];
    else if (pending) st = ['Lien envoyé', '#FCF1DC', '#8A5300'];
    else if (paid > 0) st = ['Acompte reçu', '#E7EEFC', '#1E40AF'];
    else st = ['Aucun lien', '#EEF2F4', '#45535F'];
    const nuits = Math.round((Date.parse(b.depart) - Date.parse(b.arrivee)) / 86400000);
    return { ...b, name: `${b.prenom} ${b.nom}`, pays, links, paid, total, reste, pending, late, st, nuits, pct: Math.round((paid / total) * 100) };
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
    admin: [['admin', 'Hôtels et virements']],
  }[S.role];
  const cur = S.screen === 'detail' ? 'resas' : S.screen;
  $('#tabs').innerHTML = tabsDef.map(([k, l]) => `<button data-tab="${k}" aria-current="${cur === k ? 'page' : 'false'}">${l}</button>`).join('');
  const live = $('#live');
  if (S.data) { live.hidden = false; live.innerHTML = `<span class="dot"></span> Données en direct, mises à jour toutes les 4 secondes ${S.data.live ? '<span class="badge-live">Paiements réels</span>' : ''}`; }
  const m = model();
  const view = { resas: vResas, new: vNew, detail: vDetail, activite: vActivite, chiffres: vChiffres, admin: vAdmin }[S.screen] || vResas;
  $('#main').innerHTML = S.err ? `<div class="card"><p class="err">${esc(S.err)}</p></div>` : view(m);
  renderModal(m);
}

function pill(b) { return `<span class="pill" style="background:${b.st[1]};color:${b.st[2]}">${b.st[0]}</span>`; }
function gauge(b, big) { return `<div class="gauge${big ? ' big' : ''}"><div style="width:${b.pct}%"></div></div>`; }

function vResas(m) {
  const rows = m.bookings.map((b) => `<tr>
    <td><button class="lnk" data-open="${b.id}">${esc(b.name)}</button><div class="note">${b.id}</div></td>
    <td class="num">${dmy(b.arrivee)} → ${dmy(b.depart)}<div class="note">${b.nuits} nuit${b.nuits > 1 ? 's' : ''}</div></td>
    <td>${gauge(b)}<div class="note num" style="margin-top:6px">${fmt(b.paid)} payés</div></td>
    <td class="num r">${fmt(b.total)}</td><td class="num r" style="font-weight:700">${fmt(b.reste)}</td><td>${pill(b)}</td></tr>`).join('');
  return `<div class="head"><div><h1 class="page disp">Réservations</h1><p class="muted" style="margin:4px 0 0">Ce que chaque client a payé et ce qu’il reste à payer.</p></div><button class="pri" data-tab="new">Nouvelle réservation</button></div>
  <div class="card scroll" style="padding:6px 12px">${m.bookings.length ? `<table class="t" style="min-width:760px"><thead><tr><th style="width:25%">Client</th><th style="width:15%">Séjour</th><th style="width:24%">Payé</th><th class="r" style="width:11%">Total</th><th class="r" style="width:11%">Reste</th><th style="width:14%">Statut</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="muted" style="margin:16px 8px">Aucune réservation pour l’instant. Créez la première : le client recevra son lien de paiement sur WhatsApp et par e-mail.</p><div style="padding:0 8px 12px"><button class="pri" data-tab="new">Nouvelle réservation</button></div>`}</div>`;
}

function vNew() {
  const f = S.form;
  const n = f.arrivee && f.depart ? Math.round((Date.parse(f.depart) - Date.parse(f.arrivee)) / 86400000) : 0;
  const p = Number(String(f.prix_nuit).replace(',', '.'));
  const calc = n > 0 && p > 0 ? `${n} nuit${n > 1 ? 's' : ''} × ${fmt(p)} = <strong>${fmt(n * p)}</strong>` : 'Le total se calcule avec les dates et le prix de la nuitée.';
  const inp = (k, label, type = 'text', extra = '') => `<label>${label}<input data-f="${k}" type="${type}" value="${esc(f[k])}" ${extra}></label>`;
  return `<h1 class="page disp">Nouvelle réservation</h1><p class="muted" style="margin:4px 0 18px">L’e-mail est obligatoire : le client y reçoit son lien et un reçu à chaque paiement.</p>
  <form id="fnew" class="card grid-f" novalidate>
    ${inp('hotel', 'Hôtel')}${inp('prenom', 'Prénom', 'text', 'autocomplete="off"')}${inp('nom', 'Nom', 'text', 'autocomplete="off"')}
    ${inp('whatsapp', 'WhatsApp du client', 'tel', 'placeholder="+261 32 12 345 67"')}${inp('email', 'E-mail du client', 'email', 'placeholder="nom@domaine.com"')}
    ${inp('arrivee', 'Arrivée', 'date')}${inp('depart', 'Départ', 'date')}${inp('prix_nuit', 'Prix de la nuitée (€)', 'text', 'inputmode="decimal" placeholder="20"')}
    <div style="grid-column:1/-1" class="warn num" id="calc">${calc}</div>
    <p class="err" id="ferr" style="grid-column:1/-1" ${S.ferr ? '' : 'hidden'}>${esc(S.ferr || '')}</p>
    <div style="grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap"><button class="pri" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Création…' : 'Créer la réservation'}</button></div>
  </form>`;
}

function vDetail(m) {
  const b = m.bookings.find((x) => x.id === S.sel);
  if (!b) return `<p class="muted">Réservation introuvable.</p>`;
  const links = b.links.slice().reverse().map((l) => {
    const st = l.status === 'paye' ? `<span class="pill" style="background:#E2F2F0;color:#0A5F5B">Payé ${l.paid_at ? dt(l.paid_at) : ''}</span>` : l.status === 'expire' ? `<span class="pill" style="background:#EEF2F4;color:#45535F">Expiré</span>` : `<span class="pill" style="background:#FCF1DC;color:#8A5300">En attente de paiement</span>`;
    return `<div class="row" style="align-items:flex-start;flex-wrap:wrap"><div><strong>${esc(l.kind)} · ${fmt(l.amount)}</strong> <span class="note">+ ${fmt(l.fee)} de frais · envoyé le ${dt(l.created_at)}</span>
      <div class="note">WhatsApp : ${esc(l.wa_status || '—')} ${l.wa_detail ? '· ' + esc(l.wa_detail) : ''}<br>E-mail : ${esc(l.mail_status || '—')}</div></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${st}${l.status === 'envoye' ? `<button class="sm" data-resend="${l.id}">Renvoyer</button>${l.url ? `<button class="sm" data-copy="${esc(l.url)}">Copier le lien</button>` : ''}` : ''}</div></div>`;
  }).join('');
  const pays = b.pays.map((p) => `<tr><td class="num">${dt(p.paid_at)}</td><td>${esc(p.kind)}</td><td class="num r" style="font-weight:700">${fmt(p.amount)}</td><td>${p.receipt}${p.invoice ? ' · facture ' + p.invoice : ''}</td></tr>`).join('');
  return `<button data-tab="resas" style="border:0;background:none;padding:0 4px;color:#0B7A75;margin-bottom:10px">← Toutes les réservations</button>
  <div class="card" style="display:flex;flex-direction:column;gap:18px">
    <div class="head" style="margin:0"><div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h1 class="page disp">${esc(b.name)}</h1>${pill(b)}</div>
      <div class="muted num" style="margin-top:4px">${b.id} · ${esc(b.hotel)} · du ${dmy(b.arrivee)} au ${dmy(b.depart)} (${b.nuits} nuit${b.nuits > 1 ? 's' : ''} × ${fmt(b.prix_nuit)}) · ${esc(b.whatsapp)} · ${esc(b.email)}</div></div>
      <button class="pri" data-modal="${b.id}" ${b.reste <= 0 ? 'disabled' : ''}>Envoyer un lien</button></div>
    <div class="three"><div><div class="note" style="font-weight:600">Total du séjour</div><div class="disp num big-n">${fmt(b.total)}</div></div>
      <div><div class="note" style="font-weight:600;color:#0A5F5B">Payé</div><div class="disp num big-n" style="color:#0A5F5B">${fmt(b.paid)}</div></div>
      <div><div class="note" style="font-weight:600;color:#8A5300">Reste à payer</div><div class="disp num big-n" style="color:#8A5300">${fmt(b.reste)}</div></div></div>
    ${gauge(b, true)}
    ${b.reste <= 0 ? `<div class="ok"><strong>Séjour soldé.</strong> Le reçu et la facture finale sont partis par e-mail et WhatsApp.</div>` : ''}
  </div>
  <h2 class="sec disp">Liens de paiement envoyés</h2><div class="card" style="padding:8px 20px">${links || '<p class="muted">Aucun lien envoyé. Cliquez sur « Envoyer un lien ».</p>'}</div>
  <h2 class="sec disp">Historique des paiements</h2><div class="card scroll" style="padding:6px 12px">${pays ? `<table class="t" style="min-width:520px"><thead><tr><th style="width:24%">Date</th><th style="width:22%">Paiement</th><th class="r" style="width:20%">Montant</th><th style="width:34%">Reçu envoyé</th></tr></thead><tbody>${pays}</tbody></table>` : '<p class="muted" style="margin:14px 8px">Aucun paiement pour l’instant.</p>'}</div>`;
}

function vActivite(m) {
  const allPays = m.d.payments;
  const t = today(), mo = t.slice(0, 7);
  const sum = (a) => a.reduce((s, p) => s + Number(p.amount), 0);
  const pend = m.bookings.filter((b) => b.pending);
  const lates = m.bookings.filter((b) => b.late);
  const feed = allPays.slice().reverse().slice(0, 6).map((p) => { const b = m.bookings.find((x) => x.id === p.booking_id); return `<div class="row"><div><div style="font-weight:600">${esc(b ? b.name : p.booking_id)}</div><div class="note">${dt(p.paid_at)} · ${esc(p.kind)}</div></div><div class="num" style="font-weight:700;color:#0A5F5B">${fmt(p.amount)}</div></div>`; }).join('');
  const kpi = (l, v, s, c = '#12263A') => `<div class="card kpi"><div class="l">${l}</div><div class="v disp num" style="color:${c}">${v}</div><div class="s">${s}</div></div>`;
  return `<h1 class="page disp">Activité</h1><p class="muted" style="margin:4px 0 18px">Paiements, acomptes en attente et retards, en direct.</p>
  <div class="kpis">${kpi("Paiements aujourd'hui", fmt(sum(allPays.filter((p) => p.paid_at.slice(0, 10) === t))), new Date().toLocaleDateString('fr-FR'), '#0A5F5B')}
  ${kpi('Paiements du mois', fmt(sum(allPays.filter((p) => p.paid_at.slice(0, 7) === mo))), `${allPays.filter((p) => p.paid_at.slice(0, 7) === mo).length} paiement(s)`)}
  ${kpi('Liens en attente', fmt(pend.reduce((s, b) => s + Number(b.pending.amount), 0)), `${pend.length} lien(s) non payé(s)`, '#8A5300')}
  ${kpi('Restes à payer', fmt(m.bookings.reduce((s, b) => s + b.reste, 0)), `${lates.length} client(s) en retard`, lates.length ? '#A0281C' : '#12263A')}</div>
  <div class="cols"><div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 8px">Liens en attente</h2>${pend.map((b) => `<div class="row"><div><div style="font-weight:700">${esc(b.name)}</div><div class="note num" style="color:#8A5300">${fmt(b.pending.amount)} · envoyé le ${dt(b.pending.created_at)}</div></div><button class="sm" data-open="${b.id}">Voir</button></div>`).join('') || '<p class="muted">Aucun.</p>'}</div>
  <div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 8px">Clients en retard</h2>${lates.map((b) => `<div class="row"><div><div style="font-weight:700">${esc(b.name)}</div><div class="note num" style="color:#A0281C">Parti le ${dmy(b.depart)} · reste ${fmt(b.reste)}</div></div><button class="sm" data-open="${b.id}">Relancer</button></div>`).join('') || '<p class="muted">Aucun.</p>'}</div>
  <div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 8px">Derniers paiements</h2>${feed || '<p class="muted">Aucun paiement.</p>'}</div></div>`;
}

function hotelFigures(m, hotel) {
  const pays = m.d.payments.filter((p) => { const b = m.bookings.find((x) => x.id === p.booking_id); return b && b.hotel === hotel; });
  const enc = r2(pays.reduce((s, p) => s + Number(p.amount), 0));
  const com = r2(enc * COMMISSION);
  const vir = r2(m.d.virements.filter((v) => v.hotel === hotel).reduce((s, v) => s + Number(v.amount), 0));
  return { pays, enc, com, vir, solde: r2(Math.max(0, enc - com - vir)), virs: m.d.virements.filter((v) => v.hotel === hotel) };
}

function vChiffres(m) {
  const h = hotelFigures(m, S.form.hotel);
  const months = {};
  h.pays.forEach((p) => { const k = p.paid_at.slice(0, 7); months[k] = (months[k] || 0) + Number(p.amount); });
  const keys = Object.keys(months).sort().slice(-6);
  const mx = Math.max(1, ...keys.map((k) => months[k]));
  const chart = keys.length ? `<div class="chart">${keys.map((k) => `<div class="bar"><div class="num note" style="font-weight:700;color:#12263A">${fmt(months[k])}</div><div style="height:${Math.max(4, Math.round(months[k] / mx * 140))}px"></div><div class="note">${new Date(k + '-01').toLocaleDateString('fr-FR', { month: 'short' })}</div></div>`).join('')}</div>` : '<p class="muted">Aucun encaissement pour l’instant.</p>';
  const docs = h.pays.slice().reverse().flatMap((p) => { const b = m.bookings.find((x) => x.id === p.booking_id); const r = [`<tr><td style="font-weight:700">${p.receipt}</td><td>Reçu</td><td>${esc(b.name)}</td><td class="num">${dt(p.paid_at)}</td><td class="num r">${fmt(p.amount)}</td></tr>`]; if (p.invoice) r.unshift(`<tr><td style="font-weight:700">${p.invoice}</td><td>Facture finale</td><td>${esc(b.name)}</td><td class="num">${dt(p.paid_at)}</td><td class="num r">${fmt(b.total)}</td></tr>`); return r; }).join('');
  const kpi = (l, v, s, c = '#12263A') => `<div class="card kpi"><div class="l">${l}</div><div class="v disp num" style="color:${c}">${v}</div><div class="s">${s}</div></div>`;
  return `<h1 class="page disp">Chiffres de l’hôtel</h1><p class="muted" style="margin:4px 0 18px">${esc(S.form.hotel)} : encaissé, solde dû par Rentanoo, virements, documents.</p>
  <div class="kpis">${kpi('Encaissé', fmt(h.enc), `${h.pays.length} paiement(s)`)}${kpi('Solde dû par Rentanoo', fmt(h.solde), 'Versé sous 30 jours, regroupé', '#0A5F5B')}${kpi('Virements reçus', fmt(h.vir), `${h.virs.length} virement(s)`)}${kpi('Commission Rent and Pay', fmt(h.com), '3 % (exemple, à fixer)', '#5B6B7A')}</div>
  <div class="cols"><div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 14px">Encaissé par mois</h2>${chart}</div>
  <div class="card"><h2 class="disp" style="font-size:19px;margin:0 0 6px">Virements reçus</h2><p class="note" style="margin:0 0 6px">Sur votre compte en devises à Madagascar.</p>${h.virs.map((v) => `<div class="row"><span class="num">${dt(v.done_at)}</span><strong class="num">${fmt(v.amount)}</strong></div>`).join('') || '<p class="muted">Aucun virement pour l’instant.</p>'}</div></div>
  <h2 class="sec disp">Reçus et factures</h2><div class="card scroll" style="padding:6px 12px">${docs ? `<table class="t" style="min-width:560px"><thead><tr><th>Numéro</th><th>Type</th><th>Client</th><th>Date</th><th class="r">Montant</th></tr></thead><tbody>${docs}</tbody></table>` : '<p class="muted" style="margin:14px 8px">Aucun document.</p>'}</div>`;
}

function vAdmin(m) {
  const hotels = [...new Set(m.bookings.map((b) => b.hotel))];
  const figs = hotels.map((h) => ({ h, ...hotelFigures(m, h), n: m.bookings.filter((b) => b.hotel === h).length }));
  const kpi = (l, v, s, c = '#12263A') => `<div class="card kpi"><div class="l">${l}</div><div class="v disp num" style="color:${c}">${v}</div><div class="s">${s}</div></div>`;
  return `<h1 class="page disp">Hôtels et virements</h1><p class="muted" style="margin:4px 0 18px">Le solde dû à chaque hôtel, tenu par le logiciel. Marquez le virement quand il est fait.</p>
  <div class="kpis">${kpi('À verser aux hôtels', fmt(figs.reduce((s, f) => s + f.solde, 0)), 'Virements regroupés, sous 30 jours')}${kpi('Commissions', fmt(figs.reduce((s, f) => s + f.com, 0)), '3 % (exemple)', '#0A5F5B')}${kpi('Hôtels', String(hotels.length), 'Chacun dans son espace isolé')}</div>
  <div class="card scroll" style="padding:6px 12px">${figs.length ? `<table class="t" style="min-width:720px"><thead><tr><th>Hôtel</th><th class="r">Encaissé</th><th class="r">Commission</th><th class="r">Solde à verser</th><th>Dernier virement</th><th></th></tr></thead><tbody>
  ${figs.map((f) => `<tr><td style="font-weight:700">${esc(f.h)}<div class="note" style="font-weight:400">${f.n} réservation(s)</div></td><td class="num r">${fmt(f.enc)}</td><td class="num r">${fmt(f.com)}</td><td class="num r" style="font-weight:700;color:${f.solde > 0 ? '#12263A' : '#0A5F5B'}">${f.solde > 0 ? fmt(f.solde) : 'À jour'}</td><td class="num">${f.virs[0] ? dt(f.virs[0].done_at) : '—'}</td><td><button class="sm" data-vir="${esc(f.h)}" data-amt="${f.solde}" ${f.solde > 0 ? '' : 'disabled'}>Marquer le virement fait</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="margin:14px 8px">Aucun hôtel actif.</p>'}</div>`;
}

function renderModal(m) {
  const el = $('#modal');
  if (!S.modal) { el.hidden = true; el.innerHTML = ''; return; }
  const b = m.bookings.find((x) => x.id === S.modal.id);
  if (!b) { S.modal = null; el.hidden = true; return; }
  if (el.dataset.for === b.id + S.modal.kind + (S.modal.busy ? 1 : 0) + (S.modal.err || '')) return; // évite de réécrire pendant la saisie
  el.dataset.for = b.id + S.modal.kind + (S.modal.busy ? 1 : 0) + (S.modal.err || '');
  const opts = [];
  if (b.paid === 0) opts.push(['acompte', 'Acompte', '40 % du séjour', r2(b.total * 0.4)]);
  opts.push(['reste', 'Reste à payer', b.paid > 0 ? 'Le solde du séjour' : 'La totalité du séjour', b.reste]);
  opts.push(['libre', 'Montant libre', 'Vous tapez le montant', null]);
  if (!opts.some((o) => o[0] === S.modal.kind)) S.modal.kind = opts[0][0];
  el.hidden = false;
  el.innerHTML = `<div class="card dialog" role="dialog" aria-modal="true" aria-label="Envoyer un lien de paiement">
    <div><h2 class="disp" style="margin:0;font-size:24px">Envoyer un lien à ${esc(b.name)}</h2><div class="note num">Total ${fmt(b.total)} · payé ${fmt(b.paid)} · reste ${fmt(b.reste)}</div></div>
    <div role="radiogroup" aria-label="Montant" style="display:flex;flex-direction:column;gap:8px">${opts.map(([k, l, s, a]) => `<button class="opt" role="radio" aria-checked="${S.modal.kind === k}" data-kind="${k}"><span>${l}<small>${s}</small></span><span class="num">${a === null ? '' : fmt(a)}</span></button>`).join('')}</div>
    ${S.modal.kind === 'libre' ? `<label>Montant libre (€)<input id="libre" inputmode="decimal" placeholder="20" value="${esc(S.modal.libre || '')}"></label>` : ''}
    ${S.modal.err ? `<p class="err" role="alert">${esc(S.modal.err)}</p>` : ''}
    <div class="note">Le client paie en plus 3 % de frais de paiement. Le lien part sur WhatsApp (${esc(b.whatsapp)}) et par e-mail (${esc(b.email)}).</div>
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
        toast(`Paiement reçu : ${fmt(p.amount)} de ${b ? b.prenom + ' ' + b.nom : p.booking_id}. Reçu ${p.receipt} envoyé par e-mail et WhatsApp.`, true);
      });
    }
    S.seenPays = ids; S.data = d; S.err = '';
  } catch (e) { if (first || !S.data) S.err = e.message; }
  const typing = S.screen === 'new' || (S.modal && S.modal.kind === 'libre');
  if (!typing || first) render(); else if (S.modal) renderModal(model());
}
setInterval(() => { if (!document.hidden) load(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

// ---------- actions ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.role) { S.role = t.dataset.role; localStorage.setItem('rp_role', S.role); S.screen = S.role === 'admin' ? 'admin' : 'resas'; S.modal = null; render(); return; }
  if (t.dataset.tab) { S.screen = t.dataset.tab; S.ferr = ''; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.open) { S.sel = t.dataset.open; S.screen = 'detail'; render(); window.scrollTo(0, 0); return; }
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
  if (t.dataset.copy) { try { await navigator.clipboard.writeText(t.dataset.copy); toast('Lien de paiement copié.'); } catch { prompt('Lien de paiement :', t.dataset.copy); } return; }
  if (t.dataset.vir) { if (!confirm(`Confirmer le virement de ${fmt(t.dataset.amt)} à ${t.dataset.vir} ?`)) return; try { await api('virement', { hotel: t.dataset.vir, amount: t.dataset.amt }); toast(`Virement de ${fmt(t.dataset.amt)} à ${t.dataset.vir} marqué comme fait.`); await load(); } catch (err) { toast(err.message); } return; }
});

document.addEventListener('input', (e) => {
  const k = e.target.dataset.f;
  if (k) {
    S.form[k] = e.target.value;
    if (k === 'hotel') localStorage.setItem('rp_hotel', e.target.value);
    const f = S.form; const n = f.arrivee && f.depart ? Math.round((Date.parse(f.depart) - Date.parse(f.arrivee)) / 86400000) : 0; const p = Number(String(f.prix_nuit).replace(',', '.'));
    const c = $('#calc'); if (c) c.innerHTML = n > 0 && p > 0 ? `${n} nuit${n > 1 ? 's' : ''} × ${fmt(p)} = <strong>${fmt(n * p)}</strong>` : 'Le total se calcule avec les dates et le prix de la nuitée.';
  }
  if (e.target.id === 'libre' && S.modal) S.modal.libre = e.target.value;
});

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'fnew') return;
  e.preventDefault();
  S.busy = true; S.ferr = ''; render();
  try {
    const r = await api('create', { booking: S.form });
    S.form = { ...S.form, prenom: '', nom: '', whatsapp: '', email: '', arrivee: '', depart: '', prix_nuit: '' };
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
