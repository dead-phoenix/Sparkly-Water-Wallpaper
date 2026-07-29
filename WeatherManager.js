/**
 * WeatherManager — fetches real-world weather and exposes a small cached state
 * for the wallpaper. Never call from the animation loop; poll on a timer only.
 *
 * Open-Meteo (no API key): weather code, wind speed (km/h), wind direction (°).
 */

/** @enum {number} Internal wallpaper weather states (also used as shader uWeatherState). */
export const WeatherState = Object.freeze({
  SUNNY: 0,
  CLOUDY: 1,
  RAIN: 2,
});

const FETCH_INTERVAL_MS = 30 * 60 * 1000;
const DEFAULT_COORDS = { lat: 20.0, lon: 0.0 }; // ocean fallback if geolocation fails

/**
 * Map WMO weather codes (Open-Meteo) → SUNNY | CLOUDY | RAIN.
 * Unknown codes default to CLOUDY.
 * @param {number} code
 * @returns {number} WeatherState
 */
export function mapWeatherCode(code) {
  const c = code | 0;
  // Clear / mainly clear
  if (c === 0 || c === 1) return WeatherState.SUNNY;
  // Partly cloudy, overcast, fog, depositing rime fog
  if (c === 2 || c === 3 || c === 45 || c === 48) return WeatherState.CLOUDY;
  // Drizzle, rain, freezing rain, rain showers, thunderstorm
  if (
    (c >= 51 && c <= 67) ||
    (c >= 80 && c <= 82) ||
    (c >= 95 && c <= 99)
  ) {
    return WeatherState.RAIN;
  }
  // Snow and everything else → cloudy (no dedicated snow state)
  return WeatherState.CLOUDY;
}

/**
 * Derive a 0–1 rain intensity from the WMO code (used only when state is RAIN).
 * @param {number} code
 * @returns {number}
 */
export function rainIntensityFromCode(code) {
  const c = code | 0;
  if (c >= 95) return 1.0;          // thunderstorm
  if (c === 65 || c === 67 || c === 82) return 0.9; // heavy rain
  if (c === 63 || c === 81) return 0.7;
  if (c === 61 || c === 80) return 0.55;
  if (c >= 56 && c <= 57) return 0.5; // freezing drizzle
  if (c >= 51 && c <= 55) return 0.35; // drizzle
  if (c >= 66 && c <= 67) return 0.75;
  return 0.5;
}

/**
 * @typedef {Object} WeatherSnapshot
 * @property {number} state        WeatherState (0/1/2)
 * @property {number} windSpeed    km/h
 * @property {number} windDirection degrees meteorological (from), 0=N
 * @property {number} rainIntensity 0–1
 * @property {number} weatherCode  raw WMO code
 * @property {boolean} fromDebug   true when forced by keys 1/2/3
 */

export class WeatherManager {
  /**
   * @param {Object} opts
   * @param {(snap: WeatherSnapshot) => void} [opts.onChange] called when cached weather changes
   * @param {number} [opts.intervalMs] fetch interval (default 30 min)
   */
  constructor({ onChange = null, intervalMs = FETCH_INTERVAL_MS } = {}) {
    this.onChange = onChange;
    this.intervalMs = intervalMs;
    /** @type {WeatherSnapshot} */
    this._cache = {
      state: WeatherState.SUNNY,
      windSpeed: 8,
      windDirection: 90,
      rainIntensity: 0,
      weatherCode: 0,
      fromDebug: false,
    };
    /** @type {WeatherSnapshot|null} debug override; null = use API cache */
    this._debug = null;
    this._timer = null;
    this._coords = null;
  }

  /** Latest effective weather (debug override wins). */
  getCurrent() {
    return this._debug ? { ...this._debug } : { ...this._cache };
  }

  /**
   * Temporarily force a weather state for development (keys 1/2/3).
   * Preserves last known wind so wave direction stays plausible.
   * @param {number} state WeatherState
   */
  setDebugState(state) {
    const windSpeed = this._cache.windSpeed;
    const windDirection = this._cache.windDirection;
    const rainIntensity =
      state === WeatherState.RAIN
        ? Math.max(0.55, this._cache.rainIntensity || 0.7)
        : 0;
    this._debug = {
      state,
      windSpeed,
      windDirection,
      rainIntensity,
      weatherCode: -1,
      fromDebug: true,
    };
    this._emit();
  }

  /** Clear debug override and re-emit API cache. */
  clearDebug() {
    if (!this._debug) return;
    this._debug = null;
    this._emit();
  }

  /**
   * Resolve location, fetch once, then poll every intervalMs.
   * Safe to call once at startup — never from rAF.
   */
  async start() {
    this._coords = await this._getCoords();
    await this.refresh();
    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => {
      this.refresh().catch(() => {});
    }, this.intervalMs);
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  /** Fetch current conditions and update cache if something meaningful changed. */
  async refresh() {
    if (!this._coords) this._coords = await this._getCoords();
    const { lat, lon } = this._coords;
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat}&longitude=${lon}` +
      `&current=weather_code,wind_speed_10m,wind_direction_10m`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current || {};
    const code = cur.weather_code ?? 0;
    const state = mapWeatherCode(code);
    const next = {
      state,
      windSpeed: Number(cur.wind_speed_10m) || 0,
      windDirection: Number(cur.wind_direction_10m) || 0,
      rainIntensity: state === WeatherState.RAIN ? rainIntensityFromCode(code) : 0,
      weatherCode: code,
      fromDebug: false,
    };

    if (!this._changed(this._cache, next)) return;
    this._cache = next;
    // Only push to listeners when not in debug override
    if (!this._debug) this._emit();
  }

  _emit() {
    if (typeof this.onChange === "function") this.onChange(this.getCurrent());
  }

  _changed(a, b) {
    return (
      a.state !== b.state ||
      a.rainIntensity !== b.rainIntensity ||
      Math.abs(a.windSpeed - b.windSpeed) > 0.5 ||
      Math.abs(a.windDirection - b.windDirection) > 5
    );
  }

  _getCoords() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ ...DEFAULT_COORDS });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          }),
        () => resolve({ ...DEFAULT_COORDS }),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 3600000 }
      );
    });
  }
}
