(() => {
  const STORAGE_KEY = "briefing_matinal_config_v1";
  const AGENDA_KEY = "briefing_matinal_agenda_v1";

  const ALL_MODULES = [
    { id: "weather", label: "Météo 6 heures" },
    { id: "transport", label: "Pastille Transports" },
    { id: "seine", label: "Pastille Niveau de la Seine" },
    { id: "air", label: "Pastille Qualité de l'air" },
    { id: "pollen", label: "Pastille Pollens" },
    { id: "vigilance", label: "Alerte vigilance Météo-France" },
    { id: "countdown", label: "Pastille Jours fériés & Zone C" },
    { id: "news", label: "Fil d'actualités (5s)" },
    { id: "agenda", label: "Carte Agenda & Rappels" },
    { id: "history", label: "Carte « Ce jour-là »" },
    { id: "word", label: "Carte Mot rare / Énigme" },
    { id: "podcasts", label: "Carte Podcasts du matin" },
    { id: "live", label: "Carte Direct TV" },
    { id: "netatmo", label: "Température du quartier (Netatmo)" },
    { id: "radar", label: "Carte Radar du quartier" }
  ];

  // Directs TV : chaque chaîne propose plusieurs façons de l'ouvrir.
  // Le briefing demande laquelle utiliser (et peut s'en souvenir).
  const LIVE_CHANNELS = [
    {
      id: "franceinfo",
      label: "franceinfo",
      icon: "📺",
      options: [
        {
          id: "francetvinfo",
          label: "Appli ou site franceinfo",
          hint: "Ouvre l'appli franceinfo si elle est installée, sinon le site.",
          url: "https://www.francetvinfo.fr/en-direct/tv.html"
        },
        {
          id: "francetv",
          label: "france.tv",
          hint: "Ouvre l'appli france.tv si elle est installée, sinon le site.",
          url: "https://www.france.tv/franceinfo/direct.html"
        },
        {
          id: "youtube",
          label: "YouTube",
          hint: "Le direct franceinfo sur YouTube (appli YouTube si installée).",
          url: "https://www.youtube.com/@franceinfo/live"
        }
      ]
    }
  ];

  const ALL_SOURCES = [
    { key: "franceinfo", label: "Franceinfo", category: "actu" },
    { key: "france24", label: "France 24", category: "actu" },
    { key: "rfi", label: "RFI", category: "actu" },
    { key: "vert", label: "Vert, le média", category: "ecolo" },
    { key: "reporterre", label: "Reporterre", category: "ecolo" },
    { key: "lemonde_planete", label: "Le Monde – Planète", category: "ecolo" },
    { key: "bonpote", label: "Bon Pote", category: "ecolo" }
  ];

  const DEFAULT_CONFIG = {
    theme: "vert-matin",
    city: "Issy-les-Moulineaux",
    lat: 48.8245,
    lon: 2.2734,
    seineStation: "F700000103",
    vigilanceDept: "92",
    netatmoRadius: 0.5,
    newsSpeed: 5000,
    lines: ["M12", "RER C", "T2", "Bus 123"],
    transportUrl: "",
    liveApps: {},
    modules: {
      weather: true,
      transport: true,
      seine: true,
      air: true,
      pollen: true,
      vigilance: true,
      countdown: true,
      news: true,
      agenda: true,
      history: true,
      word: true,
      podcasts: true,
      live: true,
      netatmo: true,
      radar: true
    },
    sources: {
      franceinfo: true,
      france24: true,
      rfi: true,
      vert: true,
      reporterre: true,
      lemonde_planete: true,
      bonpote: true
    },
    sim: {
      weather: false,
      seine: false,
      transport: false
    }
  };

  let config = loadConfig();
  let state = {
    weather: null,
    netatmo: null,
    liveChoice: null,
    air: null,
    pollen: null,
    vigilance: null,
    seine: null,
    calendar: null,
    transport: null,
    historyList: [],
    historyIdx: 0,
    cultureMode: "word", // "word" | "riddle"
    cultureOffset: 0,
    riddleRevealed: false,
    activePill: null,
    allNews: [],
    filteredNews: [],
    newsFilter: "all",
    newsIdx: 0,
    newsPausedManual: false,
    newsPausedHover: false,
    newsSummaryOpen: false,
    newsElapsed: 0
  };

  let newsTickTimer = null;

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        modules: { ...DEFAULT_CONFIG.modules, ...(parsed.modules || {}) },
        sources: { ...DEFAULT_CONFIG.sources, ...(parsed.sources || {}) },
        sim: { ...DEFAULT_CONFIG.sim, ...(parsed.sim || {}) },
        liveApps: { ...(parsed.liveApps || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  }

  function loadAgenda() {
    try {
      const raw = localStorage.getItem(AGENDA_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [
      { id: "demo-1", time: "08:30", text: "Vérifier le sac et les horaires du jour", done: false },
      { id: "demo-2", time: "", text: "Balade matinale avant le démarrage de la journée", done: false }
    ];
  }

  function saveAgenda(items) {
    localStorage.setItem(AGENDA_KEY, JSON.stringify(items));
  }

  // --- ÉPHÉMÉRIDES ---
  function renderEphemeris(sunrise, sunset, sunriseDate, sunsetDate) {
    const now = new Date();
    const dateFmt = new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(now);

    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const saint = (window.FRENCH_SAINTS && window.FRENCH_SAINTS[`${mm}-${dd}`]) || "Belle journée";

    document.getElementById("eph-date").textContent = dateFmt;
    document.getElementById("eph-saint").textContent = `St(e) ${saint}`;

    if (sunrise && sunset && sunriseDate && sunsetDate) {
      const diffMin = Math.round((sunsetDate - sunriseDate) / 60000);
      const h = Math.floor(diffMin / 60);
      const m = String(diffMin % 60).padStart(2, "0");
      document.getElementById("eph-sun").textContent = `☀️ ${sunrise} – ${sunset} (${h}h${m})`;
    }
  }

  // --- CONSEILS TENUE & CRÉNEAU SORTIE ---
  function computeOutfitAdvice(w) {
    const maxRainProb = Math.max(...w.next6.map((h) => h.rainProb));
    let outfit = "";
    if (w.feelsLike <= 5) {
      outfit = "🧥 Grand froid ressenti : manteau chaud, écharpe et bonnet conseillés.";
    } else if (w.feelsLike <= 11) {
      outfit = "🧥 Frais ce matin : manteau ou doudoune chaude recommandé.";
    } else if (w.feelsLike <= 16) {
      outfit = "🧥 Temps doux-frais : veste légère ou pull confortable.";
    } else if (w.feelsLike <= 22) {
      outfit = "👕 Agréable : tenue légère, petite couche pour l'ombre.";
    } else {
      outfit = "🕶️ Chaud : vêtements légers et gourde d'eau.";
    }

    if (maxRainProb >= 55) {
      outfit += " Parapluie ou capuche utile.";
    } else if (w.wind >= 30) {
      outfit += " Vent sensible, prévoir un coupe-vent.";
    }
    return outfit;
  }

  function computeOutingSlot(w) {
    const drySlots = w.next6.filter((h) => h.rainProb < 35);
    if (drySlots.length === w.next6.length) {
      return `🚶 Sortie tranquille sur les 6 prochaines heures (temps sec, max ${Math.max(...w.next6.map((x) => x.temp))}°).`;
    }
    if (!drySlots.length) {
      const best = [...w.next6].sort((a, b) => a.rainProb - b.rainProb)[0];
      return `☔ Risque de pluie continu — créneau le plus calme vers ${best.hourLabel} (${best.rainProb}%).`;
    }
    return `🚶 Meilleur créneau au sec : ${drySlots[0].hourLabel} – ${drySlots[drySlots.length - 1].hourLabel}.`;
  }

  function renderWeather(w) {
    document.getElementById("weather-icon").textContent = w.icon;
    document.getElementById("weather-city").textContent = config.city;
    renderLocalTemp();
    document.getElementById("weather-desc").textContent =
      `${w.label} · Ressenti ${w.feelsLike}° · Vent ${w.wind} km/h · UV max ${w.uvMax}`;
    document.getElementById("advice-outfit").textContent = computeOutfitAdvice(w);
    document.getElementById("advice-slot").textContent = computeOutingSlot(w);

    const grid = document.getElementById("weather-hourly");
    grid.innerHTML = w.next6
      .map(
        (h) => `
        <div class="hour-slot ${h.rainProb >= 45 ? "is-rain" : ""}">
          <span class="hour-time">${h.hourLabel}</span>
          <span class="hour-icon" aria-hidden="true">${h.icon}</span>
          <span class="hour-temp">${h.temp}°</span>
          <span class="hour-rain">${h.rainProb > 0 ? `💧 ${h.rainProb}%` : "Sec"}</span>
        </div>`
      )
      .join("");

    renderEphemeris(w.sunrise, w.sunset, w.sunriseDate, w.sunsetDate);
  }

  // Rayons proposés par le curseur du radar (en km)
  const RADAR_STEPS = [0.2, 0.3, 0.5, 0.75, 1, 1.5, 2, 3];

  const median = (arr) => {
    const v = [...arr].sort((a, b) => a - b);
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };

  const formatKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${String(km).replace(".", ",")} km`);

  // Médiane sur le rayon choisi dans le radar (à partir de la liste des stations)
  function neighborhoodStats() {
    const n = config.modules.netatmo ? state.netatmo : null;
    if (!n) return null;
    if (!n.stationList.length) return n;
    const radius = config.netatmoRadius;
    const inside = n.stationList.filter((s) => s.d <= radius);
    if (!inside.length) return { ...n, empty: true, stations: 0, radiusKm: radius };
    const temps = inside.map((s) => s.t);
    const hums = inside.filter((s) => typeof s.h === "number").map((s) => s.h);
    const med = Math.round(median(temps) * 10) / 10;
    return {
      ...n,
      temp: Math.round(med),
      exact: med,
      min: Math.min(...temps),
      max: Math.max(...temps),
      humidity: hums.length ? median(hums) : n.humidity,
      stations: inside.length,
      radiusKm: radius
    };
  }

  // Température affichée : médiane Netatmo du quartier si disponible, sinon Open-Meteo
  function renderLocalTemp() {
    const tempEl = document.getElementById("weather-temp");
    const srcEl = document.getElementById("weather-source");
    const raw = neighborhoodStats();
    const n = raw && !raw.empty ? raw : null;
    const w = state.weather;
    renderRadar();

    if (n) {
      tempEl.textContent = `${n.temp}°`;
      const ageLabel = n.ageMin < 60 ? `il y a ${Math.max(1, n.ageMin)} min` : `il y a ${Math.round(n.ageMin / 60)} h`;
      const fr = (v) => String(v).replace(".", ",");
      const extras = [];
      if (typeof n.humidity === "number") extras.push(`humidité ${Math.round(n.humidity)} %`);
      if (typeof n.rain60 === "number" && n.rain60 > 0) extras.push(`pluie ${fr(n.rain60)} mm/h`);
      const forecast = w ? ` · prévision ${w.temp}°` : "";
      srcEl.textContent =
        `🌡️ Quartier (${formatKm(n.radiusKm)}) : médiane de ${n.stations} station${n.stations > 1 ? "s" : ""} Netatmo (${fr(n.min)}° à ${fr(n.max)}°)` +
        `${extras.length ? ", " + extras.join(", ") : ""}, ${ageLabel}${forecast}`;
      srcEl.classList.remove("hidden");
    } else if (w) {
      tempEl.textContent = `${w.temp}°`;
      srcEl.textContent = "🌡️ Température Open-Meteo (stations du quartier indisponibles)";
      srcEl.classList.toggle("hidden", !config.modules.netatmo);
    }
  }

  // --- RADAR DU QUARTIER (mini-carte des stations Netatmo) ---
  function renderRadar() {
    const card = document.getElementById("module-radar");
    if (!card) return;
    const n = config.modules.netatmo ? state.netatmo : null;
    const list = n ? n.stationList : [];
    const show = config.modules.radar && list.length > 0;
    card.classList.toggle("hidden", !show);
    if (!show) return;

    const radius = config.netatmoRadius;
    const stats = neighborhoodStats();
    const slider = document.getElementById("radar-radius");
    slider.value = String(Math.max(0, RADAR_STEPS.indexOf(radius)));

    // Projection simple autour du centre : x vers l'est, y vers le nord, en km
    const lat0 = n.center ? n.center.lat : config.lat;
    const lon0 = n.center ? n.center.lon : config.lon;
    const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180);
    const ky = 110.57;
    const size = 240;
    const c = size / 2;
    const view = radius * 1.35; // le cercle occupe ~75 % du radar
    const scale = (c - 6) / view;

    const ref = stats && !stats.empty ? stats.exact : null;
    const colorFor = (t) => {
      if (ref === null) return "var(--accent)";
      const diff = Math.max(-3, Math.min(3, t - ref)) / 3; // -1 (plus froid) à +1 (plus chaud)
      if (diff >= 0) return `hsl(${Math.round(35 - diff * 35)}, 80%, ${Math.round(55 - diff * 10)}%)`;
      return `hsl(${Math.round(200 + -diff * 20)}, 75%, ${Math.round(55 + diff * 10)}%)`;
    };

    const dots = list
      .map((s) => {
        const x = c + (s.lon - lon0) * kx * scale;
        const y = c - (s.lat - lat0) * ky * scale;
        if (Math.hypot(x - c, y - c) > c - 2) return "";
        const inside = s.d <= radius;
        const label = `${String(s.t).replace(".", ",")}° à ${formatKm(Math.round(s.d * 100) / 100)}`;
        return inside
          ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.ref ? 6 : 5}" fill="${colorFor(s.t)}" stroke="${s.ref ? "var(--text-main)" : "white"}" stroke-width="${s.ref ? 2 : 1}"><title>${label}</title></circle>`
          : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="var(--text-muted)" opacity="0.35"><title>${label}</title></circle>`;
      })
      .join("");

    const rPx = radius * scale;
    document.getElementById("radar-svg").innerHTML = `
      <circle cx="${c}" cy="${c}" r="${c - 1}" class="radar-bg" />
      <circle cx="${c}" cy="${c}" r="${(rPx / 2).toFixed(1)}" class="radar-ring" />
      <circle cx="${c}" cy="${c}" r="${rPx.toFixed(1)}" class="radar-zone" />
      <line x1="${c}" y1="6" x2="${c}" y2="${size - 6}" class="radar-axis" />
      <line x1="6" y1="${c}" x2="${size - 6}" y2="${c}" class="radar-axis" />
      <text x="${c}" y="16" class="radar-north">N</text>
      ${dots}
      <circle cx="${c}" cy="${c}" r="2.5" fill="var(--text-main)" />
      <text x="${(c + rPx * 0.71 + 3).toFixed(1)}" y="${(c - rPx * 0.71 - 3).toFixed(1)}" class="radar-label">${formatKm(radius)}</text>`;

    const fr = (v) => String(v).replace(".", ",");
    document.getElementById("radar-summary").textContent =
      stats && !stats.empty
        ? `Rayon ${formatKm(radius)} · médiane ${fr(stats.exact)}° sur ${stats.stations} station${stats.stations > 1 ? "s" : ""}`
        : `Rayon ${formatKm(radius)} · aucune station, élargis le cercle`;
    const closeCount = list.filter((s) => s.d <= radius).length;
    document.getElementById("radar-hint").textContent =
      closeCount > 0 && closeCount < 3 ? "Peu de stations : la médiane est moins fiable." : `${list.length} stations dans un rayon de ${formatKm(n.maxRadiusKm)}.`;
  }

  // --- DIRECT TV : CHOIX DE L'APPLICATION ---
  function renderLiveCard() {
    const el = document.getElementById("live-list");
    if (!el) return;
    el.innerHTML = LIVE_CHANNELS.map((ch) => {
      const remembered = ch.options.find((o) => o.id === config.liveApps[ch.id]);
      return `
        <button type="button" class="live-btn" data-live="${ch.id}">
          <span class="live-icon" aria-hidden="true">${ch.icon}</span>
          <span class="live-text">
            <strong>Regarder ${escapeHtml(ch.label)}</strong>
            <small>${remembered ? `Avec ${escapeHtml(remembered.label)}` : "On te demandera quelle appli ouvrir"}</small>
          </span>
          <span class="live-dot" aria-hidden="true">● DIRECT</span>
        </button>`;
    }).join("");
  }

  function openLiveUrl(url) {
    window.open(url, "_blank", "noopener");
  }

  function startLive(channelId) {
    const ch = LIVE_CHANNELS.find((c) => c.id === channelId);
    if (!ch) return;
    const remembered = ch.options.find((o) => o.id === config.liveApps[ch.id]);
    if (remembered) {
      openLiveUrl(remembered.url);
      return;
    }
    openLiveChooser(ch);
  }

  function openLiveChooser(ch) {
    state.liveChoice = ch.id;
    document.getElementById("live-chooser-title").textContent = `Regarder ${ch.label} avec…`;
    document.getElementById("live-remember").checked = false;
    document.getElementById("live-options").innerHTML = ch.options
      .map(
        (o) => `
        <button type="button" class="live-option" data-live-option="${o.id}">
          <strong>${escapeHtml(o.label)}</strong>
          <small>${escapeHtml(o.hint)}</small>
        </button>`
      )
      .join("");
    document.getElementById("live-chooser").classList.remove("hidden");
    document.getElementById("live-backdrop").classList.remove("hidden");
  }

  function closeLiveChooser() {
    state.liveChoice = null;
    document.getElementById("live-chooser").classList.add("hidden");
    document.getElementById("live-backdrop").classList.add("hidden");
  }

  // --- ALERTES DYNAMIQUES ---
  function renderAlerts() {
    const banner = document.getElementById("alert-banner");
    const alerts = [];

    if (config.sim.weather) {
      alerts.push({
        level: "warn",
        tag: "Vigilance Météo",
        text: "Vigilance jaune Vent & Pluie-Inondation en Île-de-France (simulation active)."
      });
    } else if (state.weather && (state.weather.wind >= 55 || [95, 96, 99].includes(state.weather.code))) {
      alerts.push({
        level: "warn",
        tag: "Météo",
        text: `Conditions soutenues : ${state.weather.label}, vent à ${state.weather.wind} km/h.`
      });
    }

    const vigi = config.modules.vigilance && !config.sim.weather ? state.vigilance : null;
    if (vigi && (vigi.today.color >= 2 || (vigi.tomorrow && vigi.tomorrow.color >= 2))) {
      const describe = (p) =>
        p.phenomena.length ? p.phenomena.map((ph) => ph.label.toLowerCase()).join(", ") : "phénomène non précisé";
      const parts = [];
      if (vigi.today.color >= 2) parts.push(`aujourd'hui vigilance ${vigi.today.colorLabel} (${describe(vigi.today)})`);
      if (vigi.tomorrow && vigi.tomorrow.color >= 2) parts.push(`demain vigilance ${vigi.tomorrow.colorLabel} (${describe(vigi.tomorrow)})`);
      const worst = Math.max(vigi.today.color, vigi.tomorrow ? vigi.tomorrow.color : 1);
      alerts.unshift({
        level: worst >= 3 ? "alert" : "warn",
        tag: `Vigilance Météo-France · ${vigi.dept}`,
        text: parts.join(" ; ").replace(/^./, (c) => c.toUpperCase()) + "."
      });
    }

    const seine = getEffectiveSeine();
    if (seine && seine.status !== "ok") {
      alerts.push({
        level: seine.status,
        tag: "Crue Seine",
        text: `${seine.stationName} à ${seine.meters.toFixed(2).replace(".", ",")} m (${seine.trend}) — vigilance sur les berges.`
      });
    }

    if (!alerts.length) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
      return;
    }

    banner.classList.remove("hidden");
    banner.innerHTML = alerts
      .map(
        (a) => `
        <div class="alert-item">
          <span class="alert-badge ${a.level === "warn" ? "warn" : ""}">${a.tag}</span>
          <span>${a.text}</span>
        </div>`
      )
      .join("");
  }

  // --- PASTILLES & PANNEAU DÉPLIABLE ---
  function getEffectiveSeine() {
    if (config.sim.seine) {
      return {
        stationName: config.seineStation === "F706000101" ? "Suresnes" : "Paris-Austerlitz",
        meters: 3.68,
        trend: "en hausse",
        diff: 0.42,
        status: "warn",
        updatedAt: new Date().toISOString(),
        series: [
          { meters: 3.12 }, { meters: 3.18 }, { meters: 3.24 }, { meters: 3.31 },
          { meters: 3.39 }, { meters: 3.45 }, { meters: 3.53 }, { meters: 3.61 }, { meters: 3.68 }
        ]
      };
    }
    return state.seine;
  }

  function getEffectiveTransport() {
    const base = state.transport || {
      globalStatus: "unknown",
      globalLabel: "…",
      sourceNote: "",
      lines: config.lines.map((n) => ({ name: n, status: "unknown", label: "…", note: "Chargement" }))
    };
    if (!config.sim.transport) return base;
    return {
      globalStatus: "warn",
      globalLabel: "Moyen",
      sourceNote: "Simulation de trafic perturbé active dans les réglages.",
      lines: base.lines.map((l, idx) =>
        idx === 0
          ? { ...l, status: "alert", label: "Perturbé", note: "Incident voyageur — temps d'attente rallongés (+8 min)." }
          : idx === 1
          ? { ...l, status: "warn", label: "Ralenti", note: "Régulation en cours en zone centrale." }
          : l
      )
    };
  }

  function setPillStatus(pillId, dotId, status) {
    const pill = document.getElementById(pillId);
    const dot = document.getElementById(dotId);
    pill.classList.remove("status-warn", "status-alert");
    dot.className = "pill-dot";
    if (status === "alert") {
      pill.classList.add("status-alert");
      dot.classList.add("dot-alert");
    } else if (status === "warn") {
      pill.classList.add("status-warn");
      dot.classList.add("dot-warn");
    } else if (status === "unknown") {
      dot.classList.add("dot-neutral");
    } else {
      dot.classList.add("dot-ok");
    }
  }

  function renderPills() {
    // Transports
    const tr = getEffectiveTransport();
    document.getElementById("val-transport").textContent = tr.globalLabel;
    setPillStatus("pill-transport", "dot-transport", tr.globalStatus);

    // Seine
    const s = getEffectiveSeine();
    if (s) {
      const mStr = s.meters.toFixed(2).replace(".", ",");
      document.getElementById("val-seine").textContent = `${mStr} m · ${s.trend}`;
      setPillStatus("pill-seine", "dot-seine", s.status);
    }

    // Air
    if (state.air) {
      document.getElementById("val-air").textContent = `${state.air.label} (${state.air.aqi})`;
      setPillStatus("pill-air", "dot-air", state.air.status);
    }

    // Pollens
    if (state.pollen) {
      document.getElementById("val-pollen").textContent = state.pollen.label;
      setPillStatus("pill-pollen", "dot-pollen", state.pollen.status);
    }

    // Compte à rebours
    if (state.calendar) {
      const { nextHoliday, nextVacation } = state.calendar;
      const labelEl = document.getElementById("label-countdown");
      const valEl = document.getElementById("val-countdown");
      if (nextVacation && nextVacation.inProgress) {
        labelEl.textContent = nextVacation.name;
        valEl.textContent = `Fin J-${nextVacation.days}`;
      } else if (nextHoliday && (!nextVacation || nextHoliday.days <= nextVacation.days)) {
        labelEl.textContent = nextHoliday.name;
        valEl.textContent = nextHoliday.days === 0 ? "Aujourd'hui" : `J-${nextHoliday.days}`;
      } else if (nextVacation) {
        labelEl.textContent = nextVacation.name.replace("Vacances ", "");
        valEl.textContent = `J-${nextVacation.days}`;
      }
    }

    renderAlerts();
    if (state.activePill) renderPillDrawer(state.activePill);
  }

  function buildSparkline(series) {
    if (!series || series.length < 2) return "";
    const vals = series.map((p) => p.meters);
    const min = Math.min(...vals) - 0.08;
    const max = Math.max(...vals) + 0.08;
    const range = max - min || 1;
    const w = 260;
    const h = 72;
    const coords = vals.map((v, i) => {
      const x = (i / (vals.length - 1)) * w;
      const y = h - 8 - ((v - min) / range) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `
      <svg class="seine-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="Évolution récente du niveau de la Seine">
        <polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${coords.join(" ")}" style="color: var(--accent);" />
      </svg>`;
  }

  function renderPillDrawer(panel) {
    const drawer = document.getElementById("pill-drawer");
    document.querySelectorAll(".pill").forEach((btn) => {
      const isActive = btn.dataset.panel === panel;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-expanded", String(isActive));
    });

    if (!panel) {
      drawer.classList.add("hidden");
      drawer.innerHTML = "";
      return;
    }

    drawer.classList.remove("hidden");

    if (panel === "transport") {
      const tr = getEffectiveTransport();
      drawer.innerHTML = `
        <div class="drawer-header-inline">
          <h4>Détail des lignes favorites</h4>
          <a class="text-link" href="https://me-deplacer.iledefrance-mobilites.fr/infos-trafic" target="_blank" rel="noopener noreferrer">Info trafic IDFM ↗</a>
        </div>
        <div class="lines-grid">
          ${tr.lines
            .map(
              (l) => `
              <div class="line-card">
                <div class="line-card-top">
                  <span>${escapeHtml(l.name)}</span>
                  <span class="line-status ${l.status}">${escapeHtml(l.label)}</span>
                </div>
                <span class="line-note">${escapeHtml(l.note)}</span>
                ${(l.details || []).filter((d) => d && d !== l.note).slice(0, 2).map((d) => `<span class="line-note line-detail">${escapeHtml(d)}</span>`).join("")}
              </div>`
            )
            .join("")}
        </div>
        ${tr.sourceNote ? `<p class="field-hint" style="margin-top:0.7rem;margin-bottom:0;">${escapeHtml(tr.sourceNote)}</p>` : ""}
      `;
    } else if (panel === "seine") {
      const s = getEffectiveSeine();
      if (!s) {
        drawer.innerHTML = `<p class="card-text">Données Hub'Eau indisponibles pour le moment.</p>`;
        return;
      }
      drawer.innerHTML = `
        <div class="drawer-header-inline">
          <h4>Station Seine — ${escapeHtml(s.stationName)}</h4>
          <a class="text-link" href="https://www.vigicrues.gouv.fr/" target="_blank" rel="noopener noreferrer">Vigicrues ↗</a>
        </div>
        <div class="seine-detail">
          <div>
            <div class="seine-big">${s.meters.toFixed(2).replace(".", ",")} m</div>
            <p class="card-text" style="color:var(--text-muted);margin-top:0.2rem;">
              Tendance : <strong>${s.trend}</strong> (${s.diff >= 0 ? "+" : ""}${s.diff.toFixed(2).replace(".", ",")} m)
            </p>
            <p class="field-hint" style="margin-top:0.4rem;">Seuil d'attention berges : 3,20 m (Paris-Austerlitz).</p>
          </div>
          <div>${buildSparkline(s.series)}</div>
        </div>
      `;
    } else if (panel === "air") {
      const a = state.air;
      if (!a) {
        drawer.innerHTML = `<p class="card-text">Données qualité de l'air indisponibles.</p>`;
        return;
      }
      drawer.innerHTML = `
        <div class="drawer-header-inline">
          <h4>Qualité de l'air — Indice européen ${a.aqi} (${a.label})</h4>
        </div>
        <div class="air-metrics">
          <div class="metric-box"><small>PM2.5 (particules fines)</small><strong>${a.pm25} µg/m³</strong></div>
          <div class="metric-box"><small>PM10</small><strong>${a.pm10} µg/m³</strong></div>
          <div class="metric-box"><small>Dioxyde d'azote (NO₂)</small><strong>${a.no2} µg/m³</strong></div>
          <div class="metric-box"><small>Ozone (O₃)</small><strong>${a.o3} µg/m³</strong></div>
        </div>
      `;
    } else if (panel === "pollen") {
      const p = state.pollen;
      if (!p) {
        drawer.innerHTML = `<p class="card-text">Données pollens indisponibles.</p>`;
        return;
      }
      drawer.innerHTML = `
        <div class="drawer-header-inline">
          <h4>Pollens aujourd'hui (maximum de la journée)</h4>
          <a class="text-link" href="https://www.pollens.fr/" target="_blank" rel="noopener noreferrer">RNSA ↗</a>
        </div>
        <div class="air-metrics">
          ${p.items
            .map(
              (i) => `
              <div class="metric-box"><small>${escapeHtml(i.label)}</small><strong>${escapeHtml(i.levelLabel)}</strong><small>${i.max} grains/m³</small></div>`
            )
            .join("")}
        </div>
        <p class="field-hint" style="margin-top:0.6rem;margin-bottom:0;">Prévision Open-Meteo (modèle européen CAMS). Les niveaux sont indicatifs.</p>
      `;
    } else if (panel === "countdown") {
      const c = state.calendar;
      if (!c) {
        drawer.innerHTML = `<p class="card-text">Calendrier en cours de chargement…</p>`;
        return;
      }
      const fmt = (iso) =>
        new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(iso + "T00:00:00"));
      drawer.innerHTML = `
        <div class="drawer-header-inline">
          <h4>Prochains jours fériés &amp; Vacances (Zone C)</h4>
        </div>
        <div class="holidays-list">
          ${c.upcomingHolidays
            .map(
              (h) => `
              <div class="metric-box">
                <small>Férié · ${fmt(h.date)}</small>
                <strong>${escapeHtml(h.name)}</strong>
                <small>Dans ${h.days} jour${h.days > 1 ? "s" : ""}</small>
              </div>`
            )
            .join("")}
          ${c.upcomingVacations
            .map(
              (v) => `
              <div class="metric-box">
                <small>Zone C · ${fmt(v.start)} → ${fmt(v.end)}</small>
                <strong>${escapeHtml(v.name)}</strong>
                <small>${v.days <= 0 ? "En cours" : `Dans ${v.days} jours`}</small>
              </div>`
            )
            .join("")}
        </div>
      `;
    }
  }

  // --- FIL D'ACTUALITÉS (ROTATION DOUCE 5s) ---
  function applyNewsFilter() {
    const enabled = config.sources;
    const filtered = state.allNews
      .filter((item) => enabled[item.sourceKey] !== false)
      .filter((item) => state.newsFilter === "all" || item.category === state.newsFilter)
      .slice(0, 15);

    state.filteredNews = filtered;
    state.newsIdx = 0;
    state.newsElapsed = 0;
    state.newsSummaryOpen = false;
    renderCurrentNews(false);
  }

  function renderCurrentNews(withFade = true) {
    const body = document.getElementById("news-body");
    const list = state.filteredNews;
    if (!list.length) {
      document.getElementById("news-counter").textContent = "0 / 0";
      document.getElementById("news-source").textContent = "Actu";
      document.getElementById("news-time").textContent = "";
      document.getElementById("news-title").textContent = "Aucun titre pour ce filtre. Activez d'autres sources dans les réglages.";
      document.getElementById("news-summary").classList.add("hidden");
      document.getElementById("news-actions").classList.add("hidden");
      document.getElementById("news-progress").style.width = "0%";
      return;
    }

    const item = list[state.newsIdx % list.length];
    const updateDom = () => {
      document.getElementById("news-counter").textContent = `${(state.newsIdx % list.length) + 1} / ${list.length}`;
      const badge = document.getElementById("news-source");
      badge.textContent = item.source;
      badge.className = "news-badge";
      if (item.category === "ecolo") badge.classList.add("cat-ecolo");
      else if (["france24", "rfi"].includes(item.sourceKey)) badge.classList.add("cat-monde");

      document.getElementById("news-time").textContent = item.published || "";
      document.getElementById("news-title").textContent = item.title;
      document.getElementById("news-summary").textContent = item.summary || "Cliquez sur le lien pour lire l'article complet.";
      document.getElementById("news-link").href = item.link || "#";

      document.getElementById("news-summary").classList.toggle("hidden", !state.newsSummaryOpen);
      document.getElementById("news-actions").classList.toggle("hidden", !state.newsSummaryOpen);
    };

    if (withFade) {
      body.classList.add("fading");
      setTimeout(() => {
        updateDom();
        body.classList.remove("fading");
      }, 160);
    } else {
      updateDom();
    }
  }

  function stepNews(delta) {
    if (!state.filteredNews.length) return;
    state.newsIdx = (state.newsIdx + delta + state.filteredNews.length) % state.filteredNews.length;
    state.newsElapsed = 0;
    state.newsSummaryOpen = false;
    renderCurrentNews(true);
    updatePauseUi();
  }

  function isNewsPaused() {
    return (
      Number(config.newsSpeed) === 0 ||
      state.newsPausedManual ||
      state.newsPausedHover ||
      state.newsSummaryOpen ||
      state.filteredNews.length <= 1
    );
  }

  function updatePauseUi() {
    const paused = isNewsPaused();
    const toggleBtn = document.getElementById("news-toggle");
    toggleBtn.textContent = state.newsPausedManual || Number(config.newsSpeed) === 0 ? "▶" : "⏸";
    document.getElementById("news-pause-badge").classList.toggle(
      "hidden",
      !(paused && Number(config.newsSpeed) > 0 && state.filteredNews.length > 1)
    );
  }

  function startNewsTicker() {
    if (newsTickTimer) clearInterval(newsTickTimer);
    newsTickTimer = setInterval(() => {
      const duration = Number(config.newsSpeed);
      if (duration <= 0) {
        document.getElementById("news-progress").style.width = "0%";
        return;
      }
      if (isNewsPaused()) return;
      state.newsElapsed += 100;
      const pct = Math.min(100, (state.newsElapsed / duration) * 100);
      document.getElementById("news-progress").style.width = `${pct}%`;
      if (state.newsElapsed >= duration) {
        state.newsElapsed = 0;
        state.newsIdx = (state.newsIdx + 1) % state.filteredNews.length;
        renderCurrentNews(true);
      }
    }, 100);
  }

  // --- AGENDA & RAPPELS ---
  function renderAgenda() {
    const items = loadAgenda();
    const activeCount = items.filter((i) => !i.done).length;
    document.getElementById("agenda-count").textContent = `${activeCount} actif${activeCount > 1 ? "s" : ""}`;

    const ul = document.getElementById("agenda-list");
    if (!items.length) {
      ul.innerHTML = `<li class="field-hint" style="padding:0.35rem 0;">Aucun rappel pour le moment.</li>`;
      return;
    }

    ul.innerHTML = items
      .map(
        (item) => `
        <li class="agenda-item ${item.done ? "done" : ""}">
          <input type="checkbox" data-toggle-agenda="${item.id}" ${item.done ? "checked" : ""} aria-label="Marquer comme fait" />
          ${item.time ? `<span class="agenda-time-pill">${escapeHtml(item.time)}</span>` : ""}
          <span class="agenda-label">${escapeHtml(item.text)}</span>
          <button type="button" class="agenda-del" data-del-agenda="${item.id}" title="Supprimer" aria-label="Supprimer">✕</button>
        </li>`
      )
      .join("");
  }

  // --- CE JOUR-LÀ ---
  function renderHistory() {
    const item = state.historyList[state.historyIdx];
    if (!item) return;
    document.getElementById("history-year").textContent = item.year;
    document.getElementById("history-text").textContent = item.text;
    const link = document.getElementById("history-link");
    if (item.url) {
      link.href = item.url;
      link.classList.remove("hidden");
    } else {
      link.classList.add("hidden");
    }
  }

  // --- MOT RARE / MINI-ÉNIGME ---
  function getDayOfYear() {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now - start) / 86400000);
  }

  function renderCultureCard() {
    const titleEl = document.getElementById("culture-mode-title");
    const switchBtn = document.getElementById("culture-switch");
    const box = document.getElementById("culture-content");
    const doy = getDayOfYear() + state.cultureOffset;

    if (state.cultureMode === "word") {
      const list = window.CULTURE_DATA.rareWords;
      const w = list[doy % list.length];
      titleEl.textContent = "Mot rare";
      switchBtn.textContent = "Énigme";
      box.innerHTML = `
        <div class="word-title">${escapeHtml(w.word)}</div>
        <span class="word-pos">${escapeHtml(w.pos)}</span>
        <p class="card-text">${escapeHtml(w.definition)}</p>
        <p class="word-example">« ${escapeHtml(w.example)} »</p>
      `;
    } else {
      const list = window.CULTURE_DATA.riddles;
      const r = list[doy % list.length];
      titleEl.textContent = "Mini-énigme";
      switchBtn.textContent = "Mot rare";
      box.innerHTML = `
        <p class="card-text">${escapeHtml(r.question)}</p>
        ${
          state.riddleRevealed
            ? `<div class="riddle-answer">💡 ${escapeHtml(r.answer)}</div>`
            : `<button type="button" class="card-action" id="btn-reveal-riddle" style="margin-top:0.65rem;">Voir la réponse</button>`
        }
      `;
      const revBtn = document.getElementById("btn-reveal-riddle");
      if (revBtn) {
        revBtn.addEventListener("click", () => {
          state.riddleRevealed = true;
          renderCultureCard();
        });
      }
    }
  }

  // --- PODCASTS ---
  function renderPodcasts() {
    const el = document.getElementById("podcasts-list");
    el.innerHTML = window.CULTURE_DATA.podcasts
      .map(
        (p) => `
        <a class="podcast-item" href="${p.url}" target="_blank" rel="noopener noreferrer">
          <div>
            <div class="podcast-show">${escapeHtml(p.show)}</div>
            <div class="podcast-title">${escapeHtml(p.title)}</div>
          </div>
          <div class="podcast-meta">
            <span>${escapeHtml(p.desc)}</span>
          </div>
        </a>`
      )
      .join("");
  }

  // --- VISIBILITÉ & THÈME ---
  function applyAppearanceAndModules() {
    document.documentElement.setAttribute("data-theme", config.theme || "vert-matin");

    const toggleEl = (id, visible) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", !visible);
    };

    toggleEl("module-weather", config.modules.weather);
    toggleEl("pill-transport", config.modules.transport);
    toggleEl("pill-seine", config.modules.seine);
    toggleEl("pill-air", config.modules.air);
    toggleEl("pill-pollen", config.modules.pollen);
    toggleEl("pill-countdown", config.modules.countdown);
    toggleEl("module-news", config.modules.news);
    toggleEl("module-agenda", config.modules.agenda);
    toggleEl("module-history", config.modules.history);
    toggleEl("module-word", config.modules.word);
    toggleEl("module-podcasts", config.modules.podcasts);
    toggleEl("module-live", config.modules.live);
    toggleEl("module-radar", config.modules.radar);
    renderLocalTemp();

    document.querySelectorAll(".theme-chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeChoice === config.theme);
    });
  }

  // --- PANNEAU DE RÉGLAGES ---
  function populateSettingsUI() {
    const modContainer = document.getElementById("module-toggles");
    modContainer.innerHTML = ALL_MODULES.map(
      (m) => `
      <label class="switch-row">
        <span>${m.label}</span>
        <input type="checkbox" data-mod="${m.id}" ${config.modules[m.id] ? "checked" : ""} />
      </label>`
    ).join("");

    const srcContainer = document.getElementById("sources-toggles");
    srcContainer.innerHTML = ALL_SOURCES.map(
      (s) => `
      <label class="switch-row">
        <span>${s.label} <small style="color:var(--text-muted)">(${s.category})</small></span>
        <input type="checkbox" data-src="${s.key}" ${config.sources[s.key] ? "checked" : ""} />
      </label>`
    ).join("");

    document.getElementById("setting-news-speed").value = String(config.newsSpeed);
    document.getElementById("setting-city").value = config.city;
    document.getElementById("setting-lat").value = config.lat;
    document.getElementById("setting-lon").value = config.lon;
    document.getElementById("setting-seine-station").value = config.seineStation;
    document.getElementById("setting-vigilance-dept").value = config.vigilanceDept;
    document.getElementById("setting-lines").value = config.lines.join(", ");
    document.getElementById("setting-transport-url").value = config.transportUrl || "";
    document.getElementById("sim-weather").checked = config.sim.weather;
    document.getElementById("sim-seine").checked = config.sim.seine;
    document.getElementById("sim-transport").checked = config.sim.transport;
    const forgetBtn = document.getElementById("btn-forget-live");
    const hasChoices = Object.keys(config.liveApps || {}).length > 0;
    forgetBtn.textContent = hasChoices ? "Oublier mes choix d'appli" : "Aucun choix enregistré";
    forgetBtn.disabled = !hasChoices;
  }

  function openSettings(open) {
    document.getElementById("settings-backdrop").classList.toggle("hidden", !open);
    document.getElementById("settings-drawer").classList.toggle("hidden", !open);
  }

  // --- CHARGEMENT COMPLET DES DONNÉES ---
  async function syncAll() {
    const btn = document.getElementById("btn-refresh");
    btn.classList.add("spinning");
    renderEphemeris();

    const tasks = [
      BriefingAPI.getNeighborhoodTemp()
        .then((n) => {
          // On ignore la mesure si la ville réglée est loin de la zone Netatmo (plus de 5 km)
          state.netatmo = n && (!n.center || distanceKm(config.lat, config.lon, n.center.lat, n.center.lon) <= 5) ? n : null;
          renderLocalTemp();
        }),

      BriefingAPI.getWeather(config.lat, config.lon)
        .then((w) => {
          state.weather = w;
          renderWeather(w);
        })
        .catch(() => {
          document.getElementById("weather-desc").textContent = "Météo hors ligne — vérifiez votre connexion.";
        }),

      BriefingAPI.getAirQuality(config.lat, config.lon)
        .then((a) => {
          state.air = a;
        })
        .catch(() => {
          state.air = { aqi: 24, label: "Correct", status: "ok", pm25: "--", pm10: "--", no2: "--", o3: "--" };
        }),

      BriefingAPI.getPollen(config.lat, config.lon)
        .then((p) => {
          state.pollen = p;
        })
        .catch(() => {
          state.pollen = null;
        }),

      BriefingAPI.getVigilance(config.vigilanceDept)
        .then((v) => {
          state.vigilance = v;
        })
        .catch(() => {
          state.vigilance = null;
        }),

      BriefingAPI.getSeineLevel(config.seineStation)
        .then((s) => {
          state.seine = s;
        })
        .catch(() => {
          state.seine = {
            stationName: config.seineStation === "F706000101" ? "Suresnes" : "Paris-Austerlitz",
            meters: 2.15,
            trend: "stable",
            diff: 0,
            status: "ok",
            series: [{ meters: 2.12 }, { meters: 2.14 }, { meters: 2.15 }, { meters: 2.15 }]
          };
        }),

      BriefingAPI.getCalendarCountdowns()
        .then((c) => {
          state.calendar = c;
        })
        .catch(() => {}),

      BriefingAPI.getTransports(config.lines, config.transportUrl)
        .then((t) => {
          state.transport = t;
        })
        .catch(() => {}),

      BriefingAPI.getOnThisDay()
        .then((list) => {
          state.historyList = list;
          state.historyIdx = 0;
          renderHistory();
        })
        .catch(() => {}),

      BriefingAPI.getNewsFeeds()
        .then((feed) => {
          state.allNews = feed.items || [];
          applyNewsFilter();
        })
        .catch(() => {})
    ];

    await Promise.allSettled(tasks);
    renderPills();
    updatePauseUi();

    const nowStr = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date());
    document.getElementById("last-sync").textContent = `Mis à jour à ${nowStr}`;
    btn.classList.remove("spinning");
  }

  function distanceKm(lat1, lon1, lat2, lon2) {
    const rad = (d) => (d * Math.PI) / 180;
    const a =
      Math.sin(rad(lat2 - lat1) / 2) ** 2 +
      Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(a));
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // --- ÉVÉNEMENTS ---
  function bindEvents() {
    document.getElementById("btn-refresh").addEventListener("click", syncAll);
    document.getElementById("btn-settings").addEventListener("click", () => {
      populateSettingsUI();
      openSettings(true);
    });
    document.getElementById("btn-close-settings").addEventListener("click", () => openSettings(false));
    document.getElementById("settings-backdrop").addEventListener("click", () => openSettings(false));

    // Pastilles dépliables
    document.getElementById("pills-row").addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      const panel = btn.dataset.panel;
      state.activePill = state.activePill === panel ? null : panel;
      renderPillDrawer(state.activePill);
    });

    // Fil actu
    const newsStrip = document.getElementById("module-news");
    newsStrip.addEventListener("mouseenter", () => {
      state.newsPausedHover = true;
      updatePauseUi();
    });
    newsStrip.addEventListener("mouseleave", () => {
      state.newsPausedHover = false;
      updatePauseUi();
    });

    document.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.newsFilter = btn.dataset.filter;
        applyNewsFilter();
      });
    });

    document.getElementById("news-prev").addEventListener("click", () => stepNews(-1));
    document.getElementById("news-next").addEventListener("click", () => stepNews(1));
    document.getElementById("news-toggle").addEventListener("click", () => {
      state.newsPausedManual = !state.newsPausedManual;
      updatePauseUi();
    });

    document.getElementById("news-body").addEventListener("click", (e) => {
      if (e.target.closest("a") || e.target.closest("button")) return;
      state.newsSummaryOpen = !state.newsSummaryOpen;
      renderCurrentNews(false);
      updatePauseUi();
    });

    document.getElementById("news-close-summary").addEventListener("click", () => {
      state.newsSummaryOpen = false;
      renderCurrentNews(false);
      updatePauseUi();
    });

    // Swipe tactile sur le fil actu
    let touchStartX = 0;
    newsStrip.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0].clientX;
      state.newsPausedHover = true;
      updatePauseUi();
    }, { passive: true });
    newsStrip.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 45) stepNews(dx < 0 ? 1 : -1);
      setTimeout(() => {
        state.newsPausedHover = false;
        updatePauseUi();
      }, 1500);
    }, { passive: true });

    // Agenda
    document.getElementById("agenda-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const textEl = document.getElementById("agenda-input");
      const timeEl = document.getElementById("agenda-time");
      const text = textEl.value.trim();
      if (!text) return;
      const items = loadAgenda();
      items.unshift({ id: String(Date.now()), time: timeEl.value, text, done: false });
      saveAgenda(items);
      textEl.value = "";
      timeEl.value = "";
      renderAgenda();
    });

    document.getElementById("agenda-list").addEventListener("click", (e) => {
      const delId = e.target.dataset.delAgenda;
      if (delId) {
        const items = loadAgenda().filter((i) => i.id !== delId);
        saveAgenda(items);
        renderAgenda();
        return;
      }
      const toggleId = e.target.dataset.toggleAgenda;
      if (toggleId) {
        const items = loadAgenda().map((i) => (i.id === toggleId ? { ...i, done: !i.done } : i));
        saveAgenda(items);
        renderAgenda();
      }
    });

    // Ce jour-là
    document.getElementById("history-next").addEventListener("click", () => {
      if (!state.historyList.length) return;
      state.historyIdx = (state.historyIdx + 1) % state.historyList.length;
      renderHistory();
    });

    // Mot rare / Énigme
    document.getElementById("culture-switch").addEventListener("click", () => {
      state.cultureMode = state.cultureMode === "word" ? "riddle" : "word";
      state.riddleRevealed = false;
      renderCultureCard();
    });
    document.getElementById("culture-shuffle").addEventListener("click", () => {
      state.cultureOffset += 1;
      state.riddleRevealed = false;
      renderCultureCard();
    });

    // Radar : rayon de la médiane
    document.getElementById("radar-radius").addEventListener("input", (e) => {
      config.netatmoRadius = RADAR_STEPS[Number(e.target.value)] ?? DEFAULT_CONFIG.netatmoRadius;
      renderLocalTemp();
    });
    document.getElementById("radar-radius").addEventListener("change", saveConfig);

    // Direct TV
    document.getElementById("live-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-live]");
      if (btn) startLive(btn.dataset.live);
    });
    document.getElementById("live-options").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-live-option]");
      if (!btn || !state.liveChoice) return;
      const ch = LIVE_CHANNELS.find((c) => c.id === state.liveChoice);
      const opt = ch && ch.options.find((o) => o.id === btn.dataset.liveOption);
      if (!opt) return;
      if (document.getElementById("live-remember").checked) {
        config.liveApps[ch.id] = opt.id;
        saveConfig();
        renderLiveCard();
      }
      closeLiveChooser();
      openLiveUrl(opt.url);
    });
    document.getElementById("live-cancel").addEventListener("click", closeLiveChooser);
    document.getElementById("live-backdrop").addEventListener("click", closeLiveChooser);
    document.getElementById("btn-forget-live").addEventListener("click", () => {
      config.liveApps = {};
      saveConfig();
      renderLiveCard();
      document.getElementById("btn-forget-live").textContent = "C'est oublié ✓";
    });

    // Réglages : thèmes
    document.getElementById("theme-picker").addEventListener("click", (e) => {
      const btn = e.target.closest(".theme-chip");
      if (!btn) return;
      config.theme = btn.dataset.themeChoice;
      saveConfig();
      applyAppearanceAndModules();
    });

    // Réglages : modules et sources
    document.getElementById("module-toggles").addEventListener("change", (e) => {
      const id = e.target.dataset.mod;
      if (!id) return;
      config.modules[id] = e.target.checked;
      saveConfig();
      applyAppearanceAndModules();
    });

    document.getElementById("sources-toggles").addEventListener("change", (e) => {
      const key = e.target.dataset.src;
      if (!key) return;
      config.sources[key] = e.target.checked;
      saveConfig();
      applyNewsFilter();
    });

    document.getElementById("setting-news-speed").addEventListener("change", (e) => {
      config.newsSpeed = Number(e.target.value);
      state.newsElapsed = 0;
      saveConfig();
      updatePauseUi();
    });

    const saveGeo = () => {
      config.city = document.getElementById("setting-city").value.trim() || DEFAULT_CONFIG.city;
      config.lat = Number(document.getElementById("setting-lat").value) || DEFAULT_CONFIG.lat;
      config.lon = Number(document.getElementById("setting-lon").value) || DEFAULT_CONFIG.lon;
      config.seineStation = document.getElementById("setting-seine-station").value;
      config.vigilanceDept =
        document.getElementById("setting-vigilance-dept").value.trim().toUpperCase() || DEFAULT_CONFIG.vigilanceDept;
      saveConfig();
      syncAll();
    };
    ["setting-city", "setting-lat", "setting-lon", "setting-seine-station", "setting-vigilance-dept"].forEach((id) => {
      document.getElementById(id).addEventListener("change", saveGeo);
    });

    document.getElementById("setting-lines").addEventListener("change", (e) => {
      config.lines = e.target.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!config.lines.length) config.lines = [...DEFAULT_CONFIG.lines];
      saveConfig();
      syncAll();
    });

    document.getElementById("setting-transport-url").addEventListener("change", (e) => {
      config.transportUrl = e.target.value.trim();
      saveConfig();
      syncAll();
    });

    // Simulateur
    const bindSim = (elId, key) => {
      document.getElementById(elId).addEventListener("change", (e) => {
        config.sim[key] = e.target.checked;
        saveConfig();
        renderPills();
      });
    };
    bindSim("sim-weather", "weather");
    bindSim("sim-seine", "seine");
    bindSim("sim-transport", "transport");

    // Export / Import / Reset
    document.getElementById("btn-export-config").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "briefing-matinal-config.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("input-import-config").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          config = {
            ...DEFAULT_CONFIG,
            ...parsed,
            modules: { ...DEFAULT_CONFIG.modules, ...(parsed.modules || {}) },
            sources: { ...DEFAULT_CONFIG.sources, ...(parsed.sources || {}) },
            sim: { ...DEFAULT_CONFIG.sim, ...(parsed.sim || {}) },
            liveApps: { ...(parsed.liveApps || {}) }
          };
          saveConfig();
          renderLiveCard();
          applyAppearanceAndModules();
          populateSettingsUI();
          syncAll();
        } catch {
          alert("Fichier JSON invalide.");
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("btn-reset-config").addEventListener("click", () => {
      config = structuredClone(DEFAULT_CONFIG);
      saveConfig();
      renderLiveCard();
      applyAppearanceAndModules();
      populateSettingsUI();
      syncAll();
    });
  }

  // --- INITIALISATION ---
  function init() {
    applyAppearanceAndModules();
    renderAgenda();
    renderCultureCard();
    renderPodcasts();
    renderLiveCard();
    bindEvents();
    startNewsTicker();
    syncAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
