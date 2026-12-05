/**
 * demo-data.js — Genera ~14 mesi di dati FINTI per provare l'app.
 * Usa un generatore casuale "con seme": i numeri sembrano casuali ma
 * sono sempre gli stessi a ogni caricamento.
 */
import { addMonths, dateInMonth, daysInMonth, thisMonth, todayISO, monthRange, newId } from './utils.js';
import { defaultRuleRecords } from './import/default-rules.js';

function rng(seed) { // mulberry32
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDemoData() {
  const r = rng(42);
  const between = (a, b) => Math.round((a + r() * (b - a)) * 100) / 100;
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const today = todayISO();
  const cur = thisMonth();
  const start = addMonths(cur, -13);
  const y = Number(cur.slice(0, 4));

  const Categorie = [
    ['Spesa', 'Spese per la casa', '#257de0'], ['Spesa', 'Ristoranti', '#f47230'], ['Spesa', 'Shopping', '#00b894'],
    ['Spesa', 'Viaggi', '#f2a600'], ['Spesa', 'Servizi', '#ee7fac'], ['Spesa', 'Bonifici e trasferimenti', '#008a17'],
    ['Spesa', 'Altro', '#6a4ce2'], ['Spesa', 'Trasporti', '#ec4647'], ['Entrata', 'Stipendio', '#257de0'], ['Entrata', 'Altre entrate', '#00b894'],
  ].map(([tipo, categoria, colore], i) => ({ id: newId(), tipo, categoria, sottocategoria: '', colore, ordine: i + 1 }));
  [['Spese per la casa', 'Affitto'], ['Spese per la casa', 'Spesa alimentare'], ['Servizi', 'Bollette'], ['Servizi', 'Abbonamenti']]
    .forEach(([categoria, sottocategoria]) => Categorie.push({ id: newId(), tipo: 'Spesa', categoria, sottocategoria, colore: '', ordine: '' }));

  const Conti = [
    { id: newId(), nome: 'Conto corrente', tipo: 'Liquidità', istituto: 'Banca principale', rendimento: 0, colore: '#257de0', attivo: 'Sì' },
    { id: newId(), nome: 'Conto online', tipo: 'Liquidità', istituto: 'Banca online', rendimento: 0, colore: '#f47230', attivo: 'Sì' },
    { id: newId(), nome: 'Conto deposito', tipo: 'Risparmio', istituto: 'Banca principale', rendimento: 2.5, colore: '#00b894', attivo: 'Sì' },
  ];

  const plan = (o) => ({ id: newId(), conto: 'Conto corrente', sottocategoria: '', giorno: '', dataFine: '', scenari: 'Tutti', attiva: 'Sì', note: '', ...o });
  const Pianificate = [
    plan({ descrizione: 'Stipendio', tipo: 'Entrata', categoria: 'Stipendio', importo: 2650, frequenza: 'Mensile', giorno: 27, dataInizio: `${start}-27` }),
    plan({ descrizione: 'Tredicesima', tipo: 'Entrata', categoria: 'Stipendio', importo: 2650, frequenza: 'Annuale', giorno: 15, dataInizio: `${y - 1}-12-15` }),
    plan({ descrizione: 'Aumento stipendio', tipo: 'Entrata', categoria: 'Stipendio', importo: 150, frequenza: 'Mensile', giorno: 27, dataInizio: `${y + 1}-04-27`, note: 'Ipotesi da confermare' }),
    plan({ descrizione: 'Affitto', tipo: 'Spesa', categoria: 'Spese per la casa', sottocategoria: 'Affitto', importo: 850, frequenza: 'Mensile', giorno: 1, dataInizio: `${start}-01` }),
    plan({ descrizione: 'Bolletta luce', tipo: 'Spesa', categoria: 'Servizi', sottocategoria: 'Bollette', importo: 70, frequenza: 'Bimestrale', giorno: 20, dataInizio: `${start}-20` }),
    plan({ descrizione: 'Internet casa', tipo: 'Spesa', categoria: 'Servizi', sottocategoria: 'Abbonamenti', importo: 27.9, frequenza: 'Mensile', giorno: 5, dataInizio: `${start}-05` }),
    plan({ descrizione: 'Palestra', tipo: 'Spesa', categoria: 'Servizi', sottocategoria: 'Abbonamenti', importo: 45, frequenza: 'Mensile', giorno: 10, dataInizio: `${start}-10`, conto: 'Conto online' }),
    plan({ descrizione: 'Assicurazione auto', tipo: 'Spesa', categoria: 'Altro', importo: 520, frequenza: 'Annuale', giorno: 12, dataInizio: `${y - 1}-03-12` }),
    plan({ descrizione: 'Viaggio in Giappone', tipo: 'Spesa', categoria: 'Viaggi', importo: 3500, frequenza: 'Una tantum', dataInizio: `${y + 1}-04-10`, scenari: 'Viaggio Giappone' }),
    plan({ descrizione: 'Anticipo auto', tipo: 'Spesa', categoria: 'Altro', importo: 5000, frequenza: 'Una tantum', dataInizio: `${y + 1}-03-01`, scenari: 'Auto nuova' }),
    plan({ descrizione: 'Rata auto', tipo: 'Spesa', categoria: 'Altro', importo: 280, frequenza: 'Mensile', giorno: 15, dataInizio: `${y + 1}-04-15`, dataFine: `${y + 5}-03-15`, scenari: 'Auto nuova' }),
  ];

  // ---- movimenti: scadenze pagate + spese variabili ----
  const Movimenti = [];
  const mov = (o) => Movimenti.push({ id: newId(), dataAddebito: '', sottocategoria: '', conto: 'Conto corrente', pianificataId: '', note: '', ...o });
  const step = { 'Mensile': 1, 'Bimestrale': 2, 'Annuale': 12 };
  const months = monthRange(start, cur);
  months.forEach((m) => {
    Pianificate.filter((p) => p.scenari === 'Tutti' && p.frequenza !== 'Una tantum').forEach((p) => {
      if (p.dataInizio.slice(0, 7) > m) return;
      const diff = (Number(m.slice(0, 4)) - Number(p.dataInizio.slice(0, 4))) * 12 + Number(m.slice(5)) - Number(p.dataInizio.slice(5, 7));
      if (diff % step[p.frequenza] !== 0) return;
      const data = dateInMonth(m, p.giorno);
      if (data > today) return;
      if (m === cur && p.descrizione === 'Internet casa') return; // una scadenza lasciata "da pagare" per la demo
      const importo = p.categoria === 'Servizi' && p.sottocategoria === 'Bollette' ? between(55, 95) : p.importo;
      mov({ data, descrizione: p.descrizione, tipo: p.tipo, categoria: p.categoria, sottocategoria: p.sottocategoria, importo, conto: p.conto, pianificataId: p.id });
    });
    const variabili = [
      ['Spese per la casa', 'Spesa alimentare', 6, 9, 25, 95, ['Esselunga', 'Carrefour', 'Mercato', 'Coop']],
      ['Ristoranti', '', 5, 10, 14, 65, ['Pizzeria', 'Sushi', 'Aperitivo', 'Trattoria', 'Bar colazione']],
      ['Shopping', '', 1, 5, 25, 160, ['Abbigliamento', 'Libri', 'Elettronica', 'Casa e arredo']],
      ['Viaggi', '', 0, 2, 80, 420, ['Treno', 'Weekend fuori', 'Hotel']],
      ['Bonifici e trasferimenti', '', 0, 2, 30, 200, ['Regalo', 'Quota cena', 'Rimborso amico']],
      ['Altro', '', 1, 3, 10, 60, ['Farmacia', 'Parrucchiere', 'Varie']],
    ];
    variabili.forEach(([categoria, sottocategoria, nMin, nMax, aMin, aMax, descr]) => {
      const n = nMin + Math.floor(r() * (nMax - nMin + 1));
      for (let i = 0; i < n; i++) {
        const data = dateInMonth(m, 1 + Math.floor(r() * 28));
        if (data > today) continue;
        mov({ data, descrizione: pick(descr), tipo: 'Spesa', categoria, sottocategoria, importo: between(aMin, aMax), conto: r() < 0.35 ? 'Conto online' : 'Conto corrente' });
      }
    });
    if (r() < 0.25 && `${m}-15` <= today) mov({ data: `${m}-15`, descrizione: 'Rimborso spese', tipo: 'Entrata', categoria: 'Altre entrate', importo: between(40, 200) });
  });
  Movimenti.sort((a, b) => a.data.localeCompare(b.data));

  // ---- saldi rilevati: uno all'inizio e uno a fine di ogni mese ----
  const Saldi = [];
  const bal = { 'Conto corrente': 3200, 'Conto online': 600, 'Conto deposito': 12000 };
  const first = `${addMonths(start, -1)}-28`;
  Object.entries(bal).forEach(([conto, saldo]) => Saldi.push({ id: newId(), data: first, conto, saldo, note: 'Saldo iniziale' }));
  months.forEach((m, i) => {
    Movimenti.filter((x) => x.data.startsWith(m)).forEach((x) => { bal[x.conto] += x.tipo === 'Entrata' ? x.importo : -x.importo; });
    bal['Conto deposito'] *= 1 + 0.025 / 12;
    // ogni mese sposti 300 € sul deposito e ricarichi il conto online (giroconti non registrati)
    bal['Conto corrente'] -= 300; bal['Conto deposito'] += 300;
    const ricarica = Math.max(0, 800 - bal['Conto online']); bal['Conto online'] += ricarica; bal['Conto corrente'] -= ricarica;
    if (m !== cur) { // saldo rilevato a fine di ogni mese chiuso
      Object.entries(bal).forEach(([conto, saldo]) => Saldi.push({ id: newId(), data: `${m}-${daysInMonth(m)}`, conto, saldo: Math.round(saldo * 100) / 100, note: '' }));
    }
  });

  const Budget = [
    ['Spese per la casa', 1250], ['Ristoranti', 250], ['Shopping', 200], ['Viaggi', 150],
    ['Servizi', 160], ['Bonifici e trasferimenti', 100], ['Altro', 120],
  ].map(([categoria, importo]) => ({ id: newId(), categoria, importo, dal: `${start}-01`, al: '', scenari: 'Tutti' }));

  const Scenari = [
    { id: newId(), nome: 'Base', descrizione: 'Solo le voci comuni a tutti', orizzonte: 24, includiBudget: 'Sì', colore: '#257de0', principale: 'Sì' },
    { id: newId(), nome: 'Viaggio Giappone', descrizione: 'Base + viaggio ad aprile', orizzonte: 24, includiBudget: 'Sì', colore: '#f47230', principale: 'No' },
    { id: newId(), nome: 'Auto nuova', descrizione: 'Base + anticipo e rata auto', orizzonte: 60, includiBudget: 'Sì', colore: '#00b894', principale: 'No' },
  ];

  const Obiettivi = [
    { id: newId(), nome: 'Fondo emergenza', importo: 15000, accantonato: 12500, dataObiettivo: `${y + 1}-12-31`, colore: '#257de0', note: '6 mesi di spese' },
    { id: newId(), nome: 'Viaggio in Giappone', importo: 3500, accantonato: 1200, dataObiettivo: `${y + 1}-04-01`, colore: '#f2a600', note: '' },
  ];

  const Regole = defaultRuleRecords().map((r) => ({ id: newId(), ...r, conto: '', attiva: 'Sì' }));
  return { Movimenti, Pianificate, Budget, Categorie, Conti, Saldi, Scenari, Obiettivi, Regole, Impostazioni: [{ chiave: 'Valuta', valore: 'EUR' }] };
}
