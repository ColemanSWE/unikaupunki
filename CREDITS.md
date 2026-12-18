# Assets and licences

Every asset is either made here by a script or a free one used under its licence, then retextured in Blender to
fit the look. This is a non-commercial project.

**Fine to use:** CC0 (Poly Haven, ambientCG, Kenney), CC BY, and CC BY-SA if we share the changed asset under the
same licence. CC BY-NC is fine while nothing here earns money, but mark it NC below so it can be found and
replaced if that changes.

**Not usable:** anything marked ND (no derivatives), because retexturing is a derivative; "editorial use only";
assets ripped from games; anything with no stated licence.

Add a row when the asset goes in, not later. Keep the author's credit line exactly as they ask for it.

## Made here

| Asset | Made by |
| --- | --- |
| Sörnäinen: geometry, lettering (Blender's built-in font, and Anton below), materials and poster | `blender/sornainen.py`, `blender/place.py`, `blender/bryce_look.py`, `scripts/drive.mjs --poster`. Three buildings start from the city's outlines below |
| The interface: ticket, radio, loading wire, saucer | `src/ui/` (drawn in CSS and SVG, with the system's own fonts) |
| Hakaniemi: geometry, lettering (Blender's built-in font, and Anton below), materials. Nothing was traced or measured | `blender/hakaniemi.py`, `blender/parts.py`, `blender/place.py`, `blender/bryce_look.py` |
| Senaatintori: geometry, lettering (Blender's built-in font), materials. Nothing was traced or measured | `blender/senaatintori.py`, `blender/parts.py`, `blender/place.py`, `blender/bryce_look.py` |
| Placeholder chords, bells, pulse, pane notes, the awning's snap, the market's knocks, page and clicks, and room reverb | `src/audio/` (synthesised in the browser) |

## From elsewhere

| Asset | Author | Source | Licence | What we changed |
| --- | --- | --- | --- | --- |
| Building outlines | City of Helsinki | [Helsinki's open map service](https://kartta.hel.fi/ws/geoserver/avoindata), fetched by `scripts/fetch-city.mjs` | CC BY 4.0 | Simplified, turned to a local grid, and the yellow house, the balconies and the supermarket in `public/scenes/rooms/sornainen.glb` built on them |
| Anton, the street names' typeface | The Anton Project Authors | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/anton) | SIL OFL 1.1 (`blender/fonts/OFL.txt`) | Extruded and bent into shapes. Only the shapes go to the browser |
| 3D mesh 2017, aerial photo 2026 | City of Helsinki | [3D city model](https://hri.fi/data/en/dataset/helsingin-3d-kaupunkimalli), [open map service](https://kartta.hel.fi/ws/geoserver/avoindata) | CC BY 4.0 | Only measured: building heights, the track, the station and the tower |

Photos were looked at for the facades, and nothing was copied from them. They're listed in
[docs/codex-brief.md](docs/codex-brief.md).
