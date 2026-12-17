/**
 * Downloads the city's own building outlines round Sörnäinen, for blender/sornainen.py to start from.
 *
 *   npm run city
 *
 * From Helsinki's open map service (CC BY 4.0, see CREDITS.md). Coordinates are ETRS-GK25 (EPSG:3879), in metres.
 * They go to blender/data/sornainen/, which stays out of git. The city updates these daily, so a later run can
 * differ a little.
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = 'blender/data/sornainen'
const [WEST, SOUTH, EAST, NORTH] = [25497640, 6674880, 25497960, 6675200]

const response = await fetch(
  `https://kartta.hel.fi/ws/geoserver/avoindata/wfs?${new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    outputFormat: 'application/json',
    srsName: 'EPSG:3879',
    typeNames: 'avoindata:Rakennukset_alue_rekisteritiedot',
    bbox: `${WEST},${SOUTH},${EAST},${NORTH},EPSG:3879`,
  })}`,
)
const text = await response.text()
if (!response.ok || text.includes('ExceptionReport')) throw new Error(`${response.status}: ${text.slice(0, 300)}`)
mkdirSync(OUT, { recursive: true })
writeFileSync(`${OUT}/buildings.json`, text)
console.log(`buildings: ${JSON.parse(text).features.length} shapes`)
