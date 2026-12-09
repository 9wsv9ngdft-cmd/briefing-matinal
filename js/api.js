window.BriefingAPI = (() => {
  const WMO_CODES = {
    0: { icon: "☀️", label: "Ciel dégagé" },
    1: { icon: "🌤️", label: "Peu nuageux" },
    2: { icon: "⛅", label: "Partiellement nuageux" },
    3: { icon: "☁️", label: "Couvert" },
    45: { icon: "🌫️", label: "Brouillard" },
    48: { icon: "🌫️", label: "Brouillard givrant" },
    51: { icon: "🌦️", label: "Bruine légère" },
    53: { icon: "🌦️", label: "Bruine modérée" },
    55: { icon: "🌧️", label: "Bruine dense" },
    61: { icon: "🌧️", label: "Pluie faible" },
    63: { icon: "🌧️", label: "Pluie modérée" },
    65: { icon: "🌧️", label: "Pluie forte" },
    71: { icon: "❄️", label: "Neige faible" },
    73: { icon: "❄️", label: "Neige modérée" },
    75: { icon: "❄️", label: "Neige forte" },
    80: { icon: "🌦️", label: "Averses faibles" },
    81: { icon: "🌧️", label: "Averses modérées" },
    82: { icon: "⛈️", label: "Averses fortes" },
    95: { icon: "⛈️", label: "Orage" },
    96: { icon: "⛈️", label: "Orage avec grêle" },
    99: { icon: "⛈️", label: "Orage fort" }
  };

  function getWmo(code) {
    return WMO_CODES[code] || { icon: "⛅", label: "Temps variable" };
  }

  async function fetchJson(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // 1. Météo 6 heures + éphémérides soleil (Open-Meteo, gratuit sans clé)
  async function getWeather(lat, lon) {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
      `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day` +
      `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,uv_index` +
      `&daily=sunrise,sunset,uv_index_max,temperature_2m_max,temperature_2m_min` +
      `&timezone=Europe%2FParis&forecast_days=2`;

    const data = await fetchJson(url);
    const now = new Date();
    const times = data.hourly.time || [];

    // Trouver l'index de l'heure courante ou suivante
    let startIdx = times.findIndex((t) => new Date(t) >= now);
    if (startIdx < 0) startIdx = 0;

    const next6 = [];
    for (let i = startIdx; i < Math.min(startIdx + 6, times.length); i++) {
      const dt = new Date(times[i]);
      const code = data.hourly.weather_code[i];
      next6.push({
        hourLabel: `${String(dt.getHours()).padStart(2, "0")}h`,
        temp: Math.round(data.hourly.temperature_2m[i]),
        rainProb: Math.round(data.hourly.precipitation_probability[i] || 0),
        rainMm: Number((data.hourly.precipitation[i] || 0).toFixed(1)),
        uv: Number((data.hourly.uv_index[i] || 0).toFixed(1)),
        ...getWmo(code)
      });
    }

    const cur = data.current;
    const sunriseIso = data.daily?.sunrise?.[0];
    const sunsetIso = data.daily?.sunset?.[0];
    const wmoCur = getWmo(cur.weather_code);

    return {
      temp: Math.round(cur.temperature_2m),
      feelsLike: Math.round(cur.apparent_temperature),
      wind: Math.round(cur.wind_speed_10m),
      code: cur.weather_code,
      icon: wmoCur.icon,
      label: wmoCur.label,
      uvMax: Math.round(data.daily?.uv_index_max?.[0] || 0),
      sunrise: sunriseIso ? sunriseIso.slice(11, 16) : null,
      sunset: sunsetIso ? sunsetIso.slice(11, 16) : null,
      sunriseDate: sunriseIso ? new Date(sunriseIso) : null,
      sunsetDate: sunsetIso ? new Date(sunsetIso) : null,
      next6
    };
  }

  // 2. Qualité de l'air (Open-Meteo Air Quality, gratuit sans clé)
  async function getAirQuality(lat, lon) {
    const url =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
      `&current=european_aqi,pm10,pm2_5,nitrogen_dioxide,ozone&timezone=Europe%2FParis`;
    const data = await fetchJson(url);
    const cur = data.current || {};
    const aqi = Math.round(cur.european_aqi ?? 25);

    let label = "Bon";
    let status = "ok";
    if (aqi > 80) { label = "Mauvais"; status = "alert"; }
    else if (aqi > 60) { label = "Médiocre"; status = "warn"; }
    else if (aqi > 40) { label = "Moyen"; status = "warn"; }
    else if (aqi > 20) { label = "Correct"; status = "ok"; }

    return {
      aqi,
      label,
      status,
      pm25: cur.pm2_5 != null ? Number(cur.pm2_5).toFixed(1) : "--",
      pm10: cur.pm10 != null ? Number(cur.pm10).toFixed(1) : "--",
      no2: cur.nitrogen_dioxide != null ? Number(cur.nitrogen_dioxide).toFixed(1) : "--",
      o3: cur.ozone != null ? Number(cur.ozone).toFixed(1) : "--"
    };
  }

  // 3. Niveau de la Seine (Hub'Eau Hydrométrie v2, gratuit sans clé)
  async function getSeineLevel(stationCode = "F700000103") {
    const stationNames = {
      F700000103: "Paris-Austerlitz",
      F706000101: "Suresnes"
    };

    const url = `https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?code_entite=${encodeURIComponent(stationCode)}&grandeur_hydro=H&size=96`;
    const data = await fetchJson(url);
    const obs = (data.data || [])
      .filter((o) => typeof o.resultat_obs === "number")
      .sort((a, b) => new Date(a.date_obs) - new Date(b.date_obs));

    if (!obs.length) throw new Error("Aucune observation Hub'Eau");

    // Hub'Eau renvoie la hauteur en mm -> conversion en mètres
    const points = obs.map((o) => ({
      time: o.date_obs,
      meters: Number((o.resultat_obs / 1000).toFixed(2))
    }));

    const latest = points[points.length - 1];
    const earlierIdx = Math.max(0, points.length - 18);
    const diff = latest.meters - points[earlierIdx].meters;

    let trend = "stable";
    if (diff >= 0.05) trend = "en hausse";
    else if (diff <= -0.05) trend = "en baisse";

    let status = "ok";
    if (latest.meters >= 4.3) status = "alert";
    else if (latest.meters >= 3.2 || diff >= 0.25) status = "warn";

    return {
      stationName: stationNames[stationCode] || stationCode,
      meters: latest.meters,
      trend,
      diff: Number(diff.toFixed(2)),
      status,
      updatedAt: latest.time,
      series: points.slice(-24)
    };
  }

  // 4. Jours fériés & Vacances scolaires Zone C
  async function getCalendarCountdowns() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const year = today.getFullYear();

    let holidays = [];
    try {
      const [h1, h2] = await Promise.all([
        fetchJson(`https://calendrier.api.gouv.fr/jours-feries/metropole/${year}.json`),
        fetchJson(`https://calendrier.api.gouv.fr/jours-feries/metropole/${year + 1}.json`)
      ]);
      const combined = { ...h1, ...h2 };
      holidays = Object.entries(combined)
        .map(([date, name]) => ({ date, name }))
        .filter((h) => new Date(h.date + "T00:00:00") >= today)
        .sort((a, b) => a.date.localeCompare(b.date));
    } catch {
      holidays = window.CULTURE_DATA.fallbackPublicHolidays.filter(
        (h) => new Date(h.date + "T00:00:00") >= today
      );
    }

    let vacations = [];
    try {
      const todayIso = today.toISOString().slice(0, 10);
      const vacUrl =
        `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records` +
        `?where=${encodeURIComponent(`zones="Zone C" AND end_date>="${todayIso}"`)}` +
        `&order_by=${encodeURIComponent("start_date ASC")}&limit=12`;
      const vacData = await fetchJson(vacUrl);
      const seen = new Set();
      vacations = (vacData.results || [])
        .filter((r) => r.description && r.start_date && r.end_date)
        .filter((r) => {
          const key = `${r.description}-${r.start_date.slice(0, 10)}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((r) => ({
          name: r.description,
          start: r.start_date.slice(0, 10),
          end: r.end_date.slice(0, 10)
        }));
      if (!vacations.length) throw new Error("Empty Zone C");
    } catch {
      vacations = window.CULTURE_DATA.fallbackZoneC.filter(
        (v) => new Date(v.end + "T00:00:00") >= today
      );
    }

    const daysBetween = (isoDate) => {
      const target = new Date(isoDate + "T00:00:00");
      return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
    };

    const nextHoliday = holidays[0]
      ? { ...holidays[0], days: daysBetween(holidays[0].date) }
      : null;

    let nextVacation = null;
    if (vacations[0]) {
      const startDays = daysBetween(vacations[0].start);
      const endDays = daysBetween(vacations[0].end);
      nextVacation = {
        ...vacations[0],
        inProgress: startDays <= 0 && endDays >= 0,
        days: startDays <= 0 ? endDays : startDays
      };
    }

    return {
      nextHoliday,
      nextVacation,
      upcomingHolidays: holidays.slice(0, 4).map((h) => ({ ...h, days: daysBetween(h.date) })),
      upcomingVacations: vacations.slice(0, 3).map((v) => ({ ...v, days: daysBetween(v.start) }))
    };
  }

  // 5. Wikipédia « Ce jour-là »
  async function getOnThisDay() {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    try {
      const data = await fetchJson(
        `https://fr.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`
      );
      const list = (data.selected || [])
        .filter((e) => e.year && e.text)
        .slice(0, 8)
        .map((e) => ({
          year: e.year,
          text: e.text,
          url: e.pages?.[0]?.content_urls?.desktop?.page || null
        }));
      if (list.length) return list;
    } catch {
      // Fallback ci-dessous
    }
    return window.CULTURE_DATA.fallbackHistory;
  }

  // 6. Flux d'actualités (live via server_local.py en local, ou ./data/feeds.json sur GitHub Pages)
  async function getNewsFeeds() {
    const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (isLocal) {
      try {
        const live = await fetchJson("./api/feeds", 6000);
        if (live && Array.isArray(live.items) && live.items.length) return live;
      } catch {
        // Repli silencieux sur data/feeds.json
      }
    }
    return await fetchJson(`./data/feeds.json?t=${Math.floor(Date.now() / 60000)}`);
  }

  // 7. Transports (endpoint personnel optionnel ou état local propre)
  async function getTransports(lines, customUrl) {
    if (customUrl && customUrl.trim()) {
      try {
        const data = await fetchJson(customUrl.trim(), 5000);
        if (data && Array.isArray(data.lines)) return data;
      } catch {
        // Repli propre ci-dessous
      }
    }
    return {
      globalStatus: "ok",
      globalLabel: "Tout roule",
      sourceNote: "Statut local par défaut (branchez votre endpoint PRIM / Home Assistant dans les réglages pour le temps réel).",
      lines: lines.map((name) => ({
        name,
        status: "ok",
        label: "Trafic normal",
        note: "Aucune perturbation signalée"
      }))
    };
  }

  // 8. Température du quartier : médiane des stations Netatmo voisines,
  // calculée par la GitHub Action dans ./data/netatmo.json (null si absente ou trop ancienne)
  async function getNeighborhoodTemp(maxAgeMinutes = 180) {
    try {
      const data = await fetchJson(`./data/netatmo.json?t=${Math.floor(Date.now() / 60000)}`, 5000);
      const median = data?.temperature?.median;
      const updated = data?.updated_at ? new Date(data.updated_at) : null;
      if (typeof median !== "number" || !updated || isNaN(updated)) return null;
      const ageMin = Math.round((Date.now() - updated.getTime()) / 60000);
      if (ageMin > maxAgeMinutes) return null;
      return {
        temp: Math.round(median),
        exact: median,
        min: data.temperature.min,
        max: data.temperature.max,
        humidity: data.humidity,
        rain60: data.rain_60min,
        stations: data.stations,
        radiusKm: data.radius_km,
        center: data.center || null,
        ageMin
      };
    } catch {
      return null;
    }
  }

  return {
    getNeighborhoodTemp,
    getWeather,
    getAirQuality,
    getSeineLevel,
    getCalendarCountdowns,
    getOnThisDay,
    getNewsFeeds,
    getTransports
  };
})();
