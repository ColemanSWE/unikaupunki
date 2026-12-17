# Brief for Codex: how Sörnäinen should look

**Answered, and partly overtaken.** The questions were about a true-to-life square, which the owner then found too
true to life (2026-12-16). The place is now a surreal version of itself, and the new questions are in
[dream-brief.md](dream-brief.md). The questions and answers below are as they were written. Where they disagree with
the dream brief, the dream brief wins.

| Answer | Now |
| --- | --- |
| 3, 4, 5: deep blue sky over a thin peach horizon, one lit window in ten with a few greenish, orange kept for the train, a red M, bottle-green glass edges | Done |
| 5, 6: four panes at bays 19, 16, 13 and 11, ringing D, A, E and F | Done. They open about 70 cm, not 8, to show from across the square. The second and third carriages ring them again, fainter |
| 6: the pipes as one drone, the echo on the stair rail | Next |
| 6: retire the disc | Kept, for now: it opens the yellow house (dream brief, 2) |
| 7: the coffee stand, no *Torille!*, no tram | Kept to. The stand isn't built, but its cup is on the horizon |
| 7: no lettering but the station's | Overtaken: the owner asked for more to show where you are, so there's one shop, Z-market, and small street names in WordArt |
| 8: the stairs go straight to Hakaniemi, the passage back to this square | The stairs do. The passage is open (dream brief, 4) |
| 1, 2, 8: ordinary buildings, real trees, streets that seem to go on | Overtaken |
| 9: the arrival | Moved. An upright phone gets its own, further back and turned to the M, with the A pane lifting in view |
| UI study: the ticket, the radio, the loading wire, the saucer, the hints, the focus corners | Done (`src/ui/`). The ticket's top edge is off the screen, and on a phone the full one comes up from the bottom |
| UI study: the first hints' wording | Changed with the controls (owner, 2026-12-17): on a PC you walk up, and a prompt says what E does |
| UI study: a fresh stub for each place | Done for the name. Marks of their own wait for Hakaniemi and Pasila |
| UI study: a postcard, and a link to an arrangement | Later, as it says |

## Questions

These answers are Codex's design recommendations. The camera and timing still need a walk-through.

### 1. How much of a building do we draw?

Now: flat plaster, plain windows, a stone base, simple bays and arches on the yellow house. From across the square
that reads well. Up close the walls are bare.

- Is bare right for a 1998 render, or does it need plaster grain, brick courses, drainpipes, doors?
- Which three details make the yellow house itself? Its photos show a white top floor, red roof, corner bays and
  arched ground-floor windows.
- Should one building be made of something it isn't, such as polished granite or chrome?

**Answer:**

Keep the broad, smooth plaster. Spend geometry where a walker can see a shadow under a sill, step into a recessed
doorway or follow a drainpipe down to its bent foot. Give the nearest doors a handle and a stone threshold.
Skip brick courses and plaster noise. The paving already supplies plenty of grain.

For Kinaporinkatu 1 keep three strong shapes. Project the corner bays far enough to shade one cheek, wrap the
white top floor round the corner under a thin red roof lip, and cut deep arches into the base. Let the blue
passage sit in the darkest arch. Keep the buildings ordinary. The impossible material is already underfoot.

### 2. Trees

Now: five smooth green balls on a pole. They're the least convincing thing in the square and they hide the sea.

- Balls, cones, flat cut-outs, glass, bare branches, or none?
- May we remove or shrink real ones to open the view to the sea?

**Answer:**

Keep the surveyed trunks where possible. Give each a fork and two or three unequal, angular masses of dark
olive foliage, with sky visible through the fork. Vary the lean. From the north end, lift the lowest branches
until the sea shows below them. Narrow a crown next, then omit the one tree still blocking the slit if necessary.
Keep enough leaves either side that one step sideways can lose the water again.

### 3. Light and hour

Now: low sun from the west, peach horizon, violet sky. About half the square is in shadow.

- Is this the hour? Should the sky be bluer, as in "peach fading into deep blue, with cold silver highlights"?
- Which one thing should the sun hit when you arrive?
- Lit windows: about one in seven, all the same warm yellow. How many, what colours, and should any of them change
  with the music?

**Answer:**

Keep the low west sun and the long divide across the paving. Push the upper sky to deep blue, with a short
violet transition and a thin peach horizon. Let the shaded granite go cool. Aim the last direct light at the
lifting edge of the second pane. A silver line should appear just as the first A sounds. Give that edge a
small bevel so it can catch the sun. Keep the pipes quieter with a duller steel finish.

Light about one apartment in ten, sometimes two adjoining windows in the same room. Mostly butter yellow,
a few pale greenish whites. Dim the big shop rectangles at the edges of the arrival shot. Keep every window
steady through the loop. The moving orange below them should be unmistakable.

### 4. The M

Your study says an orange M against the darkest wall. The real one is a white M on a red cube, and the station's
band is red and white; only the trains are orange. It's red now.

- Real red, or orange so that it belongs to the train?
- It stands at the station's west corner, at the right of the arrival view and not the left. Is that all right?

**Answer:**

Keep the white M on its red cube at the west corner, on the right. Frame it against a shaded bay with the
windows immediately behind it dark. Keep the red and white station band. Save orange for the moving train
and the market canopy it leads to.

### 5. Glass and train

- The strip is clear, with steel bars every few metres. Should it be tinted, frosted at the edges, cracked, wet?
- The study has four panes you can raise. Which four, how far apart, and how does a raised one look from a distance
  and from standing on it?
- The train has two cars and shows its roof. What should you see through it: roof machinery, lit windows, seats?
- What's in the tunnel when there's no train? Now: dark concrete and a row of cold lamps.

**Answer:**

Keep the glass clear, dry and intact. Give just the cut edges a faint bottle green. Keep the steel divisions.
For a first test number the 20 bays from 1 at the street to 20 at the house. Try 19, 16, 13 and 11 in the
train's direction for D4, A4, E5 and F5. Slide the whole group to fit the foreground if needed. At 2.61 m
per bay the gaps are 7.83, 7.83 and 5.22 m. At 64 BPM that takes 5.568 m/s through the group for 3+3+2
eighths. Check the front window against the audio clock before fixing the positions.

Hinge the far edge and lift the edge nearest arrival about 8 cm. From across the square you see a white stroke.
Standing on it you see a dark wedge, the green thickness and a fine steel lip. Keep walking level. Keep the
square's mirror on the flat surface and use a simple highlight on the moving lip.

Leave most of the orange roof uninterrupted. Two dark vent covers and a narrow strip of warm window light
down the side are enough. Make the leading window distinct so you can anticipate a note. Leave the tunnel
empty between trains, with cold side lamps and two faint rails receding into black.

### 6. What else is playable

- The chrome disc on its stone is left from the prototype and belongs to no part of the study. Keep it, turn it into
  something from Sörnäinen, or remove it once the panes play?
- Four steel air pipes, 5.6 m tall, stand beside the station. They're real, and look like an instrument. Are they one?
- The study's chrome handrail: the one down the station stairs?

**Answer:**

Retire the disc and its stone when all four panes work. Keep the four pipes as the visible source of the
fan drone. Let them sound together without giving them separate controls. Use the chrome rail descending
the station stairs for the echo. Sliding up brings the echo closer while the taps stay dry. Move a short
orange glint along the rail with the train so the cue survives a poor reflection.

### 7. Signs, shops and art

- Real shop and brand names are left out. Invent some, leave them blank, or use shapes without words?
- The kiosk is shut and plain. What was it?
- *Torille!* by Komugi Ando and Teemu Salonen was finished on the square in 2024
  ([announcement](https://www.sttinfo.fi/tiedote/70404342/vaasanpuistikon-torille-teoskokonaisuus-on-valmistunut?lang=fi)).
  It's somebody's copyrighted work, so it isn't modelled. Leave it out, ask the artists, or leave an empty plinth?
- Trams: rails, stop and wires are there, with no tram. Should one ever pass?

**Answer:**

Use shapes on shop fascias, with the station name and M the only lettering. Make the kiosk a former coffee
stand, with a cream enamel cup on the fascia, a ribbed shutter and one circular stain on the serving ledge.
That's a clue to the spoon you hear before the first train. This is invented history and needs no close-up
reference. Leave Torille! out and keep the paving continuous. Leave the tram wires empty through the loop
so the first approaching wheels always belong to the train.

### 8. The edges, and the way out

- Streets end in open sea in every direction, and the land just stops. The study wants *one* implausibly narrow
  glimpse. Close the other ends, with what?
- What is behind the stairs, in place of the hall: Hakaniemi's market from study 2, or a metro platform first?
- Should the yellow house's passage lead to the same place, or a different one?

**Answer:**

From the north end, keep the slit just right of the square along the track sightline. Aim for about one
window's width of silver water between two dark walls. Extend the road and pavement beyond every other
visible end. Stagger simple apartment blocks a street back so the roads seem to turn behind them. Wrap the
ground around those corners and check from both sidewalks for exposed edges. Keep the surveyed foreground.

Take the stairs straight to Hakaniemi. At the last step let the orange of the departing car line up with
the underside of a striped awning. Carry the last stair echo into the first flap of cloth. Skip the platform.
Make the blue passage a short covered return to the north end of this square, facing the sea slit. That gives
the player a reason to find the second doorway and a fresh view of the same instrument.

### 9. Arrival

- The eye is 1.6 m up, standing. The study says just above a seated person's. A lower eye shows less of the glass.
  Which matters more?
- On a phone held upright only the pipes, part of the disc and the glass fit. What must be in that frame?

**Answer:**

Keep the 1.6 m walking eye for the first pass. The glass already looks shallow at arrival. Tilt down enough
to read all four lifting edges across the lower half. In portrait, turn toward the M and step back until the
diagonal glass, the lifting A pane and the red cube fit together. Let the pipes crop out. Check a silent first
pass on a phone. You should be able to point to the pane that just lifted and see the next crossing coming.

## UI study — The last ticket of the night

Imagine the Helsinki metro sold a pocket radio in 1998. It has a smoked blue plastic case, ivory lettering,
a little chrome tuning slider and a slot that prints paper tickets. Borrow pieces of it for the edges of
the screen. Leave the middle open for the city. These are ideas to try independently.

### The ticket that plays your arrangement

This is the one I'd prototype first. A small cream ticket peeks down from the top left. It says
**UNIKAUPUNKI** in condensed capitals with **Sörnäinen / Sörnäs** beneath. Four punch marks run along
the bottom edge. A closed pane leaves a printed circle. A raised pane cuts a hole right through to the sky.
On the first pass, the second hole appears exactly when the glass lifts and the A sounds.

Press the stub to pull down the full ticket. Now the four marks are big buttons labelled D, A, E and F,
with keys 1–4 printed underneath. Press one and watch the corresponding pane lift. A little orange dash
passes beneath each mark as the train's front window crosses that pane, even when the sound is off.
Keep the folded stub small and the expanded controls within thumb reach on a phone. Give each button a
name like “Pane 2, A” and expose its raised state with aria-pressed.

The lovely impossible bit is closing a pane and seeing the paper grow back. With reduced motion, swap
the two states instantly. Test the holes against bright sky and dark buildings. A dark inner rim and a
small raised tab should make an open punch readable against either.

### Things to try with the existing controls

| Element | How it looks and feels |
| --- | --- |
| Loading | A thin tram wire stretches above the still image. A tiny pantograph travels along it with actual loading progress. Keep the percentage as a timetable numeral. At 100% the wire disappears into the real overhead wires. |
| Enable sound | An ivory mechanical key on a narrow blue strip at the top right. Press it and it stays a few pixels down. A speaker grille beside it reveals a warm pinlight. Keep the action text “Enable sound”, “Mute” or “Unmute” visible. |
| Volume | A horizontal radio dial with etched ticks. A silver thumb moves a fine hairline across the scale. On mute the hairline stays exactly where you left it. |
| Reset | A separate recessed key marked “Reset” with a tiny return loop like a tram terminus. Leave a thumb's width between it and volume. Keep the one-press return. |
| Walking | When the left thumb lands, a little enamel saucer appears under it. A dark coffee spot slides toward the rim to show direction and speed. Lift your thumb and the saucer vanishes. The first spoon rattle suddenly has somewhere to come from. |
| First hint | A narrow paper slip below the ticket reads “Drag the disc up or down” today, then “Tap the glass before the train arrives” once the panes work. Retire each hint after the action succeeds. Let people reopen it from the ticket. |
| Focus | Borrow the two white corners of a camera viewfinder. Bracket the playable edge on keyboard focus or pointer approach. Keep the automatic first lift so touch players see the invitation too. |

### A souvenir from each place

At the midpoint of the stairway crossfade, overprint **Hakaniemi / Hagnäs** on a fresh stub. Carry the
orange dash straight into the stripe of the market awning. Here the four punch marks become scalloped
cloth tabs showing canopy height. In Pasila, try a strip of eight little office windows. Keep sound,
volume and reset in exactly the same places throughout.

For a later experiment, let someone save a ticket as a tiny postcard of their arrangement. Print the
four-hole pattern, the rail position and the place name on the back. A link could restore those settings
so a friend hears the same next train.

### First pass

Try the radio controls and saucer with the current disc. Mock up the ticket with only the second hole
open before building the pane controls. Check the narrowest phone view with sound off. Can you still see
the M, the train and the lifting edge? Keep touch targets at least 44 CSS pixels across, preserve keyboard
focus and plain text labels, and keep decorative clicks out of the score.

## Reference photos

Looked at for the facades and furniture. None is in the project, and none may be traced or used as a texture without
a row in `CREDITS.md`. All are on Wikimedia Commons.

| Photo | Good for | By, licence |
| --- | --- | --- |
| [Vaasanpuistikko, 2022](https://commons.wikimedia.org/wiki/File:Vaasanpuistikko_(Harju,_Helsinki,_2022).jpg) | The view downhill | Coen, CC BY-SA 4.0 |
| [Vaasanpuistikko, June 2017](https://commons.wikimedia.org/wiki/File:Vaasanpuistikko_square_in_Harju,_Helsinki,_Finland,_2017_June.jpg) | The square before its renovation | Antti T. Nissinen, CC BY 2.0 |
| [Helsinginkatu, May 2025, evening](https://commons.wikimedia.org/wiki/File:Helsinginkatu_near_Vaasanaukio_on_an_evening_in_May_2025.jpg) | Light, facades | JIP, CC BY-SA 4.0 |
| [Station entrance, November 2024](https://commons.wikimedia.org/wiki/File:Entrance_to_S%C3%B6rn%C3%A4inen_metro_station_on_Helsinginkatu_on_an_evening_in_November_2024.jpg) | The entrance and its signs at night | JIP, CC BY-SA 4.0 |
| [Hämeentie on a June night](https://commons.wikimedia.org/wiki/File:H%C3%A4meentie_on_a_June_night.jpg) | The hour | JIP, CC BY-SA 4.0 |
| [The curve from Helsinginkatu, July 2021](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4inen_curve_seen_from_Helsinginkatu_in_Helsinki,_Finland,_2021_July.jpg) | Tower, tram wires | Safa Hovinen, CC BY 2.0 |
| [Vaasanpolku 3 from Vaasankatu](https://commons.wikimedia.org/wiki/File:Vaasanpolku_3_Vaasankadulta.jpg) | North end | Tappinen, CC BY-SA 4.0 |
| [Vaasankatu, February 2024](https://commons.wikimedia.org/wiki/File:Vaasankatu_on_an_afternoon_in_February_2024.jpg) | Two rows of fronts, terraces | JIP, CC BY-SA 4.0 |
| [Vaasankatu, July 2005](https://commons.wikimedia.org/wiki/File:Harju,_Vaasankatu,_July_2005.jpg) | Awnings, the view down it | Hyperboreios, public domain |
| [Platform, August 2024](https://commons.wikimedia.org/wiki/File:Diagonal_view_of_S%C3%B6rn%C3%A4inen_metro_station_empty_of_people_on_an_early_morning_in_August_2024.jpg), [escalators](https://commons.wikimedia.org/wiki/File:Escalators_at_S%C3%B6rn%C3%A4inen_metro_station_on_an_evening_in_December_2026.jpg) | Underground: yellow panels, red band | JIP, CC BY-SA 4.0 |
| Station interior, February 2023: [1](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4isten_metroasema,_Helsinki_(helmikuu_2023)_1.jpg), [2](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4isten_metroasema,_Helsinki_(helmikuu_2023)_2.jpg), [3](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4isten_metroasema,_Helsinki_(helmikuu_2023)_3.jpg) | Underground | Lasse Keskinen, CC BY-SA 4.0 |

**Missing:** Hämeentie 54's balconies straight on, the kiosk close up, and the renovated square from the north. If an
answer depends on one of these, say so.
