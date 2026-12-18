# Unikaupunki

*An interactive ambient album set in a Helsinki that never existed.*

**Status** — A first **Sörnäinen** can be walked: the square, emptied of its city and afloat on an endless sea, with a house that comes apart as you play, a metro that flies and rings the glass you leave open, a sleeping supermarket and a street that sways. Its stairs come out at **Hakaniemi**, where the market opens as you play: an awning fans out and dries the cobbles under it, the Circle House pulls itself up out of the water like a paper lantern, the market hall steps its trays out like a tackle box, a street corner opens like a book and a carpenter's rule unfolds to the horizon. There the space itself goes wrong: the hall's bottom drawer opens on its roof, the Long Bridge brings you round to the same stretch again, and the street printed in the book leads out of a market stall. The yellow house's passage comes out of a gatehouse at the square's own north end, past a table with a toy of the square on it. A tram shelter at Hakaniemi leads to **Senaatintori**, where the cathedral stands over a flooded square and its steps go down through the sea to a door that opens out of the cathedral at the top, so they never stop going down; the disc makes the sea stand up either side of them, lifts the domes off and turns the emperor round to watch. A jetty leads down to **Kauppatori**, the market square, whose stalls are moored on rafts and drift out to sea as you play; Havis Amanda has left her fountain to swim round the harbour, and the Old Market Hall is five times longer inside than out. The rules for making a place strange, and the open questions, are in [docs/dream-brief.md](docs/dream-brief.md). Codex's studies are in [docs/scene-studies.md](docs/scene-studies.md), and its answers to an earlier, more realistic round in [docs/codex-brief.md](docs/codex-brief.md).

*Changed on 16 December 2026: this was a set of still frames seen through a fixed camera. It's now one place you walk through, held together by impossible connections. The working title *Helsinki After Midnight* is gone; the project is called Unikaupunki. The first Sörnäinen, built true to the city's survey, was too true to life, and places are now surreal versions of themselves.*

## What we're making

Open a link and find yourself standing in a Helsinki someone dreamed. Something familiar gives the place away, perhaps the shape of a station clock or the orange of a metro sign. You go down the stairs to the platform and come out on a rooftop. The music has changed, but the beat hasn't.

Each place is a playable piece of music. The artist supplies a composition that already works on its own. The visitor changes the performance by moving things, and moves between pieces by walking. Someone who only stands and looks should still enjoy watching and listening.

The long-term format is a small city of places, each with its own sound, visual logic and way of playing, joined in ways a map couldn't show. The first release can stand on its own as **one polished place that leads somewhere wrong, playable in a browser**.

## Creative direction

Imagine an experimental Helsinki tourism CD-ROM made in 1998 by an electronic musician and a 3D artist. Use that fiction to guide the work, down to how a track starts and how the type sits against the sky.

### Build a place from memory

- **Not true to life.** Take the city away and keep the five to ten things someone would remember. Put them in an empty, endless place, and let each do one impossible thing that fits in a sentence.
- Start with a detail someone who knows Helsinki could recognise in silhouette. Gather reference photos of the architecture, materials and street furniture.
- Borrow a second detail from somewhere else in the city. Give the two a spatial relationship that couldn't exist. A familiar staircase might continue below the Baltic, with a different station waiting at the bottom.
- Give each place one impossible rule. Let the visitor discover it by walking, or through reflection or sound.
- Keep places small: a square, a bridge, a platform. Let the connections make the city feel big.
- Compose the view people arrive to, and the view through each doorway. Those are the frames you can count on. Leave room for the eye to rest and enough separation to pick out playable objects on a phone.

### Join places that can't be joined

- A doorway shows the other place live, and walking through it has no cut. Hide nothing: it's stranger when you can see it.
- Let geography argue with itself. Stairs down can come out at the top of something. A lap of a kiosk can end in another square. A level walk can undo a descent.
- Make the visitor able to check. The trick lands when they turn round, go back and find it's still true.
- Give every connection a reason that belongs to the city: a metro stair, an underpass, a courtyard gate, a tram shelter.
- Never strand anyone. Every place has a way on, and Reset always goes back to the start.

### Aim for a Bryce 3D render

The wider family is *Silicon Dreams*, [the surrealism of early 3D animation](https://cari.institute/aesthetics/silicon-dreams): sparse, floating, polished, and a little uncanny.

Use Blender to recreate the peculiar clarity of early raytraced landscapes. Try a perfectly level horizon, procedural granite, polished chrome, coloured glass, unusually smooth gradients and shadows that stretch much too far. Keep the forms simple enough that a reflection can be the most intricate part of the picture.

For the first lighting test, try peach at the horizon fading into deep blue, with cold silver highlights. Midnight can still be luminous. Keep the streets empty. Let water, light and distant machinery supply the movement. Skip artificial scanlines and VHS damage.

### Write music for the objects

Pick a small family of sounds that belongs to the place. A tram bell could become a pitched instrument, a motor could supply a sustained bass note, and the rhythm of the wheels could organise the piece. Use original music, recordings and synthesis where possible. Track sources and licences for anything brought in.

Start with a short, looping arrangement. Give it a stable pulse or tonal centre and enough variation to reward listening. Decide which notes, ranges and combinations work by ear. Keep a quiet underlying layer playing even when the visitor switches everything else off.

## The first minute

1. **Arrive.** Show the composed view immediately, with a small title and an invitation to enable sound. Let the picture move gently while audio is off.
2. **Walk.** A few steps are enough to learn the controls. Something in view is plainly somewhere else.
3. **Listen.** A tap starts the score. One object moves in time with a sound the visitor can pick out.
4. **Play.** The object responds to a pointer, touch or keyboard focus. Moving it changes something obvious in both the picture and the music.
5. **Cross.** The other place is heard before it's reached. At the threshold both are equally loud, and the beat carries through.
6. **Leave it running.** The arrangement keeps playing in its new state. The visitor can mute it or return to the start with one action.

Keep controls in the top corners: a paper ticket with the place's name, what you've opened and a short hint, and a pocket radio with sound, volume and reset. On a PC it's an ordinary first-person game: the mouse looks, W A S D walks, and a prompt up close says what E will do. On a phone the left thumb walks and the right one looks. Give playable objects accessible names and keyboard controls. Make the first interaction discoverable without hover.

## A small prototype to test the idea

Before modelling a landmark, try these three behaviours with primitive geometry and a rough sound loop. The objects are placeholders. Keep the behaviours that feel good and adapt them to the chosen setting.

| Gesture | Visible response | Musical response |
| --- | --- | --- |
| Grab a disc, and look up or down | A band of light travels across the scene | A low-pass filter opens on a sustained chord, bringing out the upper harmonics |
| Tap one of three lamps | The lamp glows immediately, then pulses on its beat | A bell pattern joins or leaves on the next beat |
| Turn a ring | A reflection rotates around its rim | The melody moves through a small set of chord voicings |

The disc is built, in every place. The lamps became the square's four glass panes. Judge it by ear: if opening the filter feels satisfying with a plain disc and a single chord, the interaction is worth spending art time on. If the connection is hard to hear, simplify the mix before adding more controls.

For continuous gestures, smooth audio changes to prevent clicks. For changes that wait for a beat, acknowledge the input visually right away and show the moment the sound enters. Keep effects and levels within a comfortable range even when every layer plays.

## Choosing what to build next

For each new place, spend an hour on a rough version you can walk around, before any detail.

- Can someone spot a specific piece of Helsinki without reading the title?
- Is there a reason to walk, and something to see from where you end up?
- Is the impossible connection clear to someone who turns round and checks it?
- Can you point to two objects and imagine what each sounds like?
- Can its part play over the neighbouring place's without a clash?

## Rendering and engineering plan

**Everything is drawn live** in Three.js and TypeScript, with Web Audio for sound. Blender builds the geometry, and Cycles renders the reference the browser is measured against. The look, the method and the numbers are in [docs/bryce-look.md](docs/bryce-look.md). A pre-rendered background was tested and dropped, because you can't walk around one.

### Start from the real city

Helsinki publishes its [3D city model](https://hri.fi/data/en/dataset/helsingin-3d-kaupunkimalli) and detailed street data under CC BY 4.0. Take from them only what makes the remembered things recognisable: an outline, a proportion, the line of a track. Then leave the rest behind. The photographed 3D mesh is good from the air and melts at eye level, so it guides the modelling and never ships. It dates from 2017; check it against current photos.

### Pipeline

1. **Fetch** — A script downloads the area's map data and mesh into a local folder that stays out of git.
2. **Blender** — A script turns outlines and heights into clean, simple geometry. Model the recognisable parts by hand or find them under a free licence. Give walkable surfaces, the disc and the doorways the roles the browser reads.
3. **Cycles** — Render the arrival view of each place for comparison.
4. **Three.js** — Load the places, join them at their doorways, and check the crossing from both sides.
5. **Audio** — Start or resume the audio context from the visitor's gesture. Every place's part shares one clock and key. Let the visuals read the same clock so a dropped frame doesn't move the beat.
6. **Interaction** — Keep one set of scene values for both sound and graphics. Store the authored starting values so reset reliably restores the piece.
7. **Delivery** — Ship a standalone static web build. Show a lightweight poster while assets load and retain it if graphics are unavailable.

## Build order

| Step | Work | Done when |
| --- | --- | --- |
| 1 | Two plain rooms, an impossible staircase, walking, music that follows you | Built. It still has to feel good to someone who hasn't seen it |
| 2 | Glass and image textures, checked against Cycles | Glass is built, without refraction. Image textures wait for the first asset that needs one |
| 3 | Sörnäinen, dreamed: a few real things, set loose, walkable | Built. Someone who knows the square still has to recognise it, and be surprised |
| 4 | Its music and its playable glass panes, then its landmarks | A visitor can discover and play it without a walkthrough |
| 5 | The stairs lead somewhere wrong: a first version of the next place | Built: Hakaniemi, with two of its five folds. The connection still has to surprise someone who hasn't seen it |
| 6 | Real phones, keyboard access, the mix, a poster and a short capture | The list below is ticked |

If time gets tight, finish one place and one connection. Cut extra places, extra objects and complex reflections first. Protect the time needed to make walking, sound and picture respond together.

## Ready to show

- [ ] The arrival view works as a standalone image and reads clearly with the sound off.
- [ ] A first-time visitor walks through a doorway within a minute, and some turn round to check.
- [ ] Every connection holds from both sides, with no cut, and nobody can fall or get stuck.
- [ ] A first-time visitor can find the first gesture without instructions from the creator.
- [ ] At least two objects produce distinct, audible changes with corresponding visual feedback.
- [ ] The piece can run unattended for two minutes without obvious loop seams, drift or clipping.
- [ ] Mute, reset and returning from a background tab work without doubling the audio.
- [ ] The main interactions work on desktop and a touch device. A keyboard user can reach and operate them.
- [ ] A fresh visit loads a poster promptly and gives a clear way to start audio.
- [ ] A short capture shows the untouched composition, a gesture and the resulting change. Save a clean still and a Blender-to-browser comparison for the project write-up.

## Location sketchbook

**Entirely optional.** These studies explore different ways to make an environment playable. They were written as single frames; read each one as the view a visitor arrives to. They can share landmarks, swap musical ideas or give way to a completely different set of places.

| Study | Impossible view | Musical idea |
| --- | --- | --- |
| **Senaatintori · The Sea of Steps** | Helsinki Cathedral rises from open water. The steps disappear below the surface between the lantern bearers borrowed from Central Station. | Light each lantern to bring in a choir voice. Touch the water to scatter piano notes across the chord. |
| **Rautatientori · The Last Departure** | The station clock tower stands in a checkerboard desert. Green trams orbit it on rails that curve into the sky. | Move the hands to scrub a phrase. Switch signals to rearrange mechanical percussion. |
| **Temppeliaukio · The Resonator** | The copper church roof hovers above a granite sphere split open to reveal organ pipes descending into blue space. | Lift the roof to lengthen the decay. Strike the suspended pipes and listen to the room change. |
| **Suomenlinna · The Archipelago** | A yellow ferry crosses empty air between floating islands and their inverted doubles. Each island holds a fragment of the city. | Trace a ferry route to set the order in which the islands play their phrases. |
| **Pasila · The Infinite Office** | Concrete towers and pedestrian bridges repeat above a mirror floor. Each facade has a different pattern of lit windows. | Draw across the windows to write a sequence. A travelling light reads it back one column at a time. |

## After the first scene

Watch someone play before choosing what to build next. If they spend time finding a particular arrangement, try a shareable URL that restores it. If they leave it running, explore longer generative performances. If they keep looking for another way out, add a connection before adding a place.

Other possibilities include exporting a postcard, and recording a performance. Wait until a second real place exists before generalising the project into a reusable framework.
