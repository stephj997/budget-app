/**
 * default-rules.js — Regole di partenza, valide per chiunque (negozi e servizi italiani comuni).
 * Vengono copiate nel foglio "Regole" quando lo crei: da lì puoi modificarle, disattivarle
 * o aggiungerne di tue. L'elenco identico è in apps-script/Code.gs (DEFAULT_RULES).
 *
 * Campi: [ordine, testo, azione, categoria, sottocategoria, segno, nuova descrizione, note]
 * "testo": alternative separate da " | ", oppure /espressione regolare/.
 */
export const DEFAULT_RULES = [
  [100, 'to instant access savings | from instant access savings | to investment account | to pocket | from pocket', 'Escludi', '', '', '', '', 'Spostamenti tra conti Revolut'],
  [110, 'net interest paid | interessi creditori', 'Categorizza', 'Altre entrate', 'Interessi', 'Entrata', 'Interessi', ''],
  [120, 'stipendio', 'Categorizza', 'Stipendio', '', 'Entrata', '', ''],
  [130, 'cedole | dividend', 'Categorizza', 'Altre entrate', 'Dividendi e cedole', 'Entrata', '', ''],
  [140, 'imposta di bollo | commissione | canone mensile | plan fee', 'Categorizza', 'Servizi', 'Banca e commissioni', 'Uscita', '', ''],
  [150, 'plan termination refund', 'Categorizza', 'Altre entrate', 'Rimborsi', 'Entrata', '', ''],
  [200, 'esselunga | carrefour | /\\bcoop\\b/ | conad | lidl | /^pam\\b/ | eurospin | penny | /\\baldi\\b/ | iperal | naturasi | bennet | tigros | unes | il gigante', 'Categorizza', 'Spese per la casa', 'Spesa alimentare', 'Uscita', '', ''],
  [210, 'ikea | leroy merlin | tecnomat | kasanova | bricoman | brico center | /\\bobi\\b/ | maisons du monde | jysk | euronics | unieuro | mediaworld', 'Categorizza', 'Spese per la casa', 'Arredamento e casa', 'Uscita', '', ''],
  [220, 'enel energia | edison | octopus | a2a | iren | hera | sorgenia | eni plenitude | fastweb | /\\btim\\b.*fibra/ | condominio', 'Categorizza', 'Spese per la casa', 'Bollette', 'Uscita', '', ''],
  [230, 'vodafone | iliad | windtre | wind tre | kena mobile | ho. mobile | lycamobile | /^tim$/ | very mobile', 'Categorizza', 'Servizi', 'Telefono', 'Uscita', '', ''],
  [240, 'youtube | netflix | spotify | disney | prime video | amazon prime | icloud | apple.com | nintendo | steam | playstation | xbox | instant gaming | audible | chatgpt | openai', 'Categorizza', 'Servizi', 'Abbonamenti e app', 'Uscita', '', ''],
  [250, 'trenitalia | italo | trenord | atm - azienda | gruppo torinese | autostrade | telepass | satap | serravalle | brebemi | teem | free2move | share now | uber | free now | taxi | movesion | evway | ionity | be charge | enel x | ip italiana | tamoil | q8 | easypark | parcheggi | /\\bpedaggi/', 'Categorizza', 'Trasporti', '', 'Uscita', '', ''],
  [260, 'mcdonald | burger king | kfc | glovo | deliveroo | just eat | starbucks | piadineria | autogrill | poke | sushi | pizzeria | ristorante | trattoria | osteria | /\\bbar\\b/ | gelateri | caffe | caffè | /\\bcafe\\b/ | hot pot | kebab | kebap', 'Categorizza', 'Ristoranti', '', 'Uscita', '', ''],
  [270, 'amazon | zalando | zara | h&m | uniqlo | decathlon | nike | adidas | intimissimi | calzedonia | feltrinelli | mondadori | primark | sephora | douglas | vinted', 'Categorizza', 'Shopping', '', 'Uscita', '', ''],
  [280, 'booking.com | airbnb | trip.com | ctrip | ryanair | easyjet | wizz | ita airways | lufthansa | getyourguide | expedia | msc cruises | gotogate | hotel | /\\bvisas?\\b/', 'Categorizza', 'Viaggi', '', 'Uscita', '', ''],
  [290, 'farmacia | pharmacy | boots | ottica | grandvision | centro diagnostico | /\\bdott\\b/ | dentist | medic', 'Categorizza', 'Altro', 'Salute', 'Uscita', '', ''],
  [300, 'ticketone | ticketmaster | cinema | museum | museo | teatro | fondazione', 'Categorizza', 'Altro', 'Tempo libero', 'Uscita', '', ''],
  [310, 'f24 | agenzia delle entrate | pagopa | comune di', 'Categorizza', 'Altro', 'Tasse e multe', 'Uscita', '', ''],
  [320, 'poste italiane | spid', 'Categorizza', 'Servizi', 'Pratiche e spedizioni', 'Uscita', '', ''],
  [330, 'lavanderia | tintoria', 'Categorizza', 'Servizi', 'Lavanderia', 'Uscita', '', ''],
  [900, 'transfer from | payment from | top-up by | apple pay deposit | bonifico disposto da', 'Categorizza', 'Altre entrate', '', 'Entrata', '', 'Bonifici ricevuti: controlla se sono rimborsi'],
  [910, '/^(transfer )?to / | bonifico disposto a favore', 'Categorizza', 'Bonifici e trasferimenti', '', 'Uscita', '', ''],
];

export const RULE_FIELDS = ['ordine', 'testo', 'azione', 'categoria', 'sottocategoria', 'segno', 'descrizione', 'note'];
export const defaultRuleRecords = () => DEFAULT_RULES.map((r) => Object.fromEntries(RULE_FIELDS.map((k, i) => [k, r[i]])));
