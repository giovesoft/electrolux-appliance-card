// Electrolux appliance card for Home Assistant - washer, washer-dryer, tumble dryer, dishwasher, oven, hob, hood, fridge freezer,
// air conditioner, air purifier, dehumidifier and robot vacuum via Home Assistant's built-in Electrolux integration (https://www.home-assistant.io/integrations/electrolux/).
// Based on an appliance card by My Media Build (https://mymediabuild.uk), MIT licence.
//
//   type: custom:electrolux-appliance-card   the machine, with a progress ring round the door, the time on its display,
//   appliance: washer                        the programme, temperature/spin and the end time. Start, Pause, Resume and
//                                            Stop appear when Remote Control is enabled and the machine will take them.
//                                            Programme, temperature and spin can be picked from the card before starting.
//   appliance: vacuum                        the robot seen from above in front of its dock, with a battery ring round it,
//                                            Start / Resume, Pause, Stop, Dock, a suction menu and the rooms to clean.
//   appliance: dishwasher | oven | hob | hood | fridge | air_conditioner | air_purifier | dehumidifier
//                                            the appliance drawn with its live state, its controls and its menus
//
// The card finds the machine's entities itself through the Electrolux integration (by device and translation key),
// so it works whatever language Home Assistant is set to.
//
// Options:
//   appliance: washer | dryer | dishwasher | oven | hob | hood | fridge | air_conditioner | air_purifier | dehumidifier | vacuum
//                                         default washer (a washer-dryer counts as a washer; as a dryer when there's no dryer)
//   device: 1a2b3c...                     optional: the appliance's device id (the editor's Appliance menu sets it);
//                                         without it the first Electrolux appliance of that type is used
//   entity: sensor.washing_machine_appliance_state
//                                         older alternative to device: any entity of the machine
//   design: auto | round | triangle       robot vacuum only: auto (default) = triangle for a Pure i9 / Pure i8, else round
//   cavity: auto | upper | bottom         oven with two cavities only: which one to show (default: the first)
//   name: Washer                          card title
//   colour: "#4fb3ff"                     accent colour
//   max_width: 380px
//   finish: white | graphite | black      colour of the built-in machines (default white; a Pure i9 is dark copper)
//   images: /local/myimg/                 optional: your own washer.svg, dryer.svg and laundry-drum.webp
//   language: auto | en | de | it         default auto = Home Assistant's language
//   selects: true | false                 default true: programme / temperature / spin pickers when the machine is ready,
//                                         suction and rooms menus for a robot vacuum
//
// The file, section by section:
//   1. CORE         constants, helpers, words, shared drawings, finding the entities, the look
//   2. APPLIANCE    the base class every appliance type extends, with what they share
//   3. CARE         washers, dryers and dishwashers (they share Cycle)
//   4. TASTE        ovens, hobs, hoods and fridge freezers
//   5. WELLBEING    air conditioners, air purifiers, dehumidifiers and robot vacuums
//   6. THE CARD     the list of appliance types, the card and its editor
//   7. START        the built-in drum picture, then the card and editor are registered


// =====================================================================================================================
// 1. CORE
// =====================================================================================================================

// ==== Shared constants ====
const VERSION = "1.4.14";
const CARD_TAG = "electrolux-appliance-card";
const ACTIVE = ["running", "paused", "delayed_start"];           // a cycle is under way
const RC_OK = ["enabled", "not_safety_relevant_enabled"];        // what hood and hob commands accept
const DISH_PHASES = ["mainwash", "hotrinse", "coldrinse", "extrarinse", "ado_drying"];
const WAIT_MS = 30000;   // how long a sent choice shows as waiting for the appliance
const OPT_MS = 120000;   // how long a sent value is shown before the appliance confirms it (some take a minute)

// ==== Small helpers: words, numbers, times, HTML ====
const nice = v => String(v).replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// for url('...') inside a style attribute: percent-encode characters that could end the CSS url
const cssUrl = s => esc(String(s).replace(/['"()\\\s]/g, c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")));
// a duration sensor's state in seconds, whatever unit the user picked for it (the integration suggests hours)
const UNIT_S = { s: 1, min: 60, h: 3600, d: 86400 };
const toSeconds = st => {
  const v = parseFloat(st?.state);
  return isNaN(v) ? NaN : v * (UNIT_S[st.attributes?.unit_of_measurement] ?? 3600);
};
const fmt = s => { s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
// a time in Home Assistant's language and its 12/24-hour setting (Profile → Time format)
const hhmm = (d, h) => { const tf = h?.locale?.time_format, o = { hour: "2-digit", minute: "2-digit" };
  if (tf === "12" || tf === "24") o.hour12 = tf === "12";
  try { return d.toLocaleTimeString(tf === "system" ? [] : (h?.locale?.language || h?.language || []), o); } catch (e) { return d.toLocaleTimeString([], o); } };
// the colour of white light at a colour temperature, for the hood's beam
const kelvinRGB = k => { const t = k / 100;
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332), g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755),
    b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return `rgb(${[r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`; };
const pad2 = n => String(n).padStart(2, "0");
const hm = s => { s = Math.max(0, Math.ceil(s / 60)); return `${Math.floor(s / 60)}:${pad2(s % 60)}`; };   // 1:25, minutes rounded up
const minus = s => String(s).replace(/^-/, "−");
const num1 = v => +(+v).toFixed(1);
const tfmt = (v, unit) => isNaN(v) || v === null || v === "" ? "—" : `${minus(num1(v))}${unit ? " " + unit : ""}`;
const deg = v => isNaN(v) || v === null ? "--" : `${minus(Math.round(v))}°`;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ==== Optimistic updates: a sent value shown at once ====
// What a command will change, worked out from the service and checked against what the entity says it accepts (its
// options, modes, min and max): { state } and/or { attrs }, or null when the card can't tell. A cycle's buttons
// (Start, Pause ...) are left out: what they do shows on another entity, and the appliance may refuse it.
// The card shows the value until the appliance reports it, the command fails, or OPT_MS pass.
const within = (v, lo, hi) => typeof v === "number" && isFinite(v) && !(v < +lo) && !(v > +hi);
const PREDICT = {
  "fan.turn_on": () => ({ state: "on" }), "fan.turn_off": () => ({ state: "off" }),
  "humidifier.turn_on": () => ({ state: "on" }), "humidifier.turn_off": () => ({ state: "off" }),
  "climate.turn_off": () => ({ state: "off" }),          // turn_on goes back to a mode the card can't know
  "light.toggle": (s) => ({ on: { state: "off" }, off: { state: "on" } })[s.state] || null,
  "switch.toggle": (s) => ({ on: { state: "off" }, off: { state: "on" } })[s.state] || null,
  "fan.set_preset_mode": (s, a, d) => a.preset_modes?.includes(d.preset_mode) ? { attrs: { preset_mode: d.preset_mode } } : null,
  "fan.set_percentage": (s, a, d) => within(d.percentage, 1, 100) ? { attrs: { percentage: d.percentage } } : null,
  "climate.set_temperature": (s, a, d) => within(d.temperature, a.min_temp, a.max_temp) ? { attrs: { temperature: d.temperature } } : null,
  "climate.set_hvac_mode": (s, a, d) => a.hvac_modes?.includes(d.hvac_mode) ? { state: d.hvac_mode } : null,
  "climate.set_fan_mode": (s, a, d) => a.fan_modes?.includes(d.fan_mode) ? { attrs: { fan_mode: d.fan_mode } } : null,
  "humidifier.set_humidity": (s, a, d) => within(d.humidity, a.min_humidity, a.max_humidity) ? { attrs: { humidity: d.humidity } } : null,
  "humidifier.set_mode": (s, a, d) => a.available_modes?.includes(d.mode) ? { attrs: { mode: d.mode } } : null,
  "vacuum.set_fan_speed": (s, a, d) => a.fan_speed_list?.includes(d.fan_speed) ? { attrs: { fan_speed: d.fan_speed } } : null,
  "select.select_option": (s, a, d) => a.options?.includes(d.option) ? { state: d.option } : null,
  "number.set_value": (s, a, d) => within(d.value, a.min, a.max) ? { state: String(d.value) } : null,
};
const predict = (domain, service, s, data) => (s && s.state !== "unavailable" && PREDICT[`${domain}.${service}`]?.(s, s.attributes || {}, data)) || null;
// the appliance reported what was sent (numbers loosely: the speed in percent comes back rounded to its steps)
const sameValue = (x, y, tol) => String(x) === String(y) || Math.abs(parseFloat(x) - parseFloat(y)) <= tol;
const confirmed = (s, p) => (p.state == null || sameValue(s.state, p.state, .01)) && Object.entries(p.attrs || {}).every(([k, v]) =>
  sameValue(s.attributes?.[k], v, k === "percentage" ? (s.attributes.percentage_step || 1) / 2 + .01 : .01));

// ==== Words: the card's own labels in English, German and Italian ====
// Fallback labels, used when the card's language is forced (with language: auto the card uses Home Assistant's own translations).
const LABELS = {
  en: {
    status: { alarm: "Error", delayed_start: "Delayed start", end_of_cycle: "Finished", idle: "On", off: "Off", paused: "Paused",
              ready_to_start: "Ready", running: "Running" },
    phase: { ado_drying: "Drying", anticrease: "Anti-crease", coldrinse: "Rinse", cool: "Cooldown", drain: "Draining", dry: "Drying",
             drying: "Drying", extrarinse: "Rinse", hotrinse: "Rinse", mainwash: "Washing", prewash: "Pre-wash", rinse: "Rinse",
             spin: "Spin", steam: "Steam", wash: "Washing" },
    vstate: { cleaning: "Cleaning", paused: "Paused", returning: "Returning to dock", docked: "Docked", idle: "Idle", error: "Error" },
    fan: { silent: "Silent", smart: "Smart", power: "Power", quiet: "Quiet", energy_saving: "Energy saving", standard: "Standard",
           powerful: "Powerful", max_power: "Max power", max: "Max" },
    hvac: { off: "Off", heat: "Heat", cool: "Cool", auto: "Auto", dry: "Dry", fan_only: "Fan only", heat_cool: "Heat/Cool" },
    acfan: { auto: "Auto", low: "Low", medium: "Medium", high: "High", quiet: "Quiet", turbo: "Turbo" },
    dhmode: { AUTO: "Auto", CONTINUOUS: "Continuous", DRY: "Laundry", QUIET: "Quiet", SMART: "Smart", OFF: "Off" },
    pmode: { manual: "Manual", quiet: "Quiet", auto: "Auto", smart: "Smart" },
    hfan: { off: "Off", breeze: "Breeze", low: "Low", medium: "Medium", high: "High", boost: "Boost" },
    hstate: { auto: "Auto", manual: "Manual" },
    filter: { good: "Good", buy: "Buy a new one", change: "Change", clean: "Clean" },
    rc: { enabled: "Enabled", disabled: "Disabled", not_safety_relevant_enabled: "Partly enabled", temporary_locked: "Temporarily locked" },
  },
  de: {
    status: { alarm: "Fehler", delayed_start: "Startvorwahl", end_of_cycle: "Fertig", idle: "An", off: "Aus", paused: "Pausiert",
              ready_to_start: "Bereit", running: "Läuft" },
    phase: { ado_drying: "Trocknen", anticrease: "Knitterschutz", coldrinse: "Spülen", cool: "Abkühlen", drain: "Abpumpen", dry: "Trocknen",
             drying: "Trocknen", extrarinse: "Spülen", hotrinse: "Spülen", mainwash: "Hauptwäsche", prewash: "Vorwäsche", rinse: "Spülen",
             spin: "Schleudern", steam: "Dampf", wash: "Waschen" },
    vstate: { cleaning: "Reinigt", paused: "Pausiert", returning: "Fährt zur Station", docked: "In der Station", idle: "Bereit", error: "Fehler" },
    fan: { silent: "Leise", smart: "Smart", power: "Power", quiet: "Leise", energy_saving: "Energiesparend", standard: "Standard",
           powerful: "Stark", max_power: "Maximale Leistung", max: "Max" },
    hvac: { off: "Aus", heat: "Heizen", cool: "Kühlen", auto: "Auto", dry: "Entfeuchten", fan_only: "Nur Lüfter", heat_cool: "Heizen/Kühlen" },
    acfan: { auto: "Auto", low: "Niedrig", medium: "Mittel", high: "Hoch", quiet: "Leise", turbo: "Turbo" },
    dhmode: { AUTO: "Auto", CONTINUOUS: "Dauerbetrieb", DRY: "Wäsche", QUIET: "Leise", SMART: "Smart", OFF: "Aus" },
    pmode: { manual: "Manuell", quiet: "Leise", auto: "Auto", smart: "Smart" },
    hfan: { off: "Aus", breeze: "Brise", low: "Niedrig", medium: "Mittel", high: "Hoch", boost: "Boost" },
    hstate: { auto: "Auto", manual: "Manuell" },
    filter: { good: "Gut", buy: "Neuen kaufen", change: "Wechseln", clean: "Reinigen" },
    rc: { enabled: "Aktiviert", disabled: "Deaktiviert", not_safety_relevant_enabled: "Teilweise aktiviert", temporary_locked: "Vorübergehend gesperrt" },
  },
  it: {
    status: { alarm: "Errore", delayed_start: "Partenza ritardata", end_of_cycle: "Finito", idle: "Acceso", off: "Spento", paused: "In pausa",
              ready_to_start: "Pronto", running: "In funzione" },
    phase: { ado_drying: "Asciugatura", anticrease: "Antipiega", coldrinse: "Risciacquo", cool: "Raffreddamento", drain: "Scarico",
             dry: "Asciugatura", drying: "Asciugatura", extrarinse: "Risciacquo", hotrinse: "Risciacquo", mainwash: "Lavaggio",
             prewash: "Prelavaggio", rinse: "Risciacquo", spin: "Centrifuga", steam: "Vapore", wash: "Lavaggio" },
    vstate: { cleaning: "In pulizia", paused: "In pausa", returning: "Rientro alla base", docked: "Alla base", idle: "Inattivo", error: "Errore" },
    fan: { silent: "Silenzioso", smart: "Smart", power: "Power", quiet: "Silenzioso", energy_saving: "Risparmio energetico", standard: "Standard",
           powerful: "Potente", max_power: "Massima potenza", max: "Max" },
    hvac: { off: "Spento", heat: "Caldo", cool: "Freddo", auto: "Auto", dry: "Deumidifica", fan_only: "Solo ventola", heat_cool: "Caldo/Freddo" },
    acfan: { auto: "Auto", low: "Bassa", medium: "Media", high: "Alta", quiet: "Silenziosa", turbo: "Turbo" },
    dhmode: { AUTO: "Auto", CONTINUOUS: "Continuo", DRY: "Bucato", QUIET: "Silenzioso", SMART: "Smart", OFF: "Spento" },
    pmode: { manual: "Manuale", quiet: "Silenzioso", auto: "Auto", smart: "Smart" },
    hfan: { off: "Spenta", breeze: "Brezza", low: "Bassa", medium: "Media", high: "Alta", boost: "Boost" },
    hstate: { auto: "Auto", manual: "Manuale" },
    filter: { good: "Buono", buy: "Da acquistare", change: "Da cambiare", clean: "Da pulire" },
    rc: { enabled: "Attivo", disabled: "Disattivato", not_safety_relevant_enabled: "Parzialmente attivo", temporary_locked: "Bloccato temporaneamente" },
  },
};
const TEXT = {
  en: { washer: "Washer", dryer: "Dryer", vacuum: "Robot vacuum", clean: "Clean", home: "Dock", suction: "Suction",
        battery: "Battery", charging: "Charging", start: "Start", pause: "Pause", resume: "Resume", stop: "Stop", cancel: "Cancel", yes: "Yes",
        programme: "Programme", temp: "Temperature", spin: "Spin", tempSpin: "Temp · Spin", ends: "Ends", starts: "Starts", status: "Status",
        door: "Door", open: "Open", closed: "Closed", locked: "Locked", end: "End", ready: "Ready", finished: "Finished", offline: "Offline", online: "Connected",
        remote: "Remote control", remoteOff: "Remote control is off: enable it on the machine to control it from here", rpm: "rpm", cold: "Cold",
        askStop: n => `Stop the ${n.toLowerCase()}? This cancels the current cycle.`,
        noCtl: "Couldn't find that control for this machine in Home Assistant.", sendErr: "Couldn't send that: ",
        sent: "Showing what you sent: waiting for the appliance to confirm it", noConfirm: "The appliance hasn't confirmed the change: showing what it last reported.",
        doorOpen: "Door open", doorClosed: "Door closed", doorLocked: "Door locked (cycle running)", doorUnlocked: "Door unlocked" ,
        dishwasher: "Dishwasher", oven: "Oven", hob: "Hob", hood: "Hood", fridge: "Fridge freezer", air_conditioner: "Air conditioner",
        air_purifier: "Air purifier", dehumidifier: "Dehumidifier", door2: "Door", light: "Light", on: "On", off: "Off", turnOn: "Turn on", turnOff: "Turn off",
        childLock: "Child lock", fanOff: "Fan off", fan: "Fan", hoodFan: "Hood fan", hoodMode: "Hood mode", zones: "Zones in use",
        residual: "Residual heat", zone: "Zone", none: "None", target: "Target", room: "Room", mode: "Mode", speed: "Speed",
        humidity: "Humidity", fridgeC: "Fridge", freezer: "Freezer", extra: "Extra cavity", filters: "Filters", water: "Water", air: "Air",
        doors: "Doors", allClosed: "Closed", isOpen: n => `${n}: door open`, probe: "Probe", time: "Time", charcoal: "Charcoal filter", no: "No",
        short: { fridge: "Fridge", freezer: "Freezer", extracavity: "Extra", icemaker: "Ice" }, ice: "Ice maker", area: "Room", askRooms: "Rooms to clean", cleanRooms: n => n === 1 ? "Clean 1 room" : `Clean ${n} rooms`,
        quality: { good: "Good air", fair: "Fair air", poor: "Poor air" }, },
  de: { washer: "Waschmaschine", dryer: "Trockner", vacuum: "Saugroboter", clean: "Reinigen", home: "Zur Station", suction: "Saugstufe",
        battery: "Akku", charging: "Lädt", start: "Start", pause: "Pause", resume: "Fortsetzen", stop: "Stopp", cancel: "Abbrechen", yes: "Ja",
        programme: "Programm", temp: "Temperatur", spin: "Schleudern", tempSpin: "Temp. · Schleudern", ends: "Ende um", starts: "Start um",
        status: "Status", door: "Tür", open: "Offen", closed: "Geschlossen", locked: "Verriegelt", end: "Ende", ready: "Bereit", finished: "Fertig",
        offline: "Offline", online: "Verbunden", remote: "Fernsteuerung", remoteOff: "Fernsteuerung ist aus: am Gerät einschalten, um es hier zu bedienen",
        rpm: "U/min", cold: "Kalt",
        askStop: n => `${n} stoppen? Das laufende Programm wird abgebrochen.`,
        noCtl: "Diese Funktion wurde für das Gerät in Home Assistant nicht gefunden.", sendErr: "Konnte nicht gesendet werden: ",
        sent: "Angezeigt wird das Gesendete: warte auf die Bestätigung des Geräts", noConfirm: "Das Gerät hat die Änderung nicht bestätigt: angezeigt wird der zuletzt gemeldete Zustand.",
        doorOpen: "Tür offen", doorClosed: "Tür geschlossen", doorLocked: "Tür verriegelt (Programm läuft)", doorUnlocked: "Tür entriegelt" ,
        dishwasher: "Geschirrspüler", oven: "Backofen", hob: "Kochfeld", hood: "Dunstabzug", fridge: "Kühl-Gefrierkombi", air_conditioner: "Klimagerät",
        air_purifier: "Luftreiniger", dehumidifier: "Luftentfeuchter", door2: "Tür", light: "Licht", on: "An", off: "Aus", turnOn: "Einschalten", turnOff: "Ausschalten",
        childLock: "Kindersicherung", fanOff: "Lüfter aus", fan: "Lüfter", hoodFan: "Haubenlüfter", hoodMode: "Haubenmodus", zones: "Zonen in Betrieb",
        residual: "Restwärme", zone: "Zone", none: "Keine", target: "Soll", room: "Raum", mode: "Modus", speed: "Stufe",
        humidity: "Luftfeuchte", fridgeC: "Kühlteil", freezer: "Gefrierteil", extra: "Zusatzfach", filters: "Filter", water: "Wasser", air: "Luft",
        doors: "Türen", allClosed: "Geschlossen", isOpen: n => `${n}: Tür offen`, probe: "Kerntemp.", time: "Zeit", charcoal: "Kohlefilter", no: "Nein",
        short: { fridge: "Kühl", freezer: "Gefrier", extracavity: "Extra", icemaker: "Eis" }, ice: "Eisbereiter", area: "Raum", askRooms: "Welche Räume reinigen?", cleanRooms: n => n === 1 ? "1 Raum reinigen" : `${n} Räume reinigen`,
        quality: { good: "Gute Luft", fair: "Mäßige Luft", poor: "Schlechte Luft" }, },
  it: { washer: "Lavatrice", dryer: "Asciugatrice", vacuum: "Robot aspirapolvere", clean: "Pulisci", home: "Alla base", suction: "Aspirazione",
        battery: "Batteria", charging: "In carica", start: "Avvia", pause: "Pausa", resume: "Riprendi", stop: "Stop", cancel: "Annulla", yes: "Sì",
        programme: "Programma", temp: "Temperatura", spin: "Centrifuga", tempSpin: "Temp. · Centrifuga", ends: "Termina alle", starts: "Parte alle",
        status: "Stato", door: "Oblò", open: "Aperto", closed: "Chiuso", locked: "Bloccato", end: "Fine", ready: "Pronto", finished: "Finito",
        offline: "Offline", online: "Connesso", remote: "Controllo remoto",
        remoteOff: "Il controllo remoto è disattivato: attivalo sulla macchina per comandarla da qui", rpm: "giri", cold: "Freddo",
        askStop: n => `Fermare ${n.toLowerCase()}? Il ciclo in corso verrà annullato.`,
        noCtl: "Comando non trovato per questa macchina in Home Assistant.", sendErr: "Invio non riuscito: ",
        sent: "Mostro quanto inviato: in attesa che l'apparecchio lo confermi", noConfirm: "L'apparecchio non ha confermato la modifica: mostro l'ultimo stato ricevuto.",
        doorOpen: "Oblò aperto", doorClosed: "Oblò chiuso", doorLocked: "Oblò bloccato (ciclo in corso)", doorUnlocked: "Oblò sbloccato" ,
        dishwasher: "Lavastoviglie", oven: "Forno", hob: "Piano cottura", hood: "Cappa", fridge: "Frigorifero", air_conditioner: "Condizionatore",
        air_purifier: "Purificatore", dehumidifier: "Deumidificatore", door2: "Porta", light: "Luce", on: "Acceso", off: "Spento", turnOn: "Accendi", turnOff: "Spegni",
        childLock: "Blocco bambini", fanOff: "Spegni ventola", fan: "Ventola", hoodFan: "Ventola cappa", hoodMode: "Modalità cappa", zones: "Zone in uso",
        residual: "Calore residuo", zone: "Zona", none: "Nessuna", target: "Impostata", room: "Ambiente", mode: "Modalità", speed: "Velocità",
        humidity: "Umidità", fridgeC: "Frigo", freezer: "Congelatore", extra: "Vano extra", filters: "Filtri", water: "Acqua", air: "Aria",
        doors: "Porte", allClosed: "Chiuse", isOpen: n => `${n}: porta aperta`, probe: "Sonda", time: "Tempo", charcoal: "Filtro carbone", no: "No",
        short: { fridge: "Frigo", freezer: "Freezer", extracavity: "Extra", icemaker: "Ghiaccio" }, ice: "Ghiaccio", area: "Stanza", askRooms: "Stanze da pulire", cleanRooms: n => n === 1 ? "Pulisci 1 stanza" : `Pulisci ${n} stanze`,
        quality: { good: "Aria buona", fair: "Aria discreta", poor: "Aria scarsa" }, },
};
const LANGS = Object.keys(TEXT);

// ==== Shared by the drawings ====
// finish: graphite / black - recolours the built-in white machines (body only; the control panel, door and glass stay)
const FINISH = { graphite: [0.20, 0.36], black: [0.07, 0.19] };
const finishSVG = (svg, fin) => {
  const [lo, hi] = FINISH[fin], HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g;
  const col = h => {
    const k = h.toLowerCase();
    if (k === "#4a5058") return "#d3d7dc";
    if (k === "#3a3f45") return "#a3a9b0";                 // dryer swirl logo
    const x = k.length === 4 ? k.slice(1).split("").map(c => c + c) : [k.slice(1, 3), k.slice(3, 5), k.slice(5, 7)];
    const [r, g, b] = x.map(v => parseInt(v, 16) / 255), L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (L < 0.62) return h;                                // glass, display and dark trims stay as they are
    const n = lo + (hi - lo) * (L - 0.62) / 0.38;          // light panels -> dark body, keeping the shading
    return "#" + [n * 0.97, n * 0.99, n * 1.03].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
  };
  const d1 = svg.indexOf("</defs>") + 7, d0 = svg.indexOf("<defs>");
  const defs = svg.slice(d0, d1).replace(/<(linearGradient|radialGradient) id="([^"]+)"[\s\S]*?<\/\1>/g,
    (m, t, id) => ["body", "band", "trim"].includes(id) ? m.replace(HEX, col) : m);
  const rest = svg.slice(d1).replace(/<[^>]+>/g, t => {
    if (/url\(#(chrome|knob|drum|gasket|vignette|keep)/.test(t)) return t;
    const glass = t.includes("opacity=");                  // see-through white = glass highlights, keep them
    return t.replace(HEX, c => glass && ["#fff", "#ffffff"].includes(c.toLowerCase()) ? c : col(c));
  });
  return svg.slice(0, d0) + defs + rest;
};
const FINISH_NAMES = { graphite: "graphite", grey: "graphite", gray: "graphite", "dark grey": "graphite", "dark gray": "graphite", black: "black" };
// --- drawings: 100 x 140, like the washers; light colours follow the finish ---
const BODY_DEFS = `<linearGradient id="body" x1="0" x2="1"><stop offset="0" stop-color="#e4e6e9"/><stop offset=".1" stop-color="#f5f6f7"/><stop offset=".9" stop-color="#f5f6f7"/><stop offset="1" stop-color="#dadde1"/></linearGradient>
    <linearGradient id="trim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f3f5"/><stop offset="1" stop-color="#d8dbdf"/></linearGradient>
    <linearGradient id="keeppanel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d2f33"/><stop offset="1" stop-color="#17181b"/></linearGradient>
    <linearGradient id="keeproom" x1="0" y1="0" x2="0" y2="1"><stop class="sa" offset="0" stop-color="#34383e"/><stop class="sb" offset="1" stop-color="#22252a"/></linearGradient>
    <radialGradient id="keepknob" cx=".4" cy=".35"><stop offset="0" stop-color="#4c4f54"/><stop offset="1" stop-color="#121315"/></radialGradient>`;
const ROOM = `<rect class="bg" width="100" height="140" rx="6" fill="url(#keeproom)"/>`;
const finished = (svg, finish) => finish && finish !== "white" ? finishSVG(svg, finish) : svg;
const uniqIds = (svg, n) => svg.replace(/id="([^"]+)"/g, `id="$1-${n}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${n})`);
const lit = (svg, id, v) => svg.replace(new RegExp(`(id="${id}"[^>]*opacity=")0"`), `$1${v}"`);
// the remote control icon: a small remote with a play key and the signal above it; crossed out when remote control is off
const remoteSVG = off => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M5.6 7.2a9 9 0 0 1 12.8 0"/><path d="M8.6 10a5 5 0 0 1 6.8 0"/>
  <rect x="7.5" y="12.5" width="9" height="9.5" rx="1.6"/><path d="M10.9 15.2l3 2.1-3 2.1z" fill="currentColor"/>
  ${off ? '<path d="M3.5 3.5l17 17" stroke-width="2"/>' : ""}</svg>`;

// ==== Finding an appliance's device and entities ====


// Home Assistant's Electrolux integration (platform "electrolux"). The card finds a machine's entities by device and
// translation_key, because the entity IDs follow the device name:
//   sensor appliance_state   alarm, delayed_start, end_of_cycle, idle, off, paused, ready_to_start, running
//   sensor cycle_phase       anticrease, cool, drain, dry, drying, ado_drying, prewash, mainwash, wash, rinse, coldrinse,
//                            hotrinse, extrarinse, spin, steam
//   sensor remote_control    disabled, enabled, not_safety_relevant_enabled, temporary_locked (commands need "enabled")
//   sensor time_left         duration (seconds natively, shown in hours by default: the unit is read from the state)
//   sensor start_at / end_at timestamps
//   binary_sensor door_state (on = open), connection_state (off = offline)
//   button start / pause / resume / stop    the integration takes Start in ready_to_start or idle, Pause in running or
//                                           delayed_start, Resume and Stop only in paused
//   select care_program / temperature / spin_speed   programme in ready_to_start or idle, temperature/spin in ready_to_start
// time_left, start_at and end_at are disabled by default in Home Assistant: enable at least time_left for the timer.
// ---- the entities of the other Electrolux appliances (the washers' are listed above), by translation key ----
//   dishwasher       the care entities of the washers (appliance_state, cycle_phase, care_program, time_left ...)
//   oven             appliance_state, oven_program, target_temperature (number), display_temperature, food_probe_*,
//                    cavity_light, door_state, time_left, running_time, start / stop buttons; a structured oven has the
//                    same per cavity, with the cavity in front of the translation key (upperoven_..., bottomoven_...)
//   hob              hobzoneN_pot_detected, hobzoneN_zone_residual_heat_state, child_lock switch, hood_fan_speed /
//                    hood_state selects (hob-to-hood), hob_hood_window_notification
//   hood             hood_fan_speed select, hood_light, hood_filter_charcoal_enabled
//   fridge           fridge_/freezer_/extracavity_/icemaker_appliance_state, *_door_state, fridge_ / freezer_target_temperature
//                    (numbers), extracavity_target_temperature, filter_state_water / filter_state_air
//   air_conditioner  the climate entity;  air_purifier  the fan entity and the PM / TVOC sensors (by device class)
//   dehumidifier     the humidifier entity and the dehumidifier_fan_speed select
// which kind of appliance a device is, from its entities
function deviceKind(ents, h) {
  const tks = ents.map(e => e.translation_key).filter(Boolean), doms = ents.map(e => e.entity_id.split(".")[0]);
  const has = re => tks.some(t => re.test(t));
  if (doms.includes("vacuum")) return "vacuum";
  if (doms.includes("climate")) return "air_conditioner";
  if (doms.includes("humidifier") || tks.includes("dehumidifier_fan_speed")) return "dehumidifier";
  if (doms.includes("fan") || tks.includes("air_purifier_fan")) return "air_purifier";
  if (has(/^(fridge|freezer|extracavity|icemaker)_|^filter_state_/)) return "fridge";
  if (has(/^hobzone\d+_|^child_lock$|^hob_hood_window_notification$/)) return "hob";
  if (has(/^hood_(light|fan_speed|state|filter_charcoal_enabled|auto_switch_off_event)$|^drawer_status$/)) return "hood";
  if (has(/(^|_)oven_program$|display_temperature$|cavity_light$|food_probe_state$/)) return "oven";
  const ent = tk => ents.find(e => e.translation_key === tk);
  if (ent("appliance_state") && (ent("care_program") || ent("cycle_phase"))) {
    const opt = tk => h?.states?.[ent(tk)?.entity_id]?.attributes?.options || [];
    if (opt("care_program").some(p => p.startsWith("dish_")) || opt("cycle_phase").some(p => DISH_PHASES.includes(p))) return "dishwasher";
    return "laundry";
  }
  return null;
}
// the device the card was set to: the chosen appliance, else the device of the chosen entity (older configurations)
const chosenDevice = (c, h) => {
  const reg = h?.entities || {};
  if (c.device && (h.devices?.[c.device] || Object.values(reg).some(e => e.device_id === c.device))) return c.device;
  return reg[c.entity]?.device_id;
};
// the Electrolux appliances of one type, for the editor's menu: [device id, "Area › Name"]
function appliancesOf(h, appliance) {
  const byDev = {};
  for (const e of Object.values(h?.entities || {})) if (e.platform === "electrolux" && e.device_id) (byDev[e.device_id] ??= []).push(e);
  const want = ["washer", "dryer"].includes(appliance) ? "laundry" : appliance;
  return Object.keys(byDev).filter(d => deviceKind(byDev[d], h) === want).map(d => {
    const dv = h.devices?.[d] || {}, area = h.areas?.[dv.area_id]?.name, name = dv.name_by_user || dv.name || d;
    return [d, area ? `${area} › ${name}` : name];
  }).sort((a, b) => a[1].localeCompare(b[1]));
}

// ==== The card's look ====
const CSS = `
:host { display:block;
  /* the card follows Home Assistant's theme, light or dark: background, text, border, corners and shadow come from it */
  --bg:var(--electrolux-card-bg, var(--ha-card-background, var(--card-background-color, #fff)));
  --fg:var(--primary-text-color, #212121); --muted:var(--secondary-text-color, #727272);
  --chip:color-mix(in srgb, var(--fg) 9%, var(--bg)); --chip-line:color-mix(in srgb, var(--fg) 14%, transparent);
  /* bright colours for the machine's own display, door and robot, which stay dark whatever the theme */
  --ok:#5fd38a; --cool:#6cc8ff; --bad:#ff6b6b; }
/* a coloured chip that reads well on a light and on a dark card: tinted background, text pulled towards the theme's text */
ha-card { display:block; box-sizing:border-box; height:100%; background:var(--bg); padding:12px 14px 14px;
  border:var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
  border-radius:var(--ha-card-border-radius, 16px); box-shadow:var(--ha-card-box-shadow, none);
  color:var(--fg); font-family:var(--electrolux-font, inherit); }
.head { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
.head .name { flex:1; min-width:0; font-weight:600; font-size:17px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.head .dev { font-weight:400; color:var(--muted); }
.head .dev:not(:empty)::before { content:" · "; }
.pill { flex:none; white-space:nowrap; margin-left:auto; font-size:12px; font-weight:600; padding:3px 10px; border-radius:999px; background:var(--chip); color:var(--muted); }
.pill.run, .pill.cool, .pill.done, .pill.bad, .pill.warn { background:color-mix(in srgb, var(--t) 18%, var(--bg)); color:color-mix(in srgb, var(--t) 72%, var(--fg)); }
.pill.run { --t:var(--c); } .pill.cool { --t:#29a3e0; } .pill.done { --t:#2fae5e; } .pill.bad { --t:#e5484d; }
.pic { position:relative; margin:0 auto; max-width:var(--maxw,440px); cursor:pointer; container-type:inline-size; aspect-ratio:var(--ratio,100/140); }
/* the appliance's drawing (or your own picture), with what's laid over it */
.gpic { position:absolute; inset:0; }
.gpic > svg, .gpic > img { position:absolute; inset:0; display:block; width:100%; height:100%; filter:drop-shadow(0 6px 14px #0006); }
.at { position:absolute; transform:translate(-50%,-50%); }
.glass { overflow:hidden; background:radial-gradient(circle at 35% 30%,#3c454f,#15191d 72%); }
.custom .glass { background:none; }           /* your own picture has its own window; only the running drum is drawn over it */
.custom .glass .shine { display:none; }
.glass .fx { position:absolute; inset:0; opacity:0; transition:opacity .6s; }
.on .glass .fx { opacity:1; }
.paused .load, .paused .water, .paused .heat { animation-play-state:paused; }
.load { position:absolute; left:50%; top:50%; width:120%; aspect-ratio:1; translate:-50% -50%; border-radius:50%; animation:spin 2.4s linear infinite;
  background:var(--drum) center/cover; filter:blur(1.4px) brightness(.8) contrast(.9) saturate(.75); opacity:.85; }
.dryer .load { animation-duration:3.6s; }
.glass .water { position:absolute; left:-25%; width:150%; height:150%; top:60%; background:#4aa3ff40; border-radius:42%; animation:spin 5s linear infinite; }
.glass .heat { position:absolute; inset:0; border-radius:inherit; background:radial-gradient(circle,#ff9a3c00 40%,#ff9a3c66 100%); animation:pulse 2.4s ease-in-out infinite; }
.cool .glass .heat { background:radial-gradient(circle,#6cc8ff00 40%,#6cc8ff66 100%); }
.glass .shine { position:absolute; inset:0; border-radius:inherit; background:linear-gradient(135deg,#ffffff30 0%,#ffffff08 30%,#ffffff00 45%),radial-gradient(circle,#00000000 55%,#00000080 100%); }
.phase { position:absolute; left:50%; bottom:9%; transform:translateX(-50%); white-space:nowrap; font-weight:700; font-size:clamp(11px,3.2cqw,15px);
  padding:2px 10px; border-radius:999px; background:#000a; color:var(--c); opacity:0; transition:opacity .6s; }
.on .phase:not(:empty), .fin .phase { opacity:1; } .fin .phase { color:var(--ok); } .cool .phase { color:var(--cool); }
.ring { aspect-ratio:1; pointer-events:none; }
.ring svg { width:100%; height:100%; transform:rotate(-90deg); overflow:visible; }
.ring .track { fill:none; stroke:#00000022; stroke-width:2.4; }
.ring .bar { fill:none; stroke:var(--c); stroke-width:2.4; stroke-linecap:round; transition:stroke-dashoffset 1s linear, stroke .6s; filter:drop-shadow(0 0 2px var(--c)); }
.cool .ring .bar { stroke:var(--cool); filter:drop-shadow(0 0 2px var(--cool)); }
.fin .ring .bar { stroke:var(--ok); filter:drop-shadow(0 0 2px var(--ok)); }
.lcd { position:absolute; border-radius:6px; background:#0b0d10ee; display:flex; flex-direction:column; align-items:center; justify-content:center;
  line-height:1; box-shadow:inset 0 0 0 1px #ffffff14; container-type:size; }
.lcd .t { font-family:ui-monospace,"SF Mono",Menlo,monospace; font-weight:600; font-size:44cqh; font-variant-numeric:tabular-nums; color:#ffa53a; }
.lcd .s { font-size:20cqh; color:#9a9a9a; margin-top:3cqh; }
.off .lcd .t { color:#555; } .fin .lcd .t { color:var(--ok); }
.icon { width:9%; aspect-ratio:1; border-radius:50%; display:grid; place-items:center; background:#000a; }
.icon ha-icon { --mdc-icon-size:70%; width:70%; color:#9a9a9a; display:grid; place-items:center; }
.icon.lit ha-icon { color:var(--c); }
.icon.warn ha-icon { color:#ffb44f; }
.panel { position:absolute; left:10%; right:10%; bottom:9%; min-height:11.5%; box-sizing:border-box; border-radius:12px; background:#1b1d20e6;
  display:grid; align-content:center; gap:3px; padding:6px 12px; font-size:clamp(11px,2.9cqw,13.5px); box-shadow:inset 0 0 0 1px #ffffff12;
  color:#ececec; --muted:#9a9a9a; }
.panel.r4 { gap:1px; padding:5px 12px; font-size:clamp(10px,2.75cqw,13px); }
.row { display:flex; justify-content:space-between; gap:10px; }
.row span:first-child { color:var(--muted); white-space:nowrap; flex:none; }
.row span:last-child { font-weight:500; text-align:right; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; }
/* every card has the same rows whatever it shows, so cards of the same width line up: a buttons row, a menus row
   (or the remote control hint), then the picture; errors and the Stop question appear over them */
.bar { position:relative; height:36px; margin:0 0 8px; }
.bar2 { position:relative; height:50px; margin:0 0 10px; display:flex; }
.ctl { display:flex; flex-wrap:nowrap; gap:6px; height:100%; overflow:hidden; }
.ctl[hidden], .ask[hidden], .opts[hidden], .hint[hidden] { display:none !important; }
.ctl button, .ask button { display:flex; align-items:center; gap:5px; font:600 13.5px inherit; font-family:inherit; color:var(--fg); background:var(--chip); border:none;
  border-radius:999px; padding:0 12px; height:36px; flex:0 1 auto; min-width:0; white-space:nowrap; overflow:hidden; cursor:pointer; -webkit-tap-highlight-color:transparent; touch-action:manipulation; }
.ctl button ha-icon, .ask button ha-icon { --mdc-icon-size:18px; flex:none; }
.ctl button[hidden], .opts label[hidden] { display:none; }
.ctl button:hover { background:color-mix(in srgb, var(--fg) 14%, var(--bg)); }
.ctl button:active { background:var(--c); color:#000; }
.opts { flex:1; min-width:0; display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); gap:8px; align-content:end; }
.opts > * { display:flex; flex-direction:column; gap:3px; font-size:11.5px; color:var(--muted); min-width:0; }
.opts > * > span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.opts select { font:500 13.5px inherit; font-family:inherit; color:var(--fg); background:var(--chip); border:1px solid var(--chip-line); border-radius:10px;
  padding:0 8px; height:32px; min-width:0; width:100%; cursor:pointer; text-overflow:ellipsis; }
.opts select:focus { outline:1px solid var(--c); }
/* a menu of several values: a button that looks like the menus, and its panel of checkboxes over the picture */
.opts button { display:flex; align-items:center; gap:4px; font:500 13.5px inherit; font-family:inherit; color:var(--fg); background:var(--chip);
  border:1px solid var(--chip-line); border-radius:10px; padding:0 4px 0 8px; height:32px; min-width:0; width:100%; cursor:pointer; }
.opts button span { flex:1; min-width:0; text-align:left; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.opts button ha-icon { --mdc-icon-size:18px; flex:none; color:var(--muted); }
.opts button:focus-visible, .many button:focus-visible { outline:2px solid var(--c); outline-offset:1px; }
.many { position:absolute; left:2%; right:2%; top:1%; max-height:86%; z-index:2; box-sizing:border-box; display:flex; flex-direction:column; gap:8px;
  padding:12px; border-radius:14px; background:var(--bg); color:var(--fg); border:1px solid var(--chip-line); box-shadow:0 6px 20px #0006; cursor:default; }
.many[hidden] { display:none; }
.many .mt { font-size:13.5px; font-weight:600; }
.many .ml { min-height:0; overflow-y:auto; overscroll-behavior:contain; display:grid; grid-template-columns:repeat(auto-fill, minmax(130px, 1fr)); gap:6px; }
.many label { display:flex; align-items:center; gap:8px; min-width:0; min-height:40px; box-sizing:border-box; padding:4px 10px; border-radius:10px;
  background:var(--chip); font-size:13.5px; cursor:pointer; }
.many label:has(:checked) { background:color-mix(in srgb, var(--c) 24%, var(--bg)); }
.many label span { min-width:0; overflow-wrap:anywhere; }
.many input { flex:none; width:18px; height:18px; margin:0; accent-color:var(--c); cursor:pointer; }
.many .mb { display:flex; justify-content:flex-end; gap:6px; }
.many button { font:600 13.5px inherit; font-family:inherit; color:var(--fg); background:var(--chip); border:none; border-radius:999px; padding:0 14px; height:36px; cursor:pointer; }
.many .go { background:var(--c); color:#000; }
.many .go:disabled { opacity:.45; cursor:default; }
.opts option { background:var(--bg); color:var(--fg); }
.hint { align-self:center; font-size:12px; line-height:1.35; color:var(--muted); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.ask { position:absolute; inset:0; z-index:1; display:flex; align-items:center; gap:6px; padding:0 3px 0 12px; border-radius:999px;
  background:var(--bg); border:1px solid color-mix(in srgb, #e5484d 55%, transparent); }
.ask button { height:28px; padding:0 12px; }
.ask span { flex:1; min-width:0; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ask .go { background:#e5484d; color:#fff; }
.err { position:absolute; left:4%; right:4%; top:2%; z-index:3; padding:6px 10px; border-radius:10px; font-size:12.5px; color:#ffb3b3;
  background:#3a1616ee; box-shadow:0 2px 8px #0008; }
.err:empty { display:none; }
/* robot vacuum */
.vbadge { position:absolute; left:4%; top:12%; display:flex; align-items:center; gap:3px; padding:3px 9px 3px 6px; border-radius:999px;
  background:#000a; color:#ececec; --muted:#9a9a9a; font-size:12.5px; font-weight:600; font-variant-numeric:tabular-nums; }
.vbadge[hidden] { display:none; }
.vroom { left:auto; right:4%; max-width:52%; } .vroom span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .vroom ha-icon { color:var(--c); }
.vbadge ha-icon { --mdc-icon-size:16px; color:var(--muted); }
.charging .vbadge ha-icon { color:var(--ok); } .low .vbadge ha-icon { color:var(--bad); }
.vac .trail { opacity:0; transition:opacity 1.5s; }
.cleaning .vac .trail { opacity:1; }
.vac .bot { transform-box:view-box; transform-origin:50px 62px; transition:transform 1.2s ease; }
.cleaning .vac .bot { animation:drive 16s ease-in-out infinite; }
.returning .vac .bot { animation:homing 2.6s ease-in-out infinite; }
.docked .vac .bot { transform:translateY(-3px); }
.vac .brush, .vac .laser { transform-box:fill-box; transform-origin:center; }
.cleaning .vac .brush { animation:spin .45s linear infinite; }
.vac .laser { opacity:0; transition:opacity .6s; }
.cleaning .vac .laser, .returning .vac .laser { opacity:1; animation:spin 1.1s linear infinite; }
.cleaning .vac .roll { animation:roll .35s linear infinite; }
.vac .eye { fill:#3a3e44; transition:fill .6s; }
.cleaning .vac .eye, .returning .vac .eye { fill:var(--c); }
.vac .led { fill:none; stroke:#ffffff26; stroke-width:.8; transition:stroke .6s; }
.cleaning .vac .led, .returning .vac .led { stroke:var(--c); }
.error .vac .led { stroke:var(--bad); }
.vac .dockled { fill:#4a4f55; } .docked .vac .dockled { fill:var(--ok); }
.vac .vtrack { fill:none; stroke:#ffffff14; stroke-width:1.6; }
.vac .vring { fill:none; stroke:var(--c); stroke-width:1.6; stroke-linecap:round; transition:stroke-dashoffset 1s, stroke .6s;
  filter:drop-shadow(0 0 1.5px var(--c)); }
.docked .vac .vring { stroke:var(--ok); filter:drop-shadow(0 0 1.5px var(--ok)); }
.charging .vac .vring { animation:pulse 2.4s ease-in-out infinite; }
.low .vac .vring, .error .vac .vring { stroke:var(--bad); filter:drop-shadow(0 0 1.5px var(--bad)); }
/* the other appliances */
.gsvg text { font-family:ui-monospace,"SF Mono",Menlo,monospace; font-weight:600; }
.gsvg .disp { fill:#ffa53a; } .gsvg .disp2 { fill:#9a9a9a; } .off .gsvg .disp { fill:#6a6a6a; } .fin .gsvg .disp { fill:var(--ok); }
.gsvg .prog { fill:var(--c); transition:width 1s linear; }
.gsvg .led { fill:#4a4f55; transition:fill .6s; } .on .gsvg .led { fill:var(--c); }
.pill.warn { --t:#e08a00; }
/* a choice sent, waiting for the appliance to report it */
.opts .wait select, .opts .wait button, .ctl button.wait { animation:wait 1.1s ease-in-out infinite; }
@keyframes wait { 50% { opacity:.45; } }
/* connection and remote control, next to the status */
.link { flex:none; display:flex; align-items:center; gap:2px; margin-left:auto; }
.link:empty { display:none; }
.link + .pill { margin-left:0; }
.link ha-icon { --mdc-icon-size:18px; display:flex; color:var(--muted); }
.link ha-icon.sent { color:var(--c); animation:wait 1.1s ease-in-out infinite; }
.link .rc { display:flex; width:18px; height:18px; color:var(--muted); } .link .rc svg { width:100%; height:100%; }
.link .ok { color:#2fae5e; } .link .warn { color:#e08a00; } .link .bad { color:#e5484d; }
.ctl button.lit { background:color-mix(in srgb, var(--c) 24%, var(--bg)); color:color-mix(in srgb, var(--c) 55%, var(--fg)); }
.ctl button.ico { padding:0 11px; }
.ctl .chip { display:flex; align-items:center; gap:4px; height:36px; padding:0 12px; border-radius:999px; background:var(--chip); font-size:13px;
  font-weight:600; white-space:nowrap; flex:0 1 auto; min-width:0; overflow:hidden; }
.ctl .chip ha-icon { --mdc-icon-size:16px; color:var(--c); flex:none; }
.gsvg .opened, .gsvg .frI, .gsvg .fzI { display:none; }
.dopen .gsvg .opened { display:inline; } .dopen .gsvg .shut { display:none; }
.fropen .gsvg .frI, .fzopen .gsvg .fzI { display:inline; } .fropen .gsvg .frD, .fzopen .gsvg .fzD { display:none; }
.dopen .gsvg .doorline, .xopen .gsvg .xD .doorline { stroke:#ffb44f; stroke-width:.8; }
.gsvg .beam { fill:var(--c); opacity:0; transition:opacity .6s; }
.on .gsvg .beam { opacity:.9; animation:pulse 2.4s ease-in-out infinite; } .fin .gsvg .beam { fill:var(--ok); opacity:.9; }
.gsvg .ovglow { opacity:var(--heat,0); transition:opacity 1.5s; } .on .gsvg .ovglow { animation:glow 3s ease-in-out infinite; }
.gsvg .ovlamp { opacity:0; transition:opacity .4s; } .lamp .gsvg .ovlamp, .dopen .gsvg .ovlamp { opacity:.6; }
.gsvg .ovfan { transform-box:fill-box; transform-origin:center; } .on .gsvg .ovfan { animation:spin 1.4s linear infinite; }
.gsvg .zglow { transition:opacity 1s; } .gsvg .zpot { transition:opacity .6s; } .gsvg .zh { fill:#ff7a4a; }
.gsvg .hdflow { opacity:0; } .fan .gsvg .hdflow { opacity:1; } .fan .gsvg .hdflow path { animation:rise var(--spd,2s) linear infinite; }
.fan .gsvg .hdflow path:nth-child(2) { animation-delay:calc(var(--spd,2s) / -3); } .fan .gsvg .hdflow path:nth-child(3) { animation-delay:calc(var(--spd,2s) / -1.5); }
.gsvg .hdcone { opacity:0; transition:opacity .5s; } .lamp .gsvg .hdcone { opacity:1; }
.gsvg .hdlamp { fill:#55595f; transition:fill .5s; } .lamp .gsvg .hdlamp { fill:#fff3d6; }
.gsvg .hdl { fill:#55595f; } .gsvg .hdl.lit { fill:var(--c); }
.gsvg .hdsteam { opacity:0; transition:opacity .8s; } .fan .gsvg .hdsteam { opacity:1; } .fan .gsvg .hdsteam path { animation:drawn 1.8s ease-in infinite; }
.gsvg .acflow { opacity:0; transition:opacity .8s; } .on .gsvg .acflow { opacity:.9; }
.gsvg .acflow path, .gsvg .upflow path { stroke:var(--air, var(--c)); stroke-dasharray:5 6; }
.on .gsvg .acflow path { animation:blow 1.8s linear infinite; }
.gsvg .acflap { transition:transform 1s; } .on .gsvg .acflap { transform:translateY(2.6px); }
.gsvg .upflow { opacity:0; transition:opacity .8s; } .on .gsvg .upflow { opacity:.7; } .on .gsvg .upflow path { animation:blow var(--spd,1.6s) linear infinite; }
.air_purifier .gsvg .upflow path, .dehumidifier .gsvg .upflow path { stroke:#cfe6ff; }
.gsvg .apring { transition:stroke .8s; filter:drop-shadow(0 0 1.2px currentColor); }
/* light theme: the rooms behind the appliances are white instead of dark */
.lightbg svg .sa { stop-color:#ffffff; } .lightbg svg .sb { stop-color:#f7f8f9; }
.lightbg svg .floor { fill:#eceef1; } .lightbg svg .plank { fill:#e6e8eb; } .lightbg svg .vig { stop-opacity:.08; }
.lightbg svg .win { fill:#d4e6f4; stroke:#b7bec6; }
.lightbg .vac .trail rect { fill:#000; fill-opacity:.035; } .lightbg .vac .vtrack { stroke:#00000017; }
.lightbg .gsvg .hdsteam path { stroke:#7d848c; stroke-opacity:.5; }
.lightbg.air_purifier .gsvg .upflow path, .lightbg.dehumidifier .gsvg .upflow path { stroke:#7fa3c4; }
.lightbg .gsvg .hdflow path { stroke:#8a9097; }
@keyframes rise { from { transform:translateY(6px); opacity:0; } 40% { opacity:.9; } to { transform:translateY(-6px); opacity:0; } }
@keyframes blow { to { stroke-dashoffset:-22; } }
@keyframes drawn { from { transform:translateY(2px); opacity:.9; } to { transform:translateY(-10px); opacity:0; } }
@keyframes glow { 50% { filter:brightness(1.25); } }
@keyframes drive { 0%,100% { transform:translate(0,0) rotate(0); } 20% { transform:translate(-7px,3px) rotate(-14deg); }
  45% { transform:translate(-2px,5px) rotate(8deg); } 70% { transform:translate(7px,1px) rotate(16deg); } 85% { transform:translate(4px,-3px) rotate(4deg); } }
@keyframes homing { 50% { transform:translateY(-4px); } }
@keyframes roll { to { stroke-dashoffset:-2; } }
@keyframes spin { to { transform:rotate(360deg); } }
@keyframes pulse { 50% { opacity:.35; } }
@media (prefers-reduced-motion:reduce) { .load,.water,.heat,.vac .bot,.vac .brush,.vac .laser,.vac .roll,.gsvg *,.gsvg path { animation:none !important; } }
`;
const ICON_CSS = `.icons { display:grid; grid-template-columns:repeat(4, 1fr); gap:12px 10px; padding:8px 4px; }
.icons .ico { aspect-ratio:1; display:flex; }
.icons svg { display:block; width:100%; height:100%; filter:drop-shadow(0 2px 3px #0004); }
.icons .bg, .icons .floor, .icons .plank, .icons .trail, .icons .vtrack, .icons .vring { display:none; }
.icons * { animation:none !important; transition:none !important; }`;

// =====================================================================================================================
// 2. APPLIANCE
// =====================================================================================================================

// ==== An appliance type: what the card shows for it ====
// The card has one layout (title, buttons, menus, the picture with its info panel) and one renderer; each appliance type
// is a class that says how to fill it. The types come in Electrolux's three families (sections 3, 4 and 5), and a
// family can share a class of its own (Cycle, for the washers and the dishwasher).
//
// A type sets:
//   static colour, label     the default accent colour, the name in the editor's menu
//   static icons             how it looks in the dashboard's card picker: [classes, () => svg, viewBox, style]
//   static device(...)       optional: the device to use when the card names none (default: the first of this kind)
//   shape(ids)               optional: what the drawing depends on; it's drawn again only when this changes
//   draw(shape)              the picture: its SVG and anything laid over it
//   cardClass(), picStyle()  optional: more classes for the card, CSS variables for the picture
//   read(ids)                what the card shows now, from the entities (ids: by translation key, see the card's _ids):
//     main      the entity opened by a click on the picture
//     pill      the status next to the title, tone its colour (run, cool, done, warn, bad)
//     cls, vars classes and CSS variables on the card, for the drawing's animations
//     buttons   btn(...) - with confirm: a question asked first;  chips  info next to the buttons
//     selects   menus from this.sel, this.num or this.list (more.many: several values);  hint  shown when there are no menus
//     rows      the info panel, [label, value]
//     paint(r)  updates the drawing; tick(r) too, and every second (countdowns)
// One object of the type is made for each card, so it can keep what it needs between updates.

const btn = (key, icon, label, run, more = {}) => ({ key, icon, label, run, ...more });

class Appliance {
  static colour = "#4fb3ff";
  static label = "";
  static icons = [];
  static images = false;                                // can be drawn from your own pictures (images: option)
  static device(byDev, h, c) { return Object.keys(byDev).find(d => deviceKind(byDev[d], h) === c.appliance); }

  constructor(card) { this.card = card; }
  get hass() { return this.card._view || this.card._hass; }   // with the values sent and not yet reported
  get config() { return this.card._config; }
  get L() { return this.card._L; }

  shape() { return undefined; }
  draw() { return ""; }
  cardClass() { return ""; }
  picStyle() { return "--ratio:100/140"; }
  read() { throw new Error(`${this.constructor.name}: read() is missing`); }

  // ---- the entities ----
  st(id) { return this.card._st(id); }                  // an entity's state when it has one
  say(id, value, kind) { return this.card._say(id, value, kind); }
  attrSay(id, attr, v, kind) { return this.card._attrSay(id, attr, v, kind); }
  usable(id) { const s = id && this.hass.states[id]; return !!s && s.state !== "unavailable"; }
  // an appliance with an appliance_state sensor: offline when it lost its connection, else the state and its words
  status(ids, id = ids.appliance_state) {
    const offline = this.hass.states[ids.connection_state]?.state === "off";
    const st = offline ? null : this.st(id)?.state ?? null;
    return { offline, st, text: offline ? this.L.offline : st ? this.say(id, st, "status") : this.say(null, "off", "status") };
  }
  // an appliance run by one entity (climate, fan, humidifier, vacuum): offline also when that entity is unavailable
  unreachable(ids, s) { return this.hass.states[ids.connection_state]?.state === "off" || s?.state === "unavailable"; }

  // ---- buttons ----
  call(domain, service, data) { return this.card._call(domain, service, data); }
  press(id) { return () => this.call("button", "press", { entity_id: id }); }
  lampButton(lamp, offline) {
    if (!lamp || offline || lamp.state === "unavailable") return null;
    const on = lamp.state === "on";
    return btn("lamp", on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline", this.L.light, () => this.call("light", "toggle", { entity_id: lamp.entity_id }), { on });
  }
  powerButton(domain, id, on) {
    return btn("power", "mdi:power", on ? this.L.turnOff : this.L.turnOn, () => this.call(domain, on ? "turn_off" : "turn_on", { entity_id: id }), { on });
  }
  // − and + next to the power button: set(-step) / set(+step)
  stepButtons(step, set) {
    return [btn("down", "mdi:minus", "", () => set(-step), { ico: true }), btn("up", "mdi:plus", "", () => set(step), { ico: true })];
  }

  // ---- menus ----
  // a menu from any list of values; more.min: the fewest values worth a menu
  // more.many = { title, go(n), none }: several values, ticked in a panel and sent together, as a list, by its button
  // (go(n): its label with n ticked, none: with nothing ticked)
  list(key, label, values, cur, say, pick, more = {}) {
    if (!key || values.length < (more.min ?? 2)) return null;
    return { key: `${key}|${label}`, label, options: values.map(v => [String(v), say(v)]), cur: cur == null ? "" : String(cur), pick, many: more.many };
  }
  // a menu from a select entity: o.sort by name, or in o.order; o.kind for the card's own labels
  sel(id, label, o = {}) {
    const st = id && this.hass.states[id];
    if (!st || st.state === "unavailable") return null;
    const values = [...(st.attributes.options || [])];
    const rank = v => { const i = o.order?.indexOf(v) ?? -1; return i < 0 ? 99 : i; };
    if (o.sort) values.sort((a, b) => this.say(id, a).localeCompare(this.say(id, b)));
    else if (o.order) values.sort((a, b) => rank(a) - rank(b));
    return this.list(id, label, values, st.state, v => this.say(id, v, o.kind),
      v => this.call("select", "select_option", { entity_id: id, option: v }));
  }
  // a menu from a number entity: its values from min to max
  num(id, label) {
    const st = id && this.hass.states[id];
    if (!st || st.state === "unavailable") return null;
    const a = st.attributes, min = +a.min, max = +a.max, step = +a.step || 1, cur = parseFloat(st.state), unit = a.unit_of_measurement || "";
    const values = [];
    if (isFinite(min) && isFinite(max) && (max - min) / step <= 200) for (let v = min; v <= max + 1e-9; v += step) values.push(num1(v));
    if (!isNaN(cur) && !values.includes(num1(cur))) { values.push(num1(cur)); values.sort((x, y) => x - y); }
    return this.list(id, label, values, isNaN(cur) ? "" : num1(cur), v => tfmt(v, unit),
      v => this.call("number", "set_value", { entity_id: id, value: Number(v) }));
  }

  // the end of a countdown, kept steady between updates of the time left
  ends(left) {
    if (isNaN(left)) { this.endKey = null; return NaN; }
    if (this.endKey !== left) { this.endKey = left; this.endAt = Date.now() + left * 1000; }
    return this.endAt;
  }
}

// =====================================================================================================================
// 3. CARE: washers, dryers and dishwashers
// =====================================================================================================================

// ==== CARE: washers, dryers and dishwashers - a cycle with a programme, a phase and a countdown ====
// What they share: the cycle's state from appliance_state, cycle_phase, time_left and start_at / end_at; Start, Pause,
// Resume and Stop; the countdown and the progress.

const DRY_PHASES = ["dry", "drying", "ado_drying", "cool", "anticrease"];

class Cycle extends Appliance {
  // the cycle's full length, for the progress ring when there's no start time: the longest time left seen in this cycle,
  // kept in the browser so a reload doesn't reset the ring
  total(left, active, known) {
    const key = `${CARD_TAG}:${this.card._dev}`;
    try {
      if (!active) { if (known) localStorage.removeItem(key); return NaN; }
      let total = parseFloat(localStorage.getItem(key));
      if (!isNaN(left) && (isNaN(total) || left > total)) { total = left; localStorage.setItem(key, String(total)); }
      return total;
    } catch (e) { return left; }
  }

  // the state of the cycle now
  cycle(ids) {
    const c = this.config, L = this.L, h = this.hass, v = key => this.st(ids[key])?.state ?? null;
    const status = v("appliance_state"), job = v("cycle_phase");
    const offline = h.states[ids.connection_state]?.state === "off";
    const active = !offline && ACTIVE.includes(status);
    const running = active && status === "running", paused = active && status === "paused", delayed = active && status === "delayed_start";
    const done = !offline && status === "end_of_cycle";
    const alarm = !offline && status === "alarm";
    const powered = !offline && !!status && status !== "off";
    const ready = powered && ["ready_to_start", "idle"].includes(status);
    const dryerish = c.appliance === "dryer" || DRY_PHASES.includes(job);
    const cool = running && job === "cool";
    const phase = running && job ? this.say(ids.cycle_phase, job, "phase") : "";
    const statusText = offline ? L.offline : status ? this.say(ids.appliance_state, status, "status") : this.say(null, "off", "status");

    // timing: the end is kept steady between updates, and follows time_left when end_at drifts from it
    const now = Date.now(), left = toSeconds(this.st(ids.time_left));
    let start = Date.parse(v("start_at") || ""), end = Date.parse(v("end_at") || "");
    if (running && !isNaN(left)) {
      const key = `${left}|${status}`;
      if (this.leftKey !== key) { this.leftKey = key; this.leftEnd = now + left * 1000; }
      if (isNaN(end) || Math.abs(end - this.leftEnd) > 90000) end = this.leftEnd;
    } else if (!running) this.leftKey = null;
    const total = this.total(left, active, !offline && !!status);
    const planned = start;                                // start_at is the planned start until the cycle begins
    if (!(start < now) || !(end > start)) start = NaN;

    // programme, temperature and spin: Home Assistant's translation of the selects (Cotone, Cottons, ...)
    const prog = v("care_program");
    const rows = [[L.programme, prog ? this.say(ids.care_program, prog) : "—"]];
    if ((ids.temperature || ids.spin_speed) && (c.appliance === "washer" || !dryerish)) {
      const t = v("temperature"), s = v("spin_speed");
      rows.push([L.tempSpin, `${t ? this.say(ids.temperature, t) : "—"} · ${s && s !== "0_rpm" ? this.say(ids.spin_speed, s) : "—"}`]);
    }
    if (delayed && planned > now) rows.push([L.starts, hhmm(new Date(planned), h)]);
    else if (active && !isNaN(end)) rows.push([L.ends, hhmm(new Date(end), h)]);
    else rows.push([L.status, statusText]);
    const door = this.st(ids.door_state);
    if (door) rows.push([L.door, door.state === "on" ? L.open : active ? L.locked : L.closed]);

    return { powered, active, running, paused, delayed, done, alarm, offline, cool, ready, phase, rows, start, end, left, total, door,
      pill: running && phase ? phase : statusText,
      remote: v("remote_control") === "enabled",
      // the states the integration takes each command in
      canStart: ready && this.usable(ids.startBtn), canPause: (running || delayed) && this.usable(ids.pauseBtn),
      canResume: paused && this.usable(ids.resumeBtn), canStop: paused && this.usable(ids.stopBtn),
      pickProgram: ready, pickOptions: status === "ready_to_start" };
  }

  // the countdown and the progress of a cycle
  clock(t) {
    const now = Date.now(), L = this.L;
    // running: count down to the end; paused, delayed or ready: the machine's own time left (the programme's length)
    const left = t.running && !isNaN(t.end) ? (t.end - now) / 1000 : t.left;
    let pct = 0;
    if (t.done) pct = 100;
    else if (t.running && t.start < now && t.end > t.start) pct = (now - t.start) / (t.end - t.start) * 100;
    else if ((t.running || t.paused) && t.total > 0 && !isNaN(left)) pct = (t.total - left) / t.total * 100;
    pct = clamp(pct || 0, 0, 100);
    const shown = (t.active || t.ready) && !isNaN(left);
    return { pct, left: shown ? left : NaN,
      lcd: shown ? fmt(t.running ? left : Math.round(left / 60) * 60) : t.done ? L.end : "--:--",
      sub: t.running || t.paused ? (pct > 0 ? `${Math.round(pct)}%` : "") : t.ready ? L.ready : "" };
  }

  // Start, Pause, Resume and Stop in the states the integration takes them, and only with Remote Control enabled
  buttons(ids, t) {
    if (!t.powered || !t.remote) return [];
    const L = this.L, press = key => this.press(ids[`${key}Btn`]);
    return [t.canStart && btn("start", "mdi:play", L.start, press("start")),
      t.canPause && btn("pause", "mdi:pause", L.pause, press("pause")),
      t.canResume && btn("resume", "mdi:play", L.resume, press("resume")),
      t.canStop && btn("stop", "mdi:stop", L.stop, press("stop"), { confirm: L.askStop(this.card._title) })];
  }
  hint(ids, t) { return t.powered && (t.ready || t.active) && !t.remote && ids.remote_control ? this.L.remoteOff : ""; }
  tone(t) { return t.alarm || t.offline ? "bad" : t.active ? "run" : t.done ? "done" : ""; }
}

// ==== Washers, washer-dryers and tumble dryers ====
// Entities: appliance_state, cycle_phase, remote_control, time_left, start_at / end_at, door_state, connection_state,
// the start / pause / resume / stop buttons and the care_program / temperature / spin_speed selects (see section 1, finding the entities).
// A washer-dryer counts as a washer, and as a dryer when there's no dryer.

const cardImg = (c, name) => c.images ? c.images + name : IMG[name];

// The machines, drawn after Electrolux's current front loaders: 100 x 140 units, a black control panel across the top
// (buttons, a small display, the knob, a dark block on the right), a big door with a thick black bezel; the dryer has
// the condenser flap with an air grille at the bottom, the washer the round filter cap.
const DOOR = { washer: { cy: 62, bezel: 36, glass: 26 }, dryer: { cy: 58, bezel: 36, glass: 27 } };
const drawnGeom = k => { const d = DOOR[k], y = d.cy / 1.4;
  return { ratio: "100/140", glass: { x: 50, y, w: d.glass * 2, h: d.glass * 2 / 1.4, r: "50%" }, ring: { x: 50, y, d: (d.bezel + 1.6) / 0.48 },
    lcd: { x: 29.6, y: 4, w: 23.8, h: 6.6 }, door: { x: 7.5, y } }; };
const GEOM = {
  drawn: { washer: drawnGeom("washer"), dryer: drawnGeom("dryer") },
  // your own pictures (images: option), 600 x 850
  custom: {
    washer: { ratio: "600/850", glass: { x: 49.67, y: 41.41, w: 62, h: 43.76, r: "50%" }, ring: { x: 49.67, y: 41.41, d: 79.3 }, lcd: { x: 62.33, y: 1.18, w: 31.83, h: 7.53 },
              door: { x: 6, y: 74 } },
    dryer:  { ratio: "600/850", glass: { x: 49.67, y: 41.41, w: 64, h: 45.18, r: "50%" }, ring: { x: 49.67, y: 41.41, d: 81.3 }, lcd: { x: 62.67, y: 2.59, w: 31.33, h: 7.76 },
              door: { x: 6, y: 70 } },
  },
};

const machineSVG = (dryer, finish) => {
  const { cy, bezel, glass } = DOOR[dryer ? "dryer" : "washer"], hl = bezel - 2.6;
  const keys = [7, 10.5, 14, 17.5, 21, 24.5];
  const svg = `<svg class="machine" viewBox="0 0 100 140" aria-hidden="true">
  <defs><linearGradient id="body" x1="0" x2="1"><stop offset="0" stop-color="#e4e6e9"/><stop offset=".1" stop-color="#f5f6f7"/><stop offset=".9" stop-color="#f5f6f7"/><stop offset="1" stop-color="#dadde1"/></linearGradient>
    <linearGradient id="trim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f3f5"/><stop offset="1" stop-color="#e2e4e7"/></linearGradient>
    <linearGradient id="panel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d2f33"/><stop offset="1" stop-color="#17181b"/></linearGradient>
    <radialGradient id="knob" cx=".4" cy=".35"><stop offset="0" stop-color="#4c4f54"/><stop offset="1" stop-color="#121315"/></radialGradient>
    <radialGradient id="gasket" cx=".42" cy=".38" r=".62"><stop offset=".62" stop-color="#25272b"/><stop offset="1" stop-color="#0b0c0e"/></radialGradient></defs>
  <rect x="1" y="1" width="98" height="138" rx="2.4" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <rect x="1.3" y="1.3" width="97.4" height="17" rx="2.2" fill="url(#trim)"/>
  <rect x="1.2" y="18.2" width="97.6" height=".35" fill="#cbced2"/>
  <rect x="3" y="3.4" width="94" height="12.2" rx="1.6" fill="url(#panel)"/>
  <rect x="67" y="3.4" width="30" height="12.2" rx="1.6" fill="#1c1d20"/><rect x="67" y="3.4" width=".35" height="12.2" fill="#3b3e43"/>
  <rect x="86.6" y="5.6" width="5.8" height="3.8" rx=".7" fill="none" stroke="#868b91" stroke-width=".35"/>
  <rect x="78.8" y="11" width="13.6" height=".6" rx=".3" fill="#5c6166"/><rect x="82.8" y="12.5" width="9.6" height=".5" rx=".25" fill="#4a4e53"/>
  ${keys.map(x => `<circle cx="${x}" cy="7.4" r=".75" fill="#64696f"/><rect x="${x - 1.1}" y="11.2" width="2.2" height=".55" rx=".27" fill="#474b50"/>`).join("")}
  <rect x="29.4" y="5.4" width="24.2" height="9.6" rx="1" fill="#0a0b0d" stroke="#3a3d42" stroke-width=".3"/>
  <circle cx="60.2" cy="9.5" r="4.4" fill="url(#knob)" stroke="#5a5e64" stroke-width=".35"/><circle cx="60.2" cy="9.5" r="3.1" fill="#191a1d"/>
  <rect x="59.9" y="6.6" width=".6" height="1.6" rx=".3" fill="#9ba1a7"/>
  ${dryer ? `<rect x="4" y="102" width="92" height="33" rx="1.4" fill="none" stroke="#cdd0d4" stroke-width=".5"/>
  ${Array.from({ length: 30 }, (_, i) => `<rect x="${(9.4 + i * 2.75).toFixed(2)}" y="129" width="1.1" height="5" rx=".5" fill="#b3b8bd"/>`).join("")}`
          : `<circle cx="18" cy="131.6" r="3.9" fill="url(#trim)" stroke="#c2c6ca" stroke-width=".45"/><circle cx="18" cy="131.6" r="2.9" fill="none" stroke="#d5d8db" stroke-width=".3"/>`}
  <rect x="1" y="136.6" width="98" height="2.4" rx="1" fill="#d2d5d9"/>
  <circle cx="50.7" cy="${cy + 1}" r="${bezel + .5}" fill="#000000" opacity=".16"/>
  <circle cx="50" cy="${cy}" r="${bezel}" fill="url(#gasket)"/>
  <circle cx="50" cy="${cy}" r="${bezel - 1.3}" fill="none" stroke="#33363b" stroke-width=".6"/>
  <path d="M ${50 - hl} ${cy} A ${hl} ${hl} 0 0 1 50 ${cy - hl}" fill="none" stroke="#ffffff" stroke-opacity=".14" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="50" cy="${cy}" r="${glass + 1.6}" fill="#17191c" stroke="#3a3e44" stroke-width=".5"/>
  <circle cx="50" cy="${cy}" r="${glass}" fill="#2a2f35"/>
</svg>`;
  return finish && finish !== "white" ? finishSVG(svg, finish) : svg;
};

// a laundry machine: a washer when it has temperature or spin, a washer-dryer when it also dries, else a dryer
function laundryKind(ents, h) {
  if (deviceKind(ents, h) !== "laundry") return null;
  const find = (domain, tk) => ents.find(e => e.translation_key === tk && e.entity_id.startsWith(domain + "."));
  const phases = h.states[find("sensor", "cycle_phase")?.entity_id]?.attributes?.options || [];
  const dries = phases.some(p => DRY_PHASES.includes(p));
  if (find("select", "spin_speed") || find("select", "temperature")) return dries ? "washer_dryer" : "washer";
  return phases.length && !dries ? null : "dryer";
}

class Laundry extends Cycle {
  static images = true;
  static dryer = false;
  // the first washer (or dryer); a washer-dryer when there's none
  static device(byDev, h, c) {
    const kinds = Object.keys(byDev).map(d => [d, laundryKind(byDev[d], h)]);
    return (kinds.find(([, x]) => x === c.appliance) || kinds.find(([, x]) => x === "washer_dryer"))?.[0];
  }
  get geom() { return GEOM[this.config.style][this.config.appliance]; }
  cardClass() { return this.config.style; }
  picStyle() { return `--ratio:${this.geom.ratio};--drum:url('${cssUrl(cardImg(this.config, "laundry-drum.webp"))}')`; }

  // the machine drawn (or your own picture), with the turning drum behind the glass, the ring, the display and the door
  draw() {
    const c = this.config, dryer = this.constructor.dryer, g = this.geom;
    return `${c.style === "custom" ? `<img class="machine" src="${esc(cardImg(c, dryer ? "dryer.svg" : "washer.svg"))}" alt="">` : machineSVG(dryer, c.finish)}
    <div class="at glass" style="left:${g.glass.x}%;top:${g.glass.y}%;width:${g.glass.w}%;height:${g.glass.h}%;border-radius:${g.glass.r}">
      <div class="fx"><div class="load"></div><div class="${dryer ? "heat" : "water"}"></div></div>
      <div class="shine"></div>
      <div class="phase" id="phase"></div>
    </div>
    <div class="at ring" style="left:${g.ring.x}%;top:${g.ring.y}%;width:${g.ring.d}%">
      <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="48" pathLength="100"/>
        <circle class="bar" id="bar" cx="50" cy="50" r="48" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
    </div>
    <div class="lcd" style="left:${g.lcd.x}%;top:${g.lcd.y}%;width:${g.lcd.w}%;height:${g.lcd.h}%"><span class="t" id="lcd">--:--</span><span class="s" id="lcdS"></span></div>
    <div class="at icon" id="door" style="left:${g.door.x}%;top:${g.door.y}%"><ha-icon icon="mdi:lock-open-variant"></ha-icon></div>`;
  }

  read(ids) {
    const t = this.cycle(ids), L = this.L, picks = this.config.selects && t.powered && t.remote;
    return { main: ids.appliance_state, pill: t.pill, tone: t.cool && !t.alarm && !t.offline ? "cool" : this.tone(t),
      cls: { on: t.active && !t.delayed, paused: t.paused, off: !t.active && !t.done, fin: t.done, cool: t.cool },
      buttons: this.buttons(ids, t),
      selects: picks ? [t.pickProgram && this.sel(ids.care_program, L.programme, { sort: true }),
        t.pickOptions && this.sel(ids.temperature, L.temp), t.pickOptions && this.sel(ids.spin_speed, L.spin)] : [],
      hint: this.hint(ids, t), rows: t.rows,
      paint: r => {
        r.getElementById("phase").textContent = t.done ? L.finished : t.paused ? t.pill : t.phase;
        this.paintDoor(r, t);
      },
      tick: r => {
        const p = this.clock(t), bar = r.getElementById("bar");
        bar.style.strokeDashoffset = String(100 - p.pct); bar.style.opacity = p.pct > 0 ? 1 : 0;
        r.getElementById("lcd").textContent = p.lcd;
        r.getElementById("lcdS").textContent = p.sub;
      } };
  }

  // the door: locked while a cycle is under way; open or closed too when the machine has a door sensor
  paintDoor(r, t) {
    const L = this.L, el = r.getElementById("door"), open = t.door?.state === "on";
    el.querySelector("ha-icon").setAttribute("icon", open ? "mdi:door-open" : t.active ? "mdi:lock" : t.door ? "mdi:door-closed" : "mdi:lock-open-variant");
    el.classList.toggle("lit", t.active && !open);
    el.classList.toggle("warn", open);
    el.title = open ? L.doorOpen : t.active ? L.doorLocked : t.door ? L.doorClosed : L.doorUnlocked;
  }
}

class Washer extends Laundry {
  static colour = "#4fb3ff";
  static label = "Washer / washer-dryer";
  static icons = [["washer", () => machineSVG(false), "0 0 100 140"]];
}

class Dryer extends Laundry {
  static colour = "#ffb44f";
  static label = "Tumble dryer";
  static dryer = true;
  static icons = [["dryer", () => machineSVG(true), "0 0 100 140"]];
}

// ==== Dishwashers ====
// Entities: the washers' care entities (appliance_state, cycle_phase, care_program, time_left, door_state, buttons ...);
// a dishwasher is told from a washer by its programmes (dish_...) or its phases.

const dishwasherSVG = finish => finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}
    <linearGradient id="keeptub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7afb8"/><stop offset="1" stop-color="#596069"/></linearGradient></defs>
  <rect x="1" y="1" width="98" height="138" rx="2.4" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <rect x="3" y="3.4" width="94" height="12.2" rx="1.6" fill="url(#keeppanel)"/>
  ${[8, 12, 16, 20, 24].map(x => `<circle cx="${x}" cy="9.5" r=".8" fill="#64696f"/>`).join("")}
  <rect x="36" y="5.2" width="28" height="9.8" rx="1" fill="#0a0b0d" stroke="#3a3d42" stroke-width=".3"/>
  <text class="disp" id="glcd" x="50" y="11.6" font-size="5.2" text-anchor="middle">--:--</text>
  <rect x="38" y="13.3" width="24" height=".7" rx=".35" fill="#2a2d31"/><rect class="prog" id="gprog" x="38" y="13.3" width="0" height=".7" rx=".35"/>
  <circle cx="88" cy="9.5" r="3" fill="url(#keepknob)" stroke="#5a5e64" stroke-width=".3"/><circle class="led" cx="88" cy="9.5" r=".9"/>
  <g class="shut">
    <rect class="doorline" x="3" y="18.6" width="94" height="112.4" rx="1.6" fill="url(#body)" stroke="#cdd0d4" stroke-width=".4"/>
    <rect x="30" y="21" width="40" height="3.4" rx="1.7" fill="#c3c7cc"/><rect x="31.5" y="22.7" width="37" height="1" rx=".5" fill="#9fa5ab"/>
    <rect x="45" y="31" width="10" height="1" rx=".5" fill="#bfc3c8"/>
  </g>
  <g class="opened">
    <rect x="3" y="18.6" width="94" height="78" rx="1.6" fill="url(#keeptub)"/>
    <rect x="8" y="44" width="84" height=".8" fill="#2f3439"/><rect x="8" y="74" width="84" height=".8" fill="#2f3439"/>
    ${[16, 24, 32, 40, 48].map(x => `<rect x="${x}" y="27" width="2.2" height="17" rx="1" fill="#eef1f4" fill-opacity=".85"/>`).join("")}
    ${[58, 70, 82].map(x => `<rect x="${x}" y="34" width="8" height="10" rx="2" fill="#dfe7ee" fill-opacity=".8"/>`).join("")}
    ${[16, 30, 44, 58, 72].map(x => `<ellipse cx="${x + 6}" cy="60" rx="5.4" ry="14" fill="#f3f5f7" fill-opacity=".9" stroke="#b9c0c7" stroke-width=".4"/>`).join("")}
    <path class="doorline" d="M 3 96.6 L 97 96.6 L 99 131 L 1 131 Z" fill="url(#body)" stroke="#cdd0d4" stroke-width=".4"/>
  </g>
  <rect x="1" y="132" width="98" height="7" rx="1" fill="#2a2c30"/>
  <rect class="beam" x="22" y="134.6" width="56" height="1.8" rx=".9"/>
</svg>`, finish);

class Dishwasher extends Cycle {
  static colour = "#58c9e8";
  static label = "Dishwasher";
  static icons = [["dishwasher on", () => dishwasherSVG().replace(">--:--<", ">1:12<"), "0 0 100 140"]];

  draw() { return dishwasherSVG(this.config.finish); }

  read(ids) {
    const t = this.cycle(ids), L = this.L, picks = this.config.selects && t.powered && t.remote && t.pickProgram;
    return { main: ids.appliance_state, pill: t.pill, tone: this.tone(t),
      cls: { on: t.running, paused: t.paused, fin: t.done, off: !t.active && !t.done, dopen: t.door?.state === "on" },
      buttons: this.buttons(ids, t),
      selects: picks ? [this.sel(ids.care_program, L.programme, { sort: true })] : [],
      hint: this.hint(ids, t),
      rows: t.rows.map(([a, v]) => [a === L.door ? L.door2 : a, v]),
      tick: r => {
        const p = this.clock(t);
        r.getElementById("glcd").textContent = !isNaN(p.left) ? hm(p.left) : t.done ? L.end : "--:--";
        r.getElementById("gprog").setAttribute("width", (24 * p.pct / 100).toFixed(2));
      } };
  }
}

// =====================================================================================================================
// 4. TASTE: ovens, hobs, hoods and fridge freezers
// =====================================================================================================================

// ==== Ovens ====
// Entities: appliance_state, oven_program, target_temperature (number), display_temperature, food_probe_*, cavity_light,
// door_state, time_left, running_time, start / stop buttons; a structured oven has the same per cavity, with the
// cavity in front of the translation key (upperoven_..., bottomoven_...).

const ovenSVG = finish => finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}
    <linearGradient id="keepdoor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1f22"/><stop offset="1" stop-color="#0d0e10"/></linearGradient>
    <radialGradient id="keepheat" cx=".5" cy=".55" r=".7"><stop offset="0" stop-color="#ffb347" stop-opacity=".95"/><stop offset=".6" stop-color="#ff6a1f" stop-opacity=".55"/><stop offset="1" stop-color="#7a1d00" stop-opacity="0"/></radialGradient>
    <radialGradient id="keeplamp" cx=".5" cy=".2" r=".9"><stop offset="0" stop-color="#fff1c9"/><stop offset="1" stop-color="#c79a52" stop-opacity=".3"/></radialGradient>
    <clipPath id="ovwin"><rect x="16" y="35" width="68" height="52" rx="3"/></clipPath></defs>
  ${ROOM}
  <rect class="bg" x="3" y="4" width="94" height="98" rx="2" fill="#191a1d"/>
  <rect x="6" y="7" width="88" height="92" rx="1.8" fill="#121315" stroke="#3a3d42" stroke-width=".4"/>
  <rect x="6" y="7" width="88" height="14" rx="1.8" fill="url(#trim)"/>
  <circle cx="16" cy="14" r="4.2" fill="url(#keepknob)" stroke="#5a5e64" stroke-width=".35"/><rect x="15.7" y="10.6" width=".6" height="1.8" rx=".3" fill="#9ba1a7"/>
  <circle cx="84" cy="14" r="4.2" fill="url(#keepknob)" stroke="#5a5e64" stroke-width=".35"/><rect x="83.7" y="10.6" width=".6" height="1.8" rx=".3" fill="#9ba1a7"/>
  <rect x="32" y="9.2" width="36" height="9.6" rx="1" fill="#0a0b0d" stroke="#3a3d42" stroke-width=".3"/>
  <text class="disp" id="glcd" x="44" y="16.1" font-size="5.6" text-anchor="middle">--</text>
  <text class="disp2" id="glcd2" x="60.5" y="13.3" font-size="3.3" text-anchor="middle"></text><text class="disp2" id="glcd3" x="60.5" y="17.4" font-size="3.3" text-anchor="middle"></text>
  <rect class="doorline" x="7.5" y="23" width="85" height="74.5" rx="1.4" fill="url(#keepdoor)" stroke="#2c2f33" stroke-width=".5"/>
  <rect x="13" y="25.6" width="74" height="2.8" rx="1.4" fill="url(#trim)"/>
  <rect x="16" y="35" width="68" height="52" rx="3" fill="#0b0c0e"/>
  <g clip-path="url(#ovwin)">
    <rect x="16" y="35" width="68" height="52" fill="#16181b"/>
    <rect class="ovlamp" x="16" y="35" width="68" height="52" fill="url(#keeplamp)"/>
    <g class="ovfan" ><circle cx="50" cy="61" r="9" fill="none" stroke="#2f3236" stroke-width=".8"/>
      ${[0, 60, 120, 180, 240, 300].map(a => `<path d="M 50 61 Q 53 56 50 53" fill="none" stroke="#3b3f44" stroke-width="1" transform="rotate(${a} 50 61)"/>`).join("")}</g>
    <rect x="16" y="50" width="68" height=".7" fill="#3a3d42"/><rect x="16" y="72" width="68" height=".7" fill="#3a3d42"/>
    <rect x="30" y="68.6" width="40" height="3.4" rx="1.2" fill="#2b2e33"/>
    <rect class="ovglow" x="16" y="35" width="68" height="52" fill="url(#keepheat)"/>
    <path d="M 16 35 L 44 35 L 22 87 L 16 87 Z" fill="#ffffff" opacity=".05"/>
  </g>
  <rect x="16" y="35" width="68" height="52" rx="3" fill="none" stroke="#2c2f33" stroke-width=".8"/>
  <rect x="3" y="104" width="94" height="32" rx="2" fill="#191a1d"/>
</svg>`, finish);

class Oven extends Appliance {
  static colour = "#ff8a3d";
  static label = "Oven";
  static icons = [["oven on lamp", () => ovenSVG().replace('text-anchor="middle">--<', 'text-anchor="middle">180°<'), "5 6 90 93", "--heat:.8"]];

  draw() { return ovenSVG(this.config.finish); }

  read(ids) {
    const L = this.L, c = this.config, h = this.hass;
    // the cavity shown: the one chosen, else the first one found
    const p = c.cavity !== "auto" ? `${c.cavity}oven_` :
      (["", "upperoven_", "bottomoven_"].find(x => ids[x + "appliance_state"] || ids[x + "oven_program"] || ids[x + "display_temperature"]) ?? "");
    const id = x => ids[p + x], v = x => this.st(id(x))?.state ?? null;
    const { offline, st, text } = this.status(ids, id("appliance_state"));
    const running = st === "running", active = ACTIVE.includes(st), done = st === "end_of_cycle";
    const remote = this.st(ids.remote_control)?.state === "enabled";
    const unit = h.states[id("target_temperature")]?.attributes?.unit_of_measurement || h.states[id("display_temperature")]?.attributes?.unit_of_measurement || "°C";
    const cur = parseFloat(v("display_temperature")), target = parseFloat(v("target_temperature"));
    const lamp = h.states[id("cavity_light")], door = this.st(id("door_state"));

    const buttons = [];
    if (!offline && remote) buttons.push(
      ["ready_to_start", "idle", "off", "paused"].includes(st) && this.usable(id("startBtn")) &&
        btn("start", "mdi:play", st === "paused" ? L.resume : L.start, this.press(id("startBtn"))),
      ["paused", "running", "end_of_cycle", "delayed_start"].includes(st) && this.usable(id("stopBtn")) &&
        btn("stop", "mdi:stop", L.stop, this.press(id("stopBtn")), { confirm: L.askStop(this.card._title) }));
    buttons.push(this.lampButton(lamp, offline));
    const selects = c.selects && !offline && remote
      ? [!running && this.sel(id("oven_program"), L.programme, { sort: true }), this.num(id("target_temperature"), L.temp)] : [];

    const left = toSeconds(this.st(id("time_left"))), ends = this.ends(running && !isNaN(left) ? left : NaN);
    const prog = v("oven_program");
    const rows = [[L.programme, prog ? this.say(id("oven_program"), prog) : "—"],
      [L.temp, `${tfmt(cur, unit)}${isNaN(target) ? "" : ` → ${tfmt(target, unit)}`}`]];
    if (running && ends) rows.push([L.ends, hhmm(new Date(ends), h)]);
    else if (running && this.st(id("running_time"))) rows.push([L.time, hm(toSeconds(this.st(id("running_time"))))]);
    else rows.push([L.status, text]);
    if (v("food_probe_state") === "on") rows.push([L.probe, tfmt(parseFloat(v("food_probe_temperature")), unit)]);
    else if (door) rows.push([L.door2, door.state === "on" ? L.open : L.closed]);

    const heat = running ? clamp((cur || 0) / (target || 200), .25, 1) : 0;
    return { main: id("appliance_state"), pill: text, tone: offline || st === "alarm" ? "bad" : active ? "run" : done ? "done" : "",
      cls: { on: running, paused: st === "paused", fin: done, off: !active && !done, lamp: lamp?.state === "on", dopen: door?.state === "on" },
      vars: { "--heat": heat.toFixed(2) }, buttons, selects,
      hint: !offline && st && st !== "off" && !remote && ids.remote_control ? L.remoteOff : "",
      rows,
      tick: r => {
        const s = ends ? Math.max(0, (ends - Date.now()) / 1000) : NaN;
        // the cavity's temperature now, the one it's heading for and the time left
        r.getElementById("glcd").textContent = offline ? "--" : deg(cur);
        r.getElementById("glcd2").textContent = !offline && st && st !== "off" && !isNaN(target) ? `→${deg(target)}` : "";
        r.getElementById("glcd3").textContent = done ? L.end : !isNaN(s) ? hm(s) : "";
      } };
  }
}

// ==== Hobs ====
// Entities: hobzoneN_pot_detected, hobzoneN_zone_residual_heat_state, the child_lock switch, the hood_fan_speed /
// hood_state selects (hob-to-hood) and hob_hood_window_notification.

// hob zones: the usual four of different sizes, else a grid
const hobZones = n => {
  if (n === 4) return [[31, 33, 15], [71, 30, 11.5], [29, 72, 11.5], [69, 69, 16]];
  const cols = n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols), w = 80 / cols, hgt = 76 / rows;
  return Array.from({ length: n }, (_, i) => [10 + w * (i % cols + .5), 12 + hgt * (Math.floor(i / cols) + .5), Math.min(w, hgt) * .38]);
};
const hobSVG = n => `<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs><linearGradient id="hstone" x1="0" y1="0" x2="1" y2="1"><stop class="sa" offset="0" stop-color="#46433f"/><stop class="sb" offset="1" stop-color="#2d2b28"/></linearGradient>
    <linearGradient id="hglass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c1d20"/><stop offset=".5" stop-color="#0c0d0e"/><stop offset="1" stop-color="#151618"/></linearGradient>
    <radialGradient id="zheat"><stop offset="0" stop-color="#ff5a1f" stop-opacity=".9"/><stop offset=".7" stop-color="#d4220e" stop-opacity=".55"/><stop offset="1" stop-color="#8a0c00" stop-opacity="0"/></radialGradient>
    <radialGradient id="pan" cx=".4" cy=".35"><stop offset="0" stop-color="#8b9097"/><stop offset=".85" stop-color="#4b4f55"/><stop offset="1" stop-color="#2c2f33"/></radialGradient></defs>
  <rect class="bg" width="100" height="140" rx="6" fill="url(#hstone)"/>
  <rect x="6" y="8" width="88" height="96" rx="3.4" fill="url(#hglass)" stroke="#4a4d52" stroke-width=".5"/>
  <path d="M 6 8 L 40 8 L 12 104 L 6 104 Z" fill="#ffffff" opacity=".03"/>
  ${hobZones(n).map(([x, y, r], i) => `<g>
    <circle class="zglow" id="zg${i}" cx="${x}" cy="${y}" r="${r * 1.12}" fill="url(#zheat)" opacity="0"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#55595f" stroke-width=".5"/>
    <circle cx="${x}" cy="${y}" r="${r * .62}" fill="none" stroke="#3a3d42" stroke-width=".35"/>
    <g class="zpot" id="zp${i}" opacity="0"><rect x="${x + r * .8}" y="${y - 1.3}" width="${r * .75}" height="2.6" rx="1.3" fill="#2a2d31"/>
      <circle cx="${x}" cy="${y}" r="${r * .9}" fill="url(#pan)" stroke="#9aa0a6" stroke-width=".5"/><circle cx="${x}" cy="${y}" r="${r * .7}" fill="none" stroke="#ffffff" stroke-opacity=".12" stroke-width=".5"/></g>
    <text class="zh" id="zh${i}" x="${x + r * .72}" y="${y + r * .95}" font-size="4.6" opacity="0">H</text></g>`).join("")}
  <rect x="22" y="94.5" width="56" height=".6" rx=".3" fill="#3f4247"/>
  ${[26, 36, 46, 56, 66, 76].map(x => `<circle cx="${x}" cy="94.8" r=".7" fill="#4a4e53"/>`).join("")}
  <circle cx="13" cy="94.8" r="1.6" fill="none" stroke="#4a4e53" stroke-width=".4"/><circle class="led" cx="87" cy="94.8" r="1.3"/>
</svg>`;

class Hob extends Appliance {
  static colour = "#ff6a4f";
  static label = "Hob";
  static icons = [["hob on", () => lit(lit(lit(hobSVG(4), "zg0", ".9"), "zp0", "1"), "zg3", ".55"), "5 7 90 98"]];

  // the number of zones
  shape(ids) { return Math.max(0, ...Object.keys(ids).map(t => +(/^hobzone(\d+)_/.exec(t)?.[1] || 0))) || 4; }
  draw(n) { return hobSVG(n); }

  read(ids) {
    const L = this.L, h = this.hass, n = this.shape(ids);
    const { offline, st, text } = this.status(ids);
    const rcOK = RC_OK.includes(this.st(ids.remote_control)?.state);
    const zones = Array.from({ length: n }, (_, i) => ({ pot: this.st(ids[`hobzone${i + 1}_pot_detected`])?.state === "on",
      heat: this.st(ids[`hobzone${i + 1}_zone_residual_heat_state`])?.state || "no" }));
    const lock = h.states[ids.child_lock], locked = lock?.state === "on";
    const buttons = [lock && !offline && rcOK && lock.state !== "unavailable" &&
      btn("lock", locked ? "mdi:lock" : "mdi:lock-open-variant", L.childLock, () => this.call("switch", "toggle", { entity_id: lock.entity_id }), { on: locked })];
    const selects = this.config.selects && !offline && rcOK
      ? [this.sel(ids.hood_fan_speed, L.hoodFan, { order: HOOD_ORDER, kind: "hfan" }), this.sel(ids.hood_state, L.hoodMode, { kind: "hstate" })] : [];
    const hot = zones.map((z, i) => z.heat !== "no" ? i + 1 : 0).filter(Boolean), used = zones.filter(z => z.pot).length;
    const rows = [[L.status, text], [L.zones, `${used} / ${n}`], [L.residual, hot.length ? hot.map(i => `${L.zone} ${i}`).join(" · ") : L.none]];
    const hoodFan = this.st(ids.hood_fan_speed);
    if (hoodFan) rows.push([L.hoodFan, this.say(ids.hood_fan_speed, hoodFan.state, "hfan")]);
    else if (lock) rows.push([L.childLock, locked ? L.on : L.off]);
    const win = this.st(ids.hob_hood_window_notification)?.state, running = st === "running";
    return { main: ids.appliance_state, pill: text, tone: offline || st === "alarm" ? "bad" : running ? "run" : "",
      cls: { on: running, off: !running }, buttons, selects,
      hint: win && !["none", "no", "off", "not_required"].includes(win) ? this.say(ids.hob_hood_window_notification, win) : "",
      rows,
      paint: r => zones.forEach((z, i) => {
        const glow = { high: 1, middle: .7, low: .45 }[z.heat] ?? 0;
        r.getElementById(`zg${i}`).setAttribute("opacity", String(running && z.pot ? Math.max(glow, .85) : glow));
        r.getElementById(`zp${i}`).setAttribute("opacity", z.pot ? "1" : "0");
        r.getElementById(`zh${i}`).setAttribute("opacity", z.heat !== "no" && !z.pot ? "1" : "0");
      }) };
  }
}

// ==== Cooker hoods ====
// Entities: the hood_fan_speed select, the hood_light light and hood_filter_charcoal_enabled.

const HOOD_ORDER = ["off", "breeze", "low", "medium", "high", "boost"];

const hoodSVG = finish => finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}
    <linearGradient id="keepcone" x1="0" y1="0" x2="0" y2="1"><stop id="hc0" offset="0" stop-color="#fff3d6" stop-opacity=".45"/><stop id="hc1" offset="1" stop-color="#fff3d6" stop-opacity="0"/></linearGradient></defs>
  ${ROOM}
  ${[14, 28, 42, 56, 70].map(y => `<rect x="0" y="${y}" width="100" height=".3" fill="#ffffff" fill-opacity=".04"/>`).join("")}
  <rect x="39" y="0" width="22" height="34" fill="url(#trim)" stroke="#b9bdc2" stroke-width=".4"/>
  <g class="hdflow">${[26, 18, 10].map(y => `<path d="M 45 ${y + 3} L 50 ${y} L 55 ${y + 3}" fill="none" stroke="#5b6066" stroke-width="1.2" stroke-linecap="round"/>`).join("")}</g>
  <path d="M 9 50 L 24 34 L 76 34 L 91 50 Z" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <rect x="9" y="49" width="82" height="4.5" rx="1" fill="url(#trim)" stroke="#b9bdc2" stroke-width=".4"/>
  ${[0, 1, 2, 3, 4].map(i => `<circle class="hdl" id="hl${i}" cx="${64 + i * 5}" cy="51.2" r=".9"/>`).join("")}
  <rect x="14" y="49.4" width="26" height="3.6" rx=".7" fill="#0d0e10" stroke="#3a3d42" stroke-width=".2"/>
  <text class="disp" id="hdisp" x="27" y="52.1" font-size="2.7" text-anchor="middle"></text>
  <path class="hdcone" d="M 22 54 L 78 54 L 94 92 L 6 92 Z" fill="url(#keepcone)"/>
  <rect class="hdlamp" x="22" y="53.5" width="56" height="1.1" rx=".55"/>
  <g class="hdsteam">${[42, 50, 58].map((x, i) => `<path d="M ${x} 76 q -2.5 -5 0 -9 q 2.5 -4 0 -8" fill="none" stroke="#ffffff" stroke-opacity=".28" stroke-width="1" stroke-linecap="round" style="animation-delay:${i * .6}s"/>`).join("")}</g>
  <rect x="38" y="78" width="24" height="12" rx="2" fill="#5d6166"/><rect x="36" y="77" width="28" height="2.2" rx="1.1" fill="#6f747a"/>
  <rect x="0" y="91" width="100" height="3.6" fill="#55504a"/><rect class="floor" x="0" y="94.6" width="100" height="45.4" rx="0" fill="#1f2124"/>
</svg>`, finish);

class Hood extends Appliance {
  static colour = "#b9a6ff";
  static label = "Cooker hood";
  static icons = [["hood lamp", () => hoodSVG(), "7 0 86 57"]];

  draw() { return hoodSVG(this.config.finish); }

  read(ids) {
    const L = this.L, h = this.hass;
    const { offline, st, text } = this.status(ids);
    const rcOK = RC_OK.includes(this.st(ids.remote_control)?.state);
    const lamp = h.states[ids.hood_light], lit = lamp?.state === "on";
    const level = this.st(ids.hood_fan_speed)?.state ?? null, idx = HOOD_ORDER.indexOf(level);
    const fan = !offline && !!level && level !== "off";
    const buttons = [this.lampButton(lamp, offline),
      fan && rcOK && btn("fanoff", "mdi:fan-off", L.fanOff, () => this.call("select", "select_option", { entity_id: ids.hood_fan_speed, option: "off" }))];
    const selects = this.config.selects && !offline && rcOK ? [this.sel(ids.hood_fan_speed, L.fan, { order: HOOD_ORDER, kind: "hfan" })] : [];
    // the light: its colour temperature tints the beam, its brightness sets how strong it is
    const bri = lit && lamp.attributes.brightness != null ? Math.round(lamp.attributes.brightness / 2.55) : NaN;
    const kel = lit ? lamp.attributes.color_temp_kelvin : null;
    const rows = [[L.status, text], [L.fan, level ? this.say(ids.hood_fan_speed, level, "hfan") : "—"]];
    if (lamp) rows.push([L.light, lit ? [L.on, isNaN(bri) ? "" : `${bri} %`, kel ? `${kel} K` : ""].filter(Boolean).join(" · ") : L.off]);
    const coal = this.st(ids.hood_filter_charcoal_enabled);
    if (coal) rows.push([L.charcoal, coal.state === "on" ? L.yes : L.no]);
    return { main: ids.hood_fan_speed || ids.appliance_state, pill: text, tone: offline ? "bad" : fan ? "run" : "",
      cls: { on: fan, fan, lamp: lit, off: !fan }, vars: { "--spd": `${(2.6 - Math.max(0, idx - 1) * .45).toFixed(2)}s` },
      buttons, selects, hint: !offline && !rcOK && ids.remote_control && st && st !== "off" ? L.remoteOff : "", rows,
      paint: r => {
        for (let i = 0; i < 5; i++) r.getElementById(`hl${i}`).classList.toggle("lit", fan && i < idx);
        const col = kel ? kelvinRGB(kel) : "#fff3d6";
        for (const id of ["hc0", "hc1"]) r.getElementById(id).setAttribute("stop-color", col);
        r.querySelector(".hdcone").style.opacity = lit ? String(isNaN(bri) ? 1 : .3 + .7 * bri / 100) : "";
        r.querySelector(".hdlamp").style.fill = lit ? col : "";
        r.getElementById("hdisp").textContent = lit ? [isNaN(bri) ? L.on : `${bri}%`, kel ? `${kel}K` : ""].filter(Boolean).join(" ") : lamp ? L.off : "";
      } };
  }
}

// ==== Fridge freezers ====
// Entities: fridge_ / freezer_ / extracavity_ / icemaker_appliance_state, *_door_state, fridge_ / freezer_target_temperature
// (numbers), extracavity_target_temperature, filter_state_water / filter_state_air.

const FRIDGE_CAVS = ["fridge", "freezer", "extracavity", "icemaker"];

const fridgeSVG = (finish, extra, lines = 2) => {
  const fz = extra ? 101 : 88;          // where the freezer door starts
  const n = Math.max(1, lines);
  return finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}
    <linearGradient id="keepcold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef6fb"/><stop offset="1" stop-color="#b9cfdc"/></linearGradient>
    <linearGradient id="keepfrost" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3eef6"/><stop offset="1" stop-color="#a9c2d3"/></linearGradient></defs>
  <rect x="8" y="1" width="84" height="138" rx="3" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <g class="frI"><rect x="9.5" y="2.5" width="81" height="${fz - 5}" rx="2" fill="url(#keepcold)"/>
    ${[22, 42, 62].map(y => `<rect x="11" y="${y}" width="78" height=".8" fill="#8fa7b6"/>`).join("")}
    <rect x="20" y="10" width="7" height="12" rx="2" fill="#7fb7d8" fill-opacity=".7"/><rect x="62" y="30" width="16" height="12" rx="2" fill="#ffb27a" fill-opacity=".6"/>
    <rect x="28" y="51" width="22" height="11" rx="2" fill="#a3d39c" fill-opacity=".6"/></g>
  <g class="frD"><rect class="doorline" x="9" y="2" width="82" height="${(extra ? 70 : 84)}" rx="2.4" fill="url(#body)" stroke="#cdd0d4" stroke-width=".4"/>
    <rect x="83" y="10" width="2.6" height="${extra ? 36 : 44}" rx="1.3" fill="url(#trim)" stroke="#b9bdc2" stroke-width=".35"/>
    <rect x="16" y="9" width="30" height="${(3 + n * 4.8).toFixed(1)}" rx="1.6" fill="#0d0e10" stroke="#3a3d42" stroke-width=".3"/>
    ${Array.from({ length: n }, (_, i) => `<text class="disp2" id="gtl${i}" x="18" y="${(14 + i * 4.8).toFixed(1)}" font-size="2.7"></text>
    <text class="disp" id="gtv${i}" x="44" y="${(14.2 + i * 4.8).toFixed(1)}" font-size="3.9" text-anchor="end">--</text>`).join("")}</g>
  ${extra ? `<g class="xD"><rect class="doorline" x="9" y="73.5" width="82" height="25" rx="2" fill="url(#body)" stroke="#cdd0d4" stroke-width=".4"/>
    <rect x="35" y="76" width="30" height="2.4" rx="1.2" fill="url(#trim)" stroke="#b9bdc2" stroke-width=".35"/></g>` : ""}
  <g class="fzI"><rect x="9.5" y="${fz + .5}" width="81" height="${136 - fz}" rx="2" fill="url(#keepfrost)"/>
    <rect x="11" y="${fz + 16}" width="78" height=".8" fill="#8fa7b6"/></g>
  <g class="fzD"><rect class="doorline" x="9" y="${fz}" width="82" height="${137 - fz}" rx="2.4" fill="url(#body)" stroke="#cdd0d4" stroke-width=".4"/>
    <rect x="30" y="${fz + 3}" width="40" height="2.6" rx="1.3" fill="url(#trim)" stroke="#b9bdc2" stroke-width=".35"/></g>
</svg>`, finish);
};

class Fridge extends Appliance {
  static colour = "#7fd4ff";
  static label = "Fridge / freezer";
  static icons = [["fridge", () => fridgeSVG("white", false, 2).replace(/(id="gtv0"[^>]*>)--</, "$14°<").replace(/(id="gtv1"[^>]*>)--</, "$1−18°<"), "7 0 86 140"]];

  // the drawing: with or without the extra drawer, and one display line per compartment with a temperature
  shape(ids) {
    return (ids.extracavity_appliance_state || ids.extracavity_door_state || ids.extracavity_target_temperature ? "x" : "-")
      + FRIDGE_CAVS.filter(x => ids[`${x}_target_temperature`]).length;
  }
  draw(shape) { return fridgeSVG(this.config.finish, shape[0] === "x", +shape.slice(1)); }

  read(ids) {
    const L = this.L, h = this.hass;
    const offline = h.states[ids.connection_state]?.state === "off";
    const tempOf = cav => { const e = this.st(ids[`${cav}_target_temperature`]); return e ? [parseFloat(e.state), e.attributes.unit_of_measurement || "°C"] : null; };
    const names = { fridge: L.fridgeC, freezer: L.freezer, extracavity: L.extra, icemaker: L.ice };
    const cavs = FRIDGE_CAVS.map(x => [x, names[x]])
      .filter(([x]) => ids[`${x}_appliance_state`] || ids[`${x}_target_temperature`] || ids[`${x}_door_state`]);
    const open = cavs.filter(([x]) => this.st(ids[`${x}_door_state`])?.state === "on"), isOpen = x => open.some(([y]) => y === x);
    const main = ids.fridge_appliance_state || ids.freezer_appliance_state;
    const st = offline ? null : this.st(main)?.state ?? null;
    const alarm = cavs.some(([x]) => this.st(ids[`${x}_appliance_state`])?.state === "alarm");
    const opened = open.length ? L.isOpen(open.map(([, n]) => n).join(", ")) : "";
    const text = offline ? L.offline : opened || (st ? this.say(main, st, "status") : "—");
    const named = cavs.filter(([x]) => tempOf(x)).length < 3;          // three compartments: just the temperatures
    const chips = cavs.map(([x, n]) => { const t = tempOf(x);
      return t && { icon: x === "freezer" ? "mdi:snowflake" : "mdi:thermometer", text: named ? `${n} ${tfmt(...t)}` : tfmt(...t) }; }).filter(Boolean);
    const selects = this.config.selects && !offline ? [this.num(ids.fridge_target_temperature, L.fridgeC), this.num(ids.freezer_target_temperature, L.freezer)] : [];
    const rows = cavs.map(([x, n]) => { const t = tempOf(x); return [n, t ? tfmt(...t) : this.say(ids[`${x}_appliance_state`], null, "status") || "—"]; });
    const filters = ["water", "air"].map(x => [x, this.st(ids[`filter_state_${x}`])?.state]).filter(([, s]) => s);
    const more = [];                    // filters and doors always fit: the compartments make room for them
    if (filters.length) more.push([L.filters, filters.map(([x, s]) => `${L[x]}: ${this.say(ids[`filter_state_${x}`], s, "filter")}`).join(" · ")]);
    more.push([L.doors, opened || L.allClosed]);
    const shown = FRIDGE_CAVS.filter(x => ids[`${x}_target_temperature`]);
    return { main, pill: text, tone: offline || alarm ? "bad" : open.length ? "warn" : st === "running" ? "cool" : "",
      cls: { on: st === "running", off: !st || st === "off", fropen: isOpen("fridge"), fzopen: isOpen("freezer"), xopen: isOpen("extracavity") },
      buttons: [], chips, selects, rows: [...rows.slice(0, 4 - more.length), ...more],
      paint: r => shown.forEach((x, i) => {
        const t = tempOf(x), l = r.getElementById(`gtl${i}`), v = r.getElementById(`gtv${i}`);
        if (l) l.textContent = L.short[x];
        if (v) v.textContent = t && !isNaN(t[0]) ? `${minus(num1(t[0]))}°` : "--";
      }) };
  }
}

// =====================================================================================================================
// 5. WELLBEING: air conditioners, air purifiers, dehumidifiers and robot vacuums
// =====================================================================================================================

// ==== Air conditioners (a Combi Air with its outdoor unit too) ====
// Entities: the climate entity (hvac modes, fan modes, target and room temperature).

const AIR_COLOURS = { cool: "#6cc8ff", heat: "#ff8a4c", dry: "#5fd3c0", fan_only: "#c9d1d9", auto: "#b59cff", heat_cool: "#b59cff" };

const acSVG = finish => finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}</defs>
  ${ROOM}
  <g class="bg"><rect class="win" x="62" y="56" width="30" height="34" rx="1.5" fill="#1b2633" stroke="#454b53" stroke-width=".8"/><rect x="76.6" y="56" width=".8" height="34" fill="#454b53"/>
  <rect x="62" y="72.6" width="30" height=".8" fill="#454b53"/><path d="M 63 57 L 75 57 L 63 70 Z" fill="#ffffff" opacity=".05"/></g>
  <g class="acflow">${[18, 34, 50, 66, 82].map((x, i) => `<path d="M ${x} 46 q ${-3 + i * 1.5} 12 ${-2 + i} 26" fill="none" stroke-width="1.1" stroke-linecap="round"/>`).join("")}</g>
  <rect x="6" y="14" width="88" height="27" rx="7" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <rect x="9" y="31.5" width="82" height=".4" fill="#d2d5d9"/>
  <rect x="12" y="37" width="76" height="3.2" rx="1.6" fill="#2b2e33"/>
  <rect class="acflap" x="12" y="36.6" width="76" height="3" rx="1.5" fill="url(#trim)" stroke="#c2c6ca" stroke-width=".3"/>
  <text class="disp" id="glcd" x="80" y="24.4" font-size="5.6" text-anchor="middle"></text>
  <text class="disp2" id="glcd2" x="80" y="29.6" font-size="3.1" text-anchor="middle"></text>
  <circle class="led" cx="70" cy="24.4" r=".9"/>
  <g class="bg"><path d="M 16 92 q -4 -10 2 -18 q 1 8 -2 18 M 20 92 q 2 -14 10 -20 q -3 10 -10 20 M 14 92 q -8 -6 -9 -14 q 7 4 9 14" fill="#3f6b4a"/>
  <path d="M 10 92 L 24 92 L 22 102 L 12 102 Z" fill="#6a5a4c"/></g>
  <rect class="floor" x="0" y="102" width="100" height="38" rx="0" fill="#1e2024"/>
</svg>`, finish);

class AirConditioner extends Appliance {
  static colour = "#6cc8ff";
  static label = "Air conditioner";
  static icons = [["air_conditioner", () => acSVG().replace('text-anchor="middle"></text>', 'text-anchor="middle">24°</text>'), "4 12 92 31"]];

  draw() { return acSVG(this.config.finish); }

  read(ids) {
    const L = this.L, h = this.hass, id = ids._dom.climate, s = h.states[id], a = s?.attributes || {};
    const offline = this.unreachable(ids, s);
    const mode = offline ? null : this.st(id)?.state ?? null, on = !!mode && mode !== "off";
    const unit = h.config?.unit_system?.temperature || "°C", step = a.target_temp_step || (unit === "°F" ? 1 : .5);
    const t = parseFloat(a.temperature), room = parseFloat(a.current_temperature);
    const call = (service, data) => this.call("climate", service, { entity_id: id, ...data });
    const buttons = [];
    if (s && !offline) {
      buttons.push(this.powerButton("climate", id, on));
      if (on && !isNaN(t)) buttons.push(...this.stepButtons(step, d => call("set_temperature", { temperature: clamp(num1(t + d), a.min_temp ?? -99, a.max_temp ?? 99) })));
    }
    const selects = this.config.selects && s && !offline ? [
      this.list(id, L.mode, (a.hvac_modes || []).filter(m => m !== "off"), on ? mode : "", m => this.say(id, m, "hvac"), m => call("set_hvac_mode", { hvac_mode: m })),
      this.list(id, L.fan, a.fan_modes || [], a.fan_mode, m => this.attrSay(id, "fan_mode", m, "acfan"), m => call("set_fan_mode", { fan_mode: m }))] : [];
    const text = offline ? L.offline : mode ? this.say(id, mode, "hvac") : "—";
    return { main: id, pill: text, tone: offline ? "bad" : mode === "cool" ? "cool" : on ? "run" : "",
      cls: { on, off: !on }, vars: { "--air": AIR_COLOURS[mode] || "var(--c)" }, buttons, selects,
      rows: [[L.room, tfmt(room, unit)], [L.target, on ? tfmt(t, unit) : "—"],
        [L.mode, text], [L.fan, a.fan_mode ? this.attrSay(id, "fan_mode", a.fan_mode, "acfan") : "—"]],
      paint: r => {
        r.getElementById("glcd").textContent = on && !isNaN(t) ? deg(t) : "";
        r.getElementById("glcd2").textContent = isNaN(room) || offline ? "" : `${L.room} ${deg(room)}`;
      } };
  }
}

// ==== Air purifiers ====
// Entities: the fan entity (presets, speed in steps) and the PM / TVOC sensors, found by device class.

const QUALITY_COLOURS = { good: "#5fd38a", fair: "#ffc04d", poor: "#ff6b6b" };

const purifierSVG = finish => finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}</defs>
  ${ROOM}
  <rect class="floor" x="0" y="122" width="100" height="18" fill="#1e2024"/>
  <g class="upflow">${[38, 46, 54, 62].map(x => `<path d="M ${x} 22 q ${x < 50 ? -3 : 3} -9 ${x < 50 ? -1 : 1} -18" fill="none" stroke-width="1" stroke-linecap="round"/>`).join("")}</g>
  <ellipse cx="50" cy="128" rx="23" ry="2.4" fill="#000" opacity=".35"/>
  <rect x="29" y="22" width="42" height="106" rx="10" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <rect x="29" y="22" width="42" height="17" rx="10" fill="#26292d"/>
  ${[26, 29.5, 33].map(y => `<rect x="36" y="${y}" width="28" height=".7" rx=".35" fill="#43474d"/>`).join("")}
  <ellipse class="apring" id="apring" cx="50" cy="39" rx="20.6" ry="1.6" fill="none" stroke-width="1.3"/>
  ${Array.from({ length: 16 }, (_, r) => Array.from({ length: 7 }, (_, c) => `<circle cx="${35 + c * 5 + (r % 2) * 2.5}" cy="${48 + r * 4.8}" r=".55" fill="#c7cbd0"/>`).join("")).join("")}
  <text class="disp" id="glcd" x="50" y="46.2" font-size="3.8" text-anchor="middle"></text>
</svg>`, finish);

class AirPurifier extends Appliance {
  static colour = "#6fdc9c";
  static label = "Air purifier";
  static icons = [["air_purifier", () => purifierSVG().replace('id="apring"', 'id="apring" style="stroke:#5fd38a"'), "26 19 48 112"]];

  draw() { return purifierSVG(this.config.finish); }

  read(ids) {
    const L = this.L, h = this.hass, id = ids._dom.fan, s = h.states[id], a = s?.attributes || {};
    const offline = this.unreachable(ids, s), on = !offline && s?.state === "on";
    const val = dc => { const e = this.st(ids._dc[dc]); return e ? [parseFloat(e.state), e.attributes.unit_of_measurement || ""] : null; };
    const pm25 = val("pm25"), pm10 = val("pm10"), pm1 = val("pm1"), tvoc = val("volatile_organic_compounds_parts") || val("volatile_organic_compounds");
    const q = !pm25 || isNaN(pm25[0]) ? null : pm25[0] <= 12 ? "good" : pm25[0] <= 35 ? "fair" : "poor";
    const call = (service, data) => this.call("fan", service, { entity_id: id, ...data });
    const presets = a.preset_modes || [], selects = [];
    if (this.config.selects && on) {
      if (presets.length > 1) selects.push(this.list(id, L.mode, presets, a.preset_mode, m => this.attrSay(id, "preset_mode", m, "pmode"),
        m => call("set_preset_mode", { preset_mode: m })));
      // the speed in steps, in manual mode
      const stepP = a.percentage_step || 0, manual = !presets.length || !a.preset_mode || a.preset_mode === "manual";
      if (manual && stepP > 0 && stepP < 100) {
        const steps = Math.round(100 / stepP), list = Array.from({ length: steps }, (_, i) => String(Math.round((i + 1) * stepP)));
        const cur = a.percentage ? String(list.reduce((x, y) => Math.abs(y - a.percentage) < Math.abs(x - a.percentage) ? y : x)) : "";
        selects.push(this.list(id, L.speed, list, cur, p => `${list.indexOf(p) + 1} / ${steps}`, p => call("set_percentage", { percentage: +p })));
      }
    }
    const rows = [];
    if (pm25) rows.push(["PM2.5", tfmt(...pm25)]);
    if (pm10) rows.push(["PM10", tfmt(...pm10)]);
    if (pm1 && rows.length < 2) rows.push(["PM1", tfmt(...pm1)]);
    if (tvoc) rows.push(["TVOC", tfmt(...tvoc)]);
    const modeText = on ? [a.preset_mode ? this.attrSay(id, "preset_mode", a.preset_mode, "pmode") : "", a.percentage ? `${Math.round(a.percentage)} %` : ""].filter(Boolean).join(" · ") : L.off;
    rows.push([L.mode, modeText || "—"]);
    return { main: id, pill: offline ? L.offline : on ? (q ? L.quality[q] : L.on) : L.off,
      tone: offline || q === "poor" ? "bad" : on && q === "fair" ? "warn" : on ? "done" : "",
      cls: { on, off: !on }, vars: { "--spd": `${(2.2 - (a.percentage || 0) / 100).toFixed(2)}s` },
      buttons: [s && !offline && this.powerButton("fan", id, on)], selects, rows: rows.slice(-4),
      paint: r => {
        r.getElementById("apring").style.stroke = on ? QUALITY_COLOURS[q] || "var(--c)" : "#4a4f55";
        r.getElementById("glcd").textContent = on && pm25 && !isNaN(pm25[0]) ? String(Math.round(pm25[0])) : "";
      } };
  }
}

// ==== Dehumidifiers ====
// Entities: the humidifier entity (modes, target and room humidity) and the dehumidifier_fan_speed select.

const dehumidifierSVG = finish => finished(`<svg class="gsvg" viewBox="0 0 100 140" aria-hidden="true">
  <defs>${BODY_DEFS}
    <linearGradient id="keepwater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb8ef"/><stop offset="1" stop-color="#2f78b5"/></linearGradient></defs>
  ${ROOM}
  <rect class="floor" x="0" y="124" width="100" height="16" fill="#1e2024"/>
  <g class="upflow">${[34, 44, 56, 66].map(x => `<path d="M ${x} 26 q ${x < 50 ? -3 : 3} -8 ${x < 50 ? -1 : 1} -16" fill="none" stroke-width="1" stroke-linecap="round"/>`).join("")}</g>
  <ellipse cx="50" cy="127" rx="32" ry="2.2" fill="#000" opacity=".35"/>
  <rect x="19" y="26" width="62" height="100" rx="6" fill="url(#body)" stroke="#c6cace" stroke-width=".5"/>
  <rect x="23" y="29" width="54" height="13" rx="3" fill="#26292d"/>
  ${[31.5, 34.5, 37.5].map(y => `<rect x="27" y="${y}" width="46" height=".7" rx=".35" fill="#43474d"/>`).join("")}
  <rect x="35" y="47" width="30" height="13" rx="2" fill="#0d0e10" stroke="#3a3d42" stroke-width=".3"/>
  <text class="disp" id="glcd" x="50" y="55.6" font-size="5.6" text-anchor="middle">--</text>
  ${[40, 46, 54, 60].map(x => `<circle cx="${x}" cy="65" r=".8" fill="#9ea3a9"/>`).join("")}
  <rect x="23" y="82" width="54" height="40" rx="3" fill="url(#trim)" stroke="#c2c6ca" stroke-width=".4"/>
  <rect x="40" y="84.5" width="20" height="2.4" rx="1.2" fill="#babec3"/>
  <rect x="30" y="98" width="40" height="5" rx="2.5" fill="#1d2b38"/><rect x="31" y="100" width="18" height="2.4" rx="1.2" fill="url(#keepwater)"/>
</svg>`, finish);

class Dehumidifier extends Appliance {
  static colour = "#5aa9ff";
  static label = "Dehumidifier";
  static icons = [["dehumidifier", () => dehumidifierSVG().replace('text-anchor="middle">--<', 'text-anchor="middle">55%<'), "17 24 66 105"]];

  draw() { return dehumidifierSVG(this.config.finish); }

  read(ids) {
    const L = this.L, h = this.hass, id = ids._dom.humidifier, s = h.states[id], a = s?.attributes || {};
    const offline = this.unreachable(ids, s), on = !offline && s?.state === "on";
    const t = parseFloat(a.humidity), cur = parseFloat(a.current_humidity);
    const call = (service, data) => this.call("humidifier", service, { entity_id: id, ...data });
    const buttons = [];
    if (s && !offline) {
      buttons.push(this.powerButton("humidifier", id, on));
      if (on && !isNaN(t)) buttons.push(...this.stepButtons(5, d => call("set_humidity", { humidity: clamp(t + d, a.min_humidity ?? 0, a.max_humidity ?? 100) })));
    }
    const selects = this.config.selects && s && !offline ? [
      this.list(id, L.mode, (a.available_modes || []).filter(m => m.toLowerCase() !== "off"), on ? a.mode : "",
        m => this.attrSay(id, "mode", m, "dhmode"), m => call("set_mode", { mode: m })),
      on && this.sel(ids.dehumidifier_fan_speed, L.fan, { order: ["low", "medium", "high"], kind: "acfan" })] : [];
    const fan = this.st(ids.dehumidifier_fan_speed)?.state;
    return { main: id, pill: offline ? L.offline : on ? L.on : L.off, tone: offline ? "bad" : on ? "run" : "",
      cls: { on, off: !on }, buttons, selects,
      rows: [[L.humidity, isNaN(cur) ? "—" : `${Math.round(cur)} %`], [L.target, on && !isNaN(t) ? `${Math.round(t)} %` : "—"],
        [L.mode, on && a.mode ? this.attrSay(id, "mode", a.mode, "dhmode") : L.off], [L.fan, fan ? this.say(ids.dehumidifier_fan_speed, fan, "acfan") : "—"]],
      paint: r => { r.getElementById("glcd").textContent = isNaN(cur) ? "--" : `${Math.round(cur)}%`; } };
  }
}

// ==== Robot vacuums ====

// Robot vacuums: the vacuum entity (translation key "rvc") is cleaning, paused, returning, docked, idle or error, with
// fan_speed / fan_speed_list; the battery is a sensor with device_class battery. The Pure i9 and Pure i8 (one family for
// Electrolux, "PUREi9") are drawn as a rounded triangle, every other model as a round robot. The family shows in the
// device's model (i92, i82 ...) or name, and in its suction modes: only that family has silent / smart / power.
const VFEAT = { pause: 4, stop: 8, home: 16, fan: 32, start: 8192, area: 16384 };
const PURE_FANS = ["silent", "smart", "power"];
const isPure = (text, fans) => /pure\s*i\s*[89]|(^|[^a-z0-9])i[89](\d|\.\d)?([^0-9a-z]|$)/i.test(text)
  || (fans.length > 0 && fans.every(f => PURE_FANS.includes(f)));
// body colours by finish: [light, mid, dark, trim]
const VPAINT = {
  round:    { white: ["#fbfbfc", "#eceef0", "#d9dce0", "#c3c7cc"], graphite: ["#686d74", "#4c5056", "#36393e", "#2a2c30"],
              black: ["#3a3c40", "#26272a", "#18191b", "#101113"] },
  triangle: { white: ["#6a5f53", "#433b33", "#2a251f", "#1a1714"],          // the Pure i9's dark copper
              graphite: ["#6b7077", "#4a4e54", "#2f3236", "#1d1f22"], black: ["#3d3f43", "#242528", "#151618", "#0d0e0f"] },
};
// the robot seen from above in front of its dock, 100 x 140 like the machines; the battery ring goes round it
const vacuumSVG = (triangle, finish) => {
  const [hi, mid, lo, trim] = VPAINT[triangle ? "triangle" : "round"][finish] || VPAINT[triangle ? "triangle" : "round"].white;
  const planks = [12, 23, 34, 45, 56, 67, 78, 89, 100, 111, 122, 133].map((y, i) =>
    `<rect x="0" y="${y}" width="100" height=".35" class="plank" fill="#231f1a"/><rect class="plank" x="${(i * 37) % 90 + 5}" y="${y - 11}" width=".35" height="11" fill="#231f1a"/>`).join("");
  const brush = `<g class="brush">${[0, 60, 120].map(a => `<line x1="-5" y1="0" x2="5" y2="0" transform="rotate(${a})" stroke="#a4aab0" stroke-width=".6" stroke-linecap="round"/>`).join("")}<circle r="1.3" fill="#5b6066"/></g>`;
  const round = `
      <circle cx=".8" cy="2.4" r="31" fill="#000000" fill-opacity=".38"/>
      <g transform="translate(-21 -20)">${brush}</g><g transform="translate(21 -20)">${brush}</g>
      <circle r="30" fill="url(#vbody)" stroke="${trim}" stroke-width=".5"/>
      <path d="M -29.6 -5 A 30 30 0 0 1 29.6 -5" fill="none" stroke="#2a2d31" stroke-width="2.2" stroke-linecap="round"/>
      <circle r="23.5" fill="url(#vlid)" stroke="${trim}" stroke-width=".4"/>
      <circle cy="-14" r="7.4" fill="#25282c" stroke="#3d4146" stroke-width=".5"/><circle cy="-14" r="5.2" fill="#141517"/>
      <g transform="translate(0 -14)"><line class="laser" x1="-5" y1="0" x2="5" y2="0" stroke="url(#beam)" stroke-width=".9" stroke-linecap="round"/></g>
      <circle cy="9" r="3.6" fill="url(#vlid)" stroke="${trim}" stroke-width=".4"/><circle class="led" cy="9" r="4.7"/>`;
  const shape = "M -22 -28 C -8 -31 8 -31 22 -28 C 31 -26 33 -19 30 -11 C 26 1 18 16 9 26 C 4 31 -4 31 -9 26 C -18 16 -26 1 -30 -11 C -33 -19 -31 -26 -22 -28 Z";
  const pure = `
      <path d="${shape}" transform="translate(.8 2.4) scale(1.03)" fill="#000000" fill-opacity=".38"/>
      <path d="${shape}" fill="url(#vbody)" stroke="${trim}" stroke-width=".5"/>
      <path d="${shape}" transform="translate(0 1.5) scale(.8)" fill="url(#vlid)" stroke="#ffffff" stroke-opacity=".08" stroke-width=".5"/>
      <path d="M -24 -27.6 C -8 -30.7 8 -30.7 24 -27.6" fill="none" stroke="#0e0f10" stroke-width="2.2" stroke-linecap="round"/>
      <path class="roll" d="M -20 -29.1 C -7 -31 7 -31 20 -29.1" fill="none" stroke="#5c5f63" stroke-width=".9" stroke-dasharray="1 1"/>
      <rect x="-5.5" y="-26.6" width="11" height="3.4" rx="1.7" fill="#0b0c0d" stroke="#4d5157" stroke-width=".3"/>
      <circle class="eye" cx="-2.5" cy="-24.9" r=".75"/><circle class="eye" cx="2.5" cy="-24.9" r=".75"/>
      <circle cy="2" r="4.2" fill="url(#vbtn)" stroke="#000000" stroke-opacity=".4" stroke-width=".4"/><circle class="led" cy="2" r="5.3"/>`;
  return `<svg class="vac" viewBox="0 0 100 140" aria-hidden="true">
  <defs><linearGradient id="vfloor" x1="0" y1="0" x2="0" y2="1"><stop class="sa" offset="0" stop-color="#3b342c"/><stop class="sb" offset="1" stop-color="#2b2621"/></linearGradient>
    <radialGradient id="vshade" cx=".5" cy=".55" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop class="vig" offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
    <linearGradient id="vbody" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
    <linearGradient id="vlid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${hi}"/></linearGradient>
    <radialGradient id="vbtn" cx=".4" cy=".35"><stop offset="0" stop-color="#8d8f92"/><stop offset="1" stop-color="#2e3033"/></radialGradient>
    <linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="-5" y1="0" x2="5" y2="0"><stop offset="0" stop-color="#ff4040" stop-opacity="0"/><stop offset="1" stop-color="#ff5050"/></linearGradient></defs>
  <rect class="bg" width="100" height="140" rx="2.4" fill="url(#vfloor)"/>${planks}
  <g class="trail"><rect x="14" y="44" width="72" height="11" rx="5.5" fill="#ffffff" fill-opacity=".045"/><rect x="10" y="67" width="80" height="11" rx="5.5" fill="#ffffff" fill-opacity=".045"/>
    <rect x="16" y="90" width="68" height="10" rx="5" fill="#ffffff" fill-opacity=".045"/></g>
  <rect class="bg" width="100" height="140" rx="2.4" fill="url(#vshade)"/>
  <rect x="35" y="1.5" width="30" height="9.5" rx="2.6" fill="#1c1e21" stroke="#3a3d42" stroke-width=".4"/>
  <rect x="39" y="10.4" width="22" height="2.4" rx="1.1" fill="#2a2d31"/><circle class="dockled" cx="50" cy="6.2" r="1.1"/>
  <g class="bot">
    <circle class="vtrack" cx="50" cy="62" r="35"/>
    <circle class="vring" id="vring" cx="50" cy="62" r="35" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" transform="rotate(-90 50 62)"/>
    <g transform="translate(50 62)">${triangle ? pure : round}</g>
  </g>
</svg>`;
};

const VSTATES = ["cleaning", "paused", "returning", "docked", "idle", "error"];
const BADGES = `<div class="vbadge" id="vbadge" hidden><ha-icon id="vbatI" icon="mdi:battery"></ha-icon><span id="vbatT"></span></div>
  <div class="vbadge vroom" id="vroom" hidden><ha-icon icon="mdi:map-marker"></ha-icon><span id="vroomT"></span></div>`;

class Vacuum extends Appliance {
  static colour = "#3fd0c9";
  static label = "Robot vacuum";
  static icons = [["vacuum", () => vacuumSVG(false), "13 0 74 100"], ["vacuum", () => vacuumSVG(true), "13 0 74 100"]];

  // the Pure i9 / i8 is drawn as a rounded triangle, every other robot round
  shape(ids) {
    const c = this.config, d = this.hass.devices?.[this.card._dev], fans = this.hass.states[ids._dom.vacuum]?.attributes?.fan_speed_list || [];
    const text = [d?.model, d?.model_id, d?.name, d?.name_by_user].filter(Boolean).join(" ");
    return c.design === "triangle" || (c.design !== "round" && isPure(text, fans)) ? "triangle" : "round";
  }
  draw(shape) { return vacuumSVG(shape === "triangle", this.config.finish) + BADGES; }

  // the Home Assistant areas mapped to the robot's rooms, from its entity registry entry; asked again when the registry changes
  areas(id) {
    const h = this.hass, a = this.mapped ??= {};
    if (!id || !h.callWS) return [];
    if (a.for !== id || a.reg !== h.entities) {
      a.for = id; a.reg = h.entities;
      const asked = a.asked = (a.asked || 0) + 1;
      h.callWS({ type: "config/entity_registry/get", entity_id: id }).then(e => {
        if (asked !== a.asked) return;
        a.ids = Object.keys(e?.options?.vacuum?.area_mapping || {}); this.card._render();
      }, () => { if (asked === a.asked) a.ids = []; });
    }
    return (a.ids || []).filter(x => h.areas?.[x]).map(x => [x, h.areas[x].name]).sort((x, y) => x[1].localeCompare(y[1]));
  }

  read(ids) {
    const L = this.L, c = this.config, h = this.hass, id = ids._dom.vacuum, s = h.states[id], a = s?.attributes || {};
    const offline = this.unreachable(ids, s), state = offline ? null : this.st(id)?.state ?? null;
    const has = f => ((a.supported_features || 0) & VFEAT[f]) !== 0, is = (...list) => list.includes(state);
    const battery = ids._dc.battery ?? ids._ents.find(e => e.startsWith("sensor.") && e.endsWith("_battery"));
    let bat = parseFloat(this.st(battery)?.state);
    if (isNaN(bat)) bat = parseFloat(a.battery_level);
    const charging = state === "docked" && bat < 100;
    const text = offline ? L.offline : state ? this.say(id, state, "vstate") : "—";
    const fanSay = v => this.attrSay(id, "fan_speed", v, "fan");
    // the room being cleaned: the integration doesn't report it today, so it shows only when an attribute or a sensor has it
    const roomId = Object.keys(ids).find(t => /room|zone|area|segment/.test(t) && String(ids[t]).startsWith("sensor."));
    const room = offline ? null : [a.current_room, a.room, a.current_segment, a.segment, a.current_area, a.area_name, a.current_zone, a.zone,
      this.st(roomId)?.state].find(v => typeof v === "string" && v.trim()) ?? null;

    const call = (service, data) => () => this.call("vacuum", service, { entity_id: id, ...data });
    const buttons = [
      has("start") && is("docked", "idle", "paused", "error") && btn("start", "mdi:play", state === "paused" ? L.resume : L.clean, call("start")),
      has("pause") && is("cleaning", "returning") && btn("pause", "mdi:pause", L.pause, call("pause")),
      has("stop") && is("cleaning", "paused", "returning") && btn("stop", "mdi:stop", L.stop, call("stop")),
      has("home") && is("cleaning", "paused", "idle", "error") && btn("home", "mdi:home-import-outline", L.home, call("return_to_base"))];
    // suction, and the rooms to clean: one or more, sent together to clean_area (the rooms mapped in the robot's settings)
    const selects = [];
    if (c.selects && !offline) {
      if (has("fan")) selects.push(this.list(id, L.suction, a.fan_speed_list || [], a.fan_speed, fanSay, v => call("set_fan_speed", { fan_speed: v })()));
      const areas = has("area") && is("docked", "idle", "paused", "error", "returning") ? this.areas(id) : [], names = Object.fromEntries(areas);
      selects.push(this.list(id, L.area, areas.map(([x]) => x), "", x => names[x], list => call("clean_area", { cleaning_area_id: list })(),
        { min: 1, many: { title: L.askRooms, none: L.clean, go: L.cleanRooms } }));
    }
    return { main: id, pill: charging ? L.charging : text,
      tone: offline || state === "error" ? "bad" : is("cleaning", "returning") ? "run" : charging ? "cool" : state === "docked" ? "done" : "",
      cls: { ...Object.fromEntries(VSTATES.map(x => [x, state === x])), charging, low: bat < 20 },
      buttons, selects,
      rows: [[L.status, charging ? `${text} · ${L.charging}` : text], [L.suction, a.fan_speed ? fanSay(a.fan_speed) : "—"],
        [L.battery, isNaN(bat) ? "—" : `${Math.round(bat)} %`], ...(room ? [[L.area, room]] : [])],
      paint: r => {
        // the battery: the ring round the robot and the badge
        const known = !isNaN(bat), ring = r.getElementById("vring");
        ring.style.strokeDashoffset = String(100 - (known ? clamp(bat, 0, 100) : 0)); ring.style.opacity = known ? 1 : 0;
        r.getElementById("vbadge").hidden = !known;
        if (known) {
          const b = Math.round(bat), step = clamp(Math.round(b / 10) * 10, 10, 100);
          r.getElementById("vbatT").textContent = `${b}%`;
          r.getElementById("vbatI").setAttribute("icon", charging ? `mdi:battery-charging-${step}` : step === 100 ? "mdi:battery" : `mdi:battery-${step}`);
        }
        r.getElementById("vroom").hidden = !room;
        r.getElementById("vroomT").textContent = room || "";
      } };
  }
}

// =====================================================================================================================
// 6. THE CARD
// =====================================================================================================================

// ==== Every appliance type the card knows, in Electrolux's three families ====
// The order is the order of the editor's menu and of the card picker's icons. A new type: a class in its family's
// section (extending Appliance, or Cycle for a care appliance with a cycle) and a line here.

const FAMILIES = {
  care:      { washer: Washer, dryer: Dryer, dishwasher: Dishwasher },
  taste:     { oven: Oven, hob: Hob, hood: Hood, fridge: Fridge },
  wellbeing: { air_conditioner: AirConditioner, air_purifier: AirPurifier, dehumidifier: Dehumidifier, vacuum: Vacuum },
};

// appliance (the card's appliance: option) → its class; the class knows its family too (a class on the card)
const APPLIANCES = {};
for (const [family, types] of Object.entries(FAMILIES))
  for (const [appliance, type] of Object.entries(types)) APPLIANCES[appliance] = Object.assign(type, { family });

// ==== The card: one layout and one renderer for every appliance; what it shows comes from the appliance's class ====

// the card's options, checked and with their defaults
function setup(c) {
  const appliance = c.appliance || "washer", type = APPLIANCES[appliance];
  if (!type) throw new Error(`appliance must be one of: ${Object.keys(APPLIANCES).join(", ")}`);
  const lang = String(c.language || "").toLowerCase();
  const language = LANGS.includes(lang) ? lang : "auto";
  return { ...c, appliance, device: c.device || "", entity: c.entity || "", name: c.name || "", language, colour: c.colour || type.colour,
    style: c.images ? "custom" : "drawn", images: c.images ? c.images.replace(/\/?$/, "/") : "",
    finish: FINISH_NAMES[String(c.finish || "").toLowerCase()] || "white", selects: c.selects !== false,
    design: ["round", "triangle"].includes(String(c.design || "").toLowerCase()) ? String(c.design).toLowerCase() : "auto",
    cavity: { upper: "upper", top: "upper", bottom: "bottom", lower: "bottom" }[String(c.cavity || "").toLowerCase()] || "auto" };
}

// The card picker shows the card's preview: there the card draws all the appliances as a set of icons
const inPicker = el => { for (let n = el; n; n = n.parentNode || n.host) if (/card-picker/i.test(n.tagName || "")) return true; return false; };
const rowsHTML = rows => rows.map(([k, x]) => `<div class="row"><span>${esc(k)}</span><span>${esc(x)}</span></div>`).join("");

class ElectroluxApplianceCard extends HTMLElement {
  static getStubConfig() { return { appliance: "washer" }; }
  static async getConfigElement() {
    // ha-form is loaded lazily by Home Assistant: ask a built-in card for its editor so it gets defined
    if (!customElements.get("ha-form")) await customElements.get("hui-tile-card")?.getConfigElement?.();
    return document.createElement(EDITOR_TAG);
  }
  setConfig(c) {
    this._config = setup(c);
    if (this._showcase) return;
    // rebuild when the config changes later too (the dashboard editor's preview), e.g. a new finish or images
    if (this.isConnected && (!this.shadowRoot || this._hass)) { this._build(); this._render(); }
  }
  getCardSize() { return 10; }
  connectedCallback() {
    if (inPicker(this)) { this._showcase = true; this._icons(); return; }
    if (!this.shadowRoot && this._config) { this._build(); this._render(); }
    clearInterval(this._timer); this._timer = setInterval(() => this._s?.tick?.(this.shadowRoot), 1000);
  }
  disconnectedCallback() { clearInterval(this._timer); }
  set hass(h) {
    this._hass = this._view = h;
    if (this._showcase || !this.shadowRoot) return;
    if (this._langFor(h) !== this._lang) this._build();   // Home Assistant's language arrived or changed
    this._render();
  }

  // in the dashboard's card picker: all the appliances as icons, instead of one card
  _icons() {
    const r = this.shadowRoot || this.attachShadow({ mode: "open" });
    const icons = Object.values(APPLIANCES).flatMap(type => type.icons);
    r.innerHTML = `<style>${CSS}${ICON_CSS}</style><div class="icons">${icons.map(([cls, svg, box, vars], i) =>
      `<div class="ico ${cls}" style="${vars || ""}">${uniqIds(svg(), i).replace('viewBox="0 0 100 140"', `viewBox="${box}"`)}</div>`).join("")}</div>`;
  }

  // ---- words ----
  _langFor(h) {
    const c = this._config; if (c.language !== "auto") return c.language;
    const l = String(h?.locale?.language || h?.language || "en").toLowerCase().slice(0, 2);
    return LANGS.includes(l) ? l : "en";
  }
  // an entity's state (or another of its values) in words: Home Assistant's own translation when the card follows
  // Home Assistant's language, else the card's labels, else the raw value tidied up
  _say(id, value, kind) {
    const st = id && this._view.states[id], v = value ?? st?.state;
    if (v == null) return "";
    if (this._config.language === "auto" && st && this._hass.formatEntityState) {
      try { const t = this._hass.formatEntityState(st, v); if (t && t !== v) return t; } catch (e) { /* older Home Assistant */ }
    }
    return (kind && LABELS[this._lang]?.[kind]?.[v]) ?? (kind && LABELS.en[kind][v]) ?? this._tidy(v);
  }
  // an attribute's value in words (fan mode, preset ...): Home Assistant's translation, else the card's labels
  _attrSay(id, attr, v, kind) {
    const st = this._view.states[id];
    if (this._config.language === "auto" && st && this._hass.formatEntityAttributeValue) {
      try { const t = this._hass.formatEntityAttributeValue(st, attr, v); if (t && t !== v) return t; } catch (e) { /* older Home Assistant */ }
    }
    return LABELS[this._lang]?.[kind]?.[v] ?? LABELS.en[kind]?.[v] ?? nice(String(v).toLowerCase());
  }
  _tidy(v) {
    const L = this._L, m = /^(\d+)_(celsius|fahrenheit|rpm)$/.exec(v);
    if (m) return m[2] === "rpm" ? `${m[1]} ${L.rpm}` : `${m[1]} °${m[2] === "celsius" ? "C" : "F"}`;
    if (v === "cold") return L.cold;
    return nice(v);
  }

  // ---- the appliance's entities ----
  // an entity's state when it has one
  _st(id) { const s = id && this._view?.states[id]; return s && !["unknown", "unavailable", ""].includes(s.state) ? s : null; }
  // the device's entities, found by device and translation_key (their IDs follow the device name): by translation key
  // (buttons as <key>Btn), the first of each domain (_dom), sensors by device class (_dc) and all of them (_ents).
  // Worked out again only when Home Assistant's entity registry changes.
  _ids() {
    const h = this._hass, c = this._config, reg = h?.entities;
    if (!reg) return { _dom: {}, _dc: {}, _ents: [] };
    if (this._reg === reg && this._cfg === c) return this._map;
    const byDev = {};
    for (const e of Object.values(reg)) if (e.platform === "electrolux" && e.device_id) (byDev[e.device_id] ??= []).push(e);
    const dev = chosenDevice(c, h) || APPLIANCES[c.appliance].device(byDev, h, c);
    const map = { _dom: {}, _dc: {}, _ents: [] };
    for (const e of byDev[dev] || []) {
      const [domain] = e.entity_id.split("."), tk = e.translation_key;
      map._ents.push(e.entity_id);
      map._dom[domain] ??= e.entity_id;
      const dc = h.states[e.entity_id]?.attributes?.device_class;
      if (dc && domain === "sensor") map._dc[dc] ??= e.entity_id;
      if (!tk) continue;
      if (domain === "button") map[`${tk}Btn`] = e.entity_id;
      else map[tk] ??= e.entity_id;
    }
    this._reg = reg; this._cfg = c; this._map = map; this._dev = dev;
    return map;
  }

  // ---- the layout ----
  _build() {
    const c = this._config, type = APPLIANCES[c.appliance], app = this._app = new type(this);
    this._lang = this._langFor(this._hass); const L = this._L = TEXT[this._lang];
    this._title = c.name || L[c.appliance];
    // what's on screen, so each part is redrawn only when it changes
    this._ui = { cls: [], shape: null, ctl: null, menus: null, opts: {}, sig: null };
    this._s = null; this._asking = null; this._busy = null; this._linkKey = null; this._opt = {}; this._ticked = {}; this._open = null;
    const r = this.shadowRoot || this.attachShadow({ mode: "open" }), $ = id => r.getElementById(id);
    r.innerHTML = `<style>${CSS}</style>
    <ha-card class="${type.family} ${c.appliance} ${app.cardClass()}" style="--c:${esc(c.colour)}">
      <div class="head"><span class="name">${esc(this._title)}<span class="dev" id="dev"></span></span><span class="link" id="link"></span><span class="pill" id="pill">—</span></div>
      <div class="bar"><div class="ctl" id="ctl"></div>
      <div class="ask" id="ask" hidden><span id="askT"></span><button id="askNo">${L.cancel}</button><button class="go" id="askYes">${L.yes}</button></div></div>
      <div class="bar2"><div class="opts" id="opts"></div><div class="hint" id="hint" hidden></div></div>
      <div class="pic" id="pic" style="${app.picStyle()};${c.max_width ? `--maxw:${esc(c.max_width)}` : ""}">
        <div class="gpic" id="gpic"></div>
        <div class="panel" id="rows"></div>
        <div class="many" id="many" role="group" aria-labelledby="manyT" hidden><div class="mt" id="manyT"></div><div class="ml" id="manyL"></div>
          <div class="mb"><button id="manyNo">${L.cancel}</button><button class="go" id="manyYes"></button></div></div>
        <div class="err" id="err"></div>
      </div>
    </ha-card>`;
    // a button: pressed at once, or after a question (Stop)
    $("ctl").addEventListener("click", e => {
      const el = e.target.closest("button"), b = el && this._s?.buttons.find(x => x.key === el.dataset.k);
      if (!b) return;
      const go = () => { this._press(b.key); b.run(); if (this._busy) this._busy.open = false; };
      if (b.confirm) this._ask({ key: b.key, text: b.confirm, run: go }); else go();
    });
    $("askNo").addEventListener("click", () => this._ask(null));
    $("askYes").addEventListener("click", () => { const a = this._asking; this._ask(null); a?.run(); });
    // a menu: the choice is sent at once (and pulses until the appliance reports it)
    $("opts").addEventListener("change", e => {
      const sel = e.target, x = this._s?.selects.find(s => s.key === sel.dataset.k), v = sel.value;
      sel.blur();
      if (!x || v === "") return;
      this._wait(x.key, v); sel.parentElement.classList.add("wait"); x.pick(v);
    });
    // a menu of several values: its button opens the panel; what's ticked is sent together, in the order it was ticked
    $("opts").addEventListener("click", e => {
      const el = e.target.closest("button");
      if (el) this._openMany(this._open === el.dataset.k ? null : el.dataset.k);
    });
    $("manyL").addEventListener("change", e => {
      const v = e.target.value, was = (this._ticked[this._open] || []).filter(x => x !== v);
      this._ticked[this._open] = e.target.checked ? [...was, v] : was;
      this._renderMenus(this._s);
    });
    $("manyNo").addEventListener("click", () => { delete this._ticked[this._open]; this._openMany(null); });
    $("manyYes").addEventListener("click", () => {
      const x = this._s?.selects.find(m => m.key === this._open), values = this._ticked[this._open] || [];
      if (!x || !values.length) return;
      delete this._ticked[x.key];
      this._openMany(null);
      x.pick(values);
    });
    $("many").addEventListener("click", e => e.stopPropagation());     // not a click on the picture
    $("many").addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); this._openMany(null); } });
    $("pic").addEventListener("click", () => this.dispatchEvent(new CustomEvent("hass-more-info",
      { detail: { entityId: this._s?.main }, bubbles: true, composed: true })));
  }

  _render() {
    const r = this.shadowRoot, h = this._hass;
    // Home Assistant tells whether the theme is light or dark: the scenes behind the appliances follow it
    r?.querySelector("ha-card")?.classList.toggle("lightbg", h?.themes?.darkMode === false);
    if (!r || !h || !this._ui) return;
    this._view = this._overlay();
    this._link();
    const app = this._app, ids = this._ids(), ui = this._ui, $ = id => r.getElementById(id);
    const s = this._s = app.read(ids);
    s.buttons = (s.buttons || []).filter(Boolean); s.selects = (s.selects || []).filter(Boolean);

    // the card's state, for the drawing's animations
    const card = r.querySelector("ha-card"), cls = Object.keys(s.cls || {}).filter(k => s.cls[k]);
    for (const k of ui.cls) if (!cls.includes(k)) card.classList.remove(k);
    card.classList.add(...cls); ui.cls = cls;
    for (const [k, v] of Object.entries(s.vars || {})) card.style.setProperty(k, v);
    $("pill").className = "pill" + (s.tone ? " " + s.tone : ""); $("pill").textContent = s.pill;

    const shape = app.shape(ids);
    if (String(shape) !== ui.shape) { ui.shape = String(shape); $("gpic").innerHTML = app.draw(shape); }
    this._renderButtons(s);
    this._renderMenus(s);
    const hint = $("hint"); hint.hidden = !s.hint || s.selects.length > 0; hint.textContent = s.hint || "";
    $("rows").classList.toggle("r4", s.rows.length > 3);
    $("rows").innerHTML = rowsHTML(s.rows);
    s.paint?.(r);
    s.tick?.(r);
  }

  // buttons and info chips: redrawn only when they change
  _renderButtons(s) {
    const r = this.shadowRoot, ui = this._ui, ctl = r.getElementById("ctl"), chips = s.chips || [];
    const key = JSON.stringify([s.buttons.map(b => [b.key, b.icon, b.label, !!b.on]), chips]);
    if (key !== ui.ctl) {
      ui.ctl = key;
      ctl.innerHTML = s.buttons.map(b => `<button data-k="${esc(b.key)}" class="${b.on ? "lit" : ""}${b.ico ? " ico" : ""}"${b.label ? "" : ` aria-label="${esc(b.key)}"`}><ha-icon icon="${esc(b.icon)}"></ha-icon>${b.label ? `<span>${esc(b.label)}</span>` : ""}</button>`).join("")
        + chips.map(x => `<span class="chip"><ha-icon icon="${esc(x.icon)}"></ha-icon>${esc(x.text)}</span>`).join("");
    }
    // a pressed button pulses until what the card shows changes (the appliance took the command) or the wait runs out
    ui.sig = JSON.stringify([key, s.pill, s.rows]);
    // (one whose value the card shows already: until the appliance reports it)
    const b = this._busy;
    if (b && (b.opt ? !this._opt[b.opt] : b.sig !== ui.sig || Date.now() - b.t > WAIT_MS)) this._busy = null;
    for (const el of ctl.querySelectorAll("button")) el.classList.toggle("wait", el.dataset.k === this._busy?.key);
    // the question goes when what it's about does
    const asked = this._asking?.key;
    if (asked && !s.buttons.some(b => b.key === asked)) this._ask(null);
  }

  // menus: the labels change rarely; each menu is refilled when its values change, and not while it's open
  _renderMenus(s) {
    const r = this.shadowRoot, ui = this._ui, opts = r.getElementById("opts"), layout = s.selects.map(x => x.key).join(",");
    if (layout !== ui.menus) {
      ui.menus = layout; ui.opts = {};
      opts.innerHTML = s.selects.map(x => x.many
        ? `<div><span>${esc(x.label)}</span><button data-k="${esc(x.key)}" aria-controls="many"><span></span><ha-icon icon="mdi:chevron-down"></ha-icon></button></div>`
        : `<label><span>${esc(x.label)}</span><select data-k="${esc(x.key)}"></select></label>`).join("");
    }
    for (const x of s.selects) {
      if (x.many) continue;
      const sel = [...opts.querySelectorAll("select")].find(e => e.dataset.k === x.key), key = JSON.stringify([x.options, x.cur, this._lang]);
      sel?.parentElement.classList.toggle("wait", this._waiting(x.key, x.cur));
      if (!sel || ui.opts[x.key] === key || r.activeElement === sel) continue;
      ui.opts[x.key] = key;
      sel.innerHTML = (x.options.some(([v]) => v === x.cur) ? "" : `<option value="" selected disabled>—</option>`) +
        x.options.map(([v, t]) => `<option value="${esc(v)}"${v === (this._pend?.[x.key]?.v ?? x.cur) ? " selected" : ""}>${esc(t)}</option>`).join("");
    }
    opts.hidden = !s.selects.length;
    this._renderMany(s);
  }

  // the menus of several values: what's ticked on their buttons, and the open one's panel. Its checkboxes are made again
  // only when the values change, so an update from Home Assistant doesn't take the focus away.
  _renderMany(s) {
    const r = this.shadowRoot, ui = this._ui, $ = id => r.getElementById(id), menus = s.selects.filter(x => x.many);
    for (const k of Object.keys(this._ticked)) {              // a menu or a value that's gone isn't ticked any more
      const x = menus.find(m => m.key === k);
      if (x) this._ticked[k] = this._ticked[k].filter(v => x.options.some(([o]) => o === v)); else delete this._ticked[k];
    }
    for (const x of menus) {
      const el = [...$("opts").querySelectorAll("button")].find(e => e.dataset.k === x.key), names = Object.fromEntries(x.options);
      const text = (this._ticked[x.key] || []).map(v => names[v]).join(", ") || "—";
      el.firstElementChild.textContent = text;
      el.setAttribute("aria-label", `${x.label}: ${text}`);
      el.setAttribute("aria-expanded", String(this._open === x.key));
    }
    const x = menus.find(m => m.key === this._open), ticked = this._ticked[this._open] || [];
    $("many").hidden = !x;
    if (!x) { this._open = null; ui.many = null; return; }
    const key = JSON.stringify([x.key, x.options]);
    if (key !== ui.many) {
      ui.many = key;
      $("manyT").textContent = x.many.title;
      $("manyL").innerHTML = x.options.map(([v, t]) => `<label><input type="checkbox" value="${esc(v)}"><span>${esc(t)}</span></label>`).join("");
    }
    for (const el of $("manyL").querySelectorAll("input")) el.checked = ticked.includes(el.value);
    $("manyYes").textContent = ticked.length ? x.many.go(ticked.length) : x.many.none;
    $("manyYes").disabled = !ticked.length;
  }
  // opens a menu of several values, or closes it (null), and moves the focus with it
  _openMany(key) {
    const r = this.shadowRoot, was = this._open;
    this._open = key;
    this._renderMenus(this._s);
    if (this._open) r.querySelector("#manyL input")?.focus({ preventScroll: true });
    else [...r.querySelectorAll("#opts button")].find(e => e.dataset.k === was)?.focus({ preventScroll: true });
  }

  // the icons by the status: connection, then remote control (when the appliance has it); the device's own name
  // next to the appliance type, when the card has no name of its own
  _link() {
    const r = this.shadowRoot, h = this._hass, ids = this._ids(), L = this._L, icons = [];
    const dv = h.devices?.[this._dev], devName = this._config.name ? "" : (dv?.name_by_user || dv?.name || "").trim();
    r.getElementById("dev").textContent = devName.toLowerCase() === this._title.toLowerCase() ? "" : devName;
    const conn = h.states[ids.connection_state]?.state, online = conn === "on";
    if (conn === "on" || conn === "off") icons.push(["mdi:" + (online ? "wifi" : "wifi-off"), online ? "ok" : "bad", online ? L.online : L.offline]);
    const rc = h.states[ids.remote_control]?.state;
    if (online && rc && !["unavailable", "unknown"].includes(rc)) {
      const tone = { enabled: "ok", not_safety_relevant_enabled: "warn", temporary_locked: "bad" }[rc] || "";
      icons.push([RC_OK.includes(rc) ? "remote" : "remote-off", tone, `${L.remote}: ${this._say(ids.remote_control, rc, "rc")}`]);
    }
    if (Object.keys(this._opt).length) icons.unshift(["mdi:cloud-sync-outline", "sent", L.sent]);
    const key = JSON.stringify(icons);
    if (key === this._linkKey) return;
    this._linkKey = key;
    r.getElementById("link").innerHTML = icons.map(([i, t, say]) => i.startsWith("mdi:")
      ? `<ha-icon class="${t}" icon="${i}" title="${esc(say)}" role="img" aria-label="${esc(say)}"></ha-icon>`
      : `<span class="rc ${t}" title="${esc(say)}" role="img" aria-label="${esc(say)}">${remoteSVG(i === "remote-off")}</span>`).join("");
  }

  // ---- talking to Home Assistant ----
  // A command whose effect the card can tell (PREDICT) shows at once, like in the Electrolux app, with an icon by the
  // status that says so: the appliance can take a minute to report it through the cloud.
  async _call(domain, service, data) {
    const err = this.shadowRoot.getElementById("err"), id = data.entity_id;
    err.textContent = "";
    if (!id) { err.textContent = this._L.noCtl; return; }
    const guess = predict(domain, service, this._view?.states[id], data), was = this._opt[id];
    let sent = null;
    if (guess) {
      sent = this._opt[id] = { state: guess.state ?? was?.state, attrs: { ...was?.attrs, ...guess.attrs }, t: Date.now() };
      if (this._busy?.open) this._busy.opt = id;          // the button pressed pulses until the appliance reports it
      setTimeout(() => this._render(), OPT_MS + 100);
      this._render();
    }
    try { await this._hass.callService(domain, service, data); }
    catch (e) {
      if (sent && this._opt[id] === sent) delete this._opt[id];
      err.textContent = this._L.sendErr + (e.message || e); this._ui.opts = {}; this._pend = {}; this._busy = null; this._render();
    }
  }
  // Home Assistant's states with the values sent and not yet reported laid over them: what the card shows. A value
  // goes when the appliance reports it, when its entity becomes unavailable, or after OPT_MS (then the card says so).
  _overlay() {
    const h = this._hass, opt = this._opt;
    if (!Object.keys(opt).length) return h;
    const states = { ...h.states };
    let any = false, late = false;
    for (const [id, p] of Object.entries(opt)) {
      const s = h.states[id];
      if (!s || s.state === "unavailable" || confirmed(s, p)) { delete opt[id]; continue; }
      if (Date.now() - p.t > OPT_MS) { delete opt[id]; late = true; continue; }
      states[id] = { ...s, state: p.state ?? s.state, attributes: { ...s.attributes, ...p.attrs } };
      any = true;
    }
    if (late) this.shadowRoot.getElementById("err").textContent = this._L.noConfirm;
    return any ? { ...h, states } : h;
  }
  // the question before a command (Stop): a = { key, text, run }, or null to close it
  _ask(a) {
    const r = this.shadowRoot;
    this._asking = a;
    r.getElementById("ask").hidden = !a;
    if (a) r.getElementById("askT").textContent = a.text;
  }
  // a pressed button, a choice sent: shown as waiting until the appliance reports it (the cloud can take a while)
  _press(key) {
    this._busy = { key, sig: this._ui.sig, t: Date.now(), open: true };
    for (const el of this.shadowRoot.getElementById("ctl").querySelectorAll("button")) el.classList.toggle("wait", el.dataset.k === key);
    this._recheck();
  }
  _wait(key, value) {
    (this._pend ??= {})[key] = { v: value, t: Date.now() };
    this._recheck();
  }
  _waiting(key, cur) {
    if (this._opt[key.split("|")[0]]) return true;          // its entity has a value the appliance hasn't reported yet
    const p = this._pend?.[key];
    if (p && (String(cur) === String(p.v) || Date.now() - p.t > WAIT_MS)) delete this._pend[key];
    return !!this._pend?.[key];
  }
  _recheck() { clearTimeout(this._pendT); this._pendT = setTimeout(() => this._render(), WAIT_MS + 100); }
}

// The visual editor in the dashboard: Home Assistant's own ha-form, so the fields look and behave like the built-in cards.
const EDITOR_TAG = CARD_TAG + "-editor";
const opts = (...o) => o.map(([value, label]) => ({ value, label }));
const EDITOR_SCHEMA = (appliance, devices) => [
  { name: "appliance", required: true, selector: { select: { mode: "dropdown",
    options: opts(...Object.entries(APPLIANCES).map(([a, spec]) => [a, spec.label])) } } },
  { name: "device", selector: { select: { mode: "dropdown",
    options: opts(["auto", devices.length ? "Auto (the first one found)" : "Auto (none found yet)"], ...devices) } } },
  { name: "name", selector: { text: {} } },
  { type: "grid", name: "", schema: [
    { name: "finish", selector: { select: { mode: "dropdown", options: opts(["white", "White"], ["graphite", "Graphite"], ["black", "Black"]) } } },
    ...(appliance === "vacuum" ? [{ name: "design", selector: { select: { mode: "dropdown",
      options: opts(["auto", "Auto"], ["round", "Round"], ["triangle", "Triangle"]) } } }] : []),
    ...(appliance === "oven" ? [{ name: "cavity", selector: { select: { mode: "dropdown",
      options: opts(["auto", "Auto"], ["upper", "Upper oven"], ["bottom", "Bottom oven"]) } } }] : []),
    { name: "language", selector: { select: { mode: "dropdown",
      options: opts(["auto", "Auto (Home Assistant)"], ...LANGS.map(l => [l, l.toUpperCase()])) } } },
    { name: "colour", selector: { text: {} } },
    { name: "max_width", selector: { text: {} } },
  ] },
  ...(APPLIANCES[appliance].images ? [{ name: "images", selector: { text: {} } }] : []),
  { name: "selects", selector: { boolean: {} } },
];
const EDITOR_LABELS = {
  appliance: "Appliance type", device: "Appliance", name: "Title",
  finish: "Finish", design: "Robot shape", cavity: "Oven cavity", language: "Language", colour: "Accent colour (e.g. #4fb3ff)",
  max_width: "Max width (e.g. 380px)", images: "Own images folder (e.g. /local/myimg/)",
  selects: appliance => appliance === "vacuum" ? "Show suction and rooms menus" : ["washer", "dryer"].includes(appliance)
    ? "Show programme / temperature / spin pickers" : "Show the menus (programme, temperature, mode, fan ...)",
};

class ElectroluxApplianceCardEditor extends HTMLElement {
  setConfig(c) { this._config = { ...c }; this._render(); }
  set hass(h) {
    const first = !this._hass; this._hass = h;
    if (!this._form) return;
    this._form.hass = h;
    // the appliance menu follows the devices: rebuilt only when the list changes
    if (first || h.entities !== this._regSeen || h.devices !== this._devSeen || h.areas !== this._areaSeen) this._render();
  }
  _render() {
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = s => { const l = EDITOR_LABELS[s.name]; return typeof l === "function" ? l(this._config.appliance) : l ?? s.name; };
      this._form.addEventListener("value-changed", e => this._changed(e.detail.value));
      this.appendChild(this._form);
    }
    const c = this._config, appliance = APPLIANCES[c.appliance] ? c.appliance : "washer";
    this._form.hass = this._hass;
    const h = this._hass;
    this._regSeen = h?.entities; this._devSeen = h?.devices; this._areaSeen = h?.areas;
    const devices = appliancesOf(h, appliance);
    // an older configuration names an entity: show its appliance
    let device = chosenDevice(c, h) || "auto";
    if (device !== "auto" && !devices.some(([d]) => d === device)) devices.push([device, h?.devices?.[device]?.name_by_user || h?.devices?.[device]?.name || device]);
    const key = JSON.stringify([appliance, devices]);
    if (key !== this._schemaKey) { this._schemaKey = key; this._form.schema = EDITOR_SCHEMA(appliance, devices); }
    // show the defaults the card uses when an option is left out
    this._form.data = { finish: "white", design: "auto", cavity: "auto", language: "auto", ...c, appliance, device, selects: c.selects !== false };
  }
  _changed(v) {
    const c = { ...v };
    // keep the YAML short: drop empty values and the ones equal to the defaults
    for (const [k, d] of Object.entries({ finish: "white", design: "auto", cavity: "auto", language: "auto", selects: true, device: "auto" }))
      if (c[k] === d) delete c[k];
    // the appliance menu replaces the old entity option; a new type starts from its first appliance
    if (c.appliance !== this._config.appliance && !(["washer", "dryer"].includes(c.appliance) && ["washer", "dryer"].includes(this._config.appliance))) delete c.device;
    if (c.device || "device" in this._config || c.appliance !== this._config.appliance) delete c.entity;
    for (const k of Object.keys(c)) if (c[k] === "" || c[k] === undefined) delete c[k];
    if (c.appliance !== "vacuum") delete c.design;
    if (c.appliance !== "oven") delete c.cavity;
    if (!APPLIANCES[c.appliance]?.images) delete c.images;
    this._config = { type: this._config.type, ...c };
    this._render();
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
  }
}

// =====================================================================================================================
// 7. START
// =====================================================================================================================

// Built-in picture of the laundry turning in the drum, so the card is a single file that installs through the Marketplace (HACS).
const IMG = {
  "laundry-drum.webp": "data:image/webp;base64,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",
};

// the name is only registered if it's free, so a second copy can't stop the page with an error
if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, ElectroluxApplianceCardEditor);
if (!customElements.get(CARD_TAG)) customElements.define(CARD_TAG, ElectroluxApplianceCard);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === CARD_TAG))
  window.customCards.push({ type: CARD_TAG, name: "Electrolux appliance", preview: true, description: "Electrolux, AEG, Frigidaire and +Home washer, dryer, dishwasher, oven, hob, hood, fridge, air conditioner, purifier, dehumidifier and robot vacuum" });
console.info(`%c ELECTROLUX-APPLIANCE-CARD %c v${VERSION} `, "background:#4fb3ff;color:#000;font-weight:700", "background:#222;color:#fff");
