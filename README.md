# Living Water Wallpaper

Interactive animated ocean wallpaper with dynamic time-of-day lighting, real-world weather, procedural sparkles, wind-driven waves, and mouse ripples. Built for [Lively Wallpaper](https://www.rocksdanister.com/lively/) on Windows.

![Preview](assets/preview.gif)

## Features

- **Endless water surface** with GPU-driven waves and specular sparkles
- **Continuous time-of-day** — water colour, light, and sun/moon direction blend smoothly with the system clock
- **Weather integration** via [Open-Meteo](https://open-meteo.com/) (no API key)
  - **Sunny** — calm, bright water and strong sparkles
  - **Cloudy** — softer light, cooler tones, gentler shimmer
  - **Rain** — falling droplets, impact ripples, darker disturbed water
- **Wind** steers wave travel and subtly scales amplitude / speed
- **Mouse ripples** when you move the cursor over the water
- Runs as a self-contained **HTML wallpaper** (no local server required)

## Requirements

- [Lively Wallpaper](https://github.com/rocksdanister/lively/releases) for Windows
- Internet connection (Three.js CDN + weather API)
- Location permission recommended for accurate local weather (falls back to a default ocean location if denied)

## Install in Lively

1. Clone or download this repository.
2. Replace `assets/icon.png` and `assets/preview.gif` with your own thumbnail / preview if you want (placeholders are included).
3. Open **Lively Wallpaper**.
4. Drag this project folder into Lively, or use **Install** and select the folder.
5. Set **Living Water Wallpaper** as your wallpaper.

The entry file is `index.html`. Metadata lives in `LivelyInfo.json` / `lively.json`.

## Project layout

```
├── index.html           # Wallpaper entry (Three.js scene + shaders)
├── WeatherManager.js    # Open-Meteo fetch, cache, sunny/cloudy/rain mapping
├── lively.json          # Wallpaper metadata
├── LivelyInfo.json      # Same metadata (used by Lively on import)
└── assets/
    ├── icon.png         # Library thumbnail
    ├── preview.gif      # Animated preview
    └── README.txt
```

## Controls

| Key | Action |
|-----|--------|
| `D` | Skip time of day forward by 2 hours (debug) |
| `1` | Force **Sunny** weather |
| `2` | Force **Cloudy** weather |
| `3` | Force **Rain** weather |
| `0` | Clear weather override (use live API again) |

Move the mouse over the water to create ripples.

## Weather

`WeatherManager` requests the browser location, then fetches current conditions from Open-Meteo about every **30 minutes**. Results are cached; shader uniforms update only when weather changes, and visual transitions blend over ~12 seconds.

Weather codes map to three states only: **Sunny**, **Cloudy**, and **Rain** (unknown codes → Cloudy).

## Development preview

You can open the folder in a browser for testing. Because of ES modules and geolocation, a simple static server is convenient during development:

```bash
npx serve
```

For desktop use, prefer Lively — it loads the files directly and does not need `npx serve`.

## Tech

- Three.js (r160) via CDN
- Custom GLSL water + sparkle shaders
- Open-Meteo Forecast API
- Vanilla ES modules (no build step)

## Author

**Tanisha Thapa**

## License

MIT
