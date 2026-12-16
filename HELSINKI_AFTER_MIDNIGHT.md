# Helsinki After Midnight

*An interactive ambient album set in a Helsinki that never existed.*

**Status** — Concept and prototype plan. The title is provisional. **Locations are wide open.** No landmark, starting scene, track count or running order has been chosen. The sketches at the end are there to borrow from, combine or discard.

## What we're making

Open a link and find a still, impossibly precise view of Helsinki. Something familiar gives the place away, perhaps the shape of a station clock or the green of a passing tram. Then the tram rounds a corner and climbs into the sky. You drag it back down. The music slows with it.

Each scene is a playable piece of music. The artist supplies a composition that already works on its own. The visitor changes the performance by moving things in the picture. Someone who never touches a control should still enjoy watching and listening.

The long-term format is a collection of scenes, each with its own sound, visual logic and way of playing. The first release can stand on its own as **one polished scene, playable in a browser**. Aim for a portfolio demo in three to five focused days.

## Creative direction

Imagine an experimental Helsinki tourism CD-ROM made in 1998 by an electronic musician and a 3D artist. Use that fiction to guide the work, down to how a track starts and how the type sits against the sky.

### Build a place from memory

- Start with a detail someone who knows Helsinki could recognise in silhouette. Gather reference photos of the architecture, materials and street furniture.
- Borrow a second detail from somewhere else in the city. Give the two a spatial relationship that couldn't exist. A familiar staircase might continue below the Baltic, with a different station waiting at the bottom.
- Give each view one impossible rule. Let the visitor discover it through movement, reflection or sound.
- Compose through a fixed camera in Blender. Leave room for the eye to rest and enough separation to pick out playable objects on a phone.

### Aim for a Bryce 3D render

Use Blender to recreate the peculiar clarity of early raytraced landscapes. Try a perfectly level horizon, procedural granite, polished chrome, coloured glass, unusually smooth gradients and shadows that stretch much too far. Keep the forms simple enough that a reflection can be the most intricate part of the picture.

For the first lighting test, try peach at the horizon fading into deep blue, with cold silver highlights. Midnight can still be luminous. Keep the streets empty. Let water, light and distant machinery supply the movement. Skip artificial scanlines and VHS damage.

### Write music for the objects

Pick a small family of sounds that belongs to the place. A tram bell could become a pitched instrument, a motor could supply a sustained bass note, and the rhythm of the wheels could organise the piece. Use original music, recordings and synthesis where possible. Track sources and licences for anything brought in.

Start with a short, looping arrangement. Give it a stable pulse or tonal centre and enough variation to reward listening. Decide which notes, ranges and combinations work by ear. Keep a quiet underlying layer playing even when the visitor switches everything else off.

## The first minute

1. **Arrive.** Show the composed frame immediately, with a small title and an invitation to enable sound. Let the picture move gently while audio is off.
2. **Listen.** A tap starts the score from a deliberate opening state. One object moves in time with a sound the visitor can pick out.
3. **Play.** The object responds to a pointer, touch or keyboard focus. Moving it changes something obvious in both the picture and the music. A second object invites a different gesture.
4. **Leave it running.** The arrangement keeps playing in its new state. The visitor can mute it or return to the original composition with one action.

Keep controls at the edges of the frame. The first version needs sound, reset and a short interaction hint. Give playable objects accessible names and keyboard controls. Make the first interaction discoverable without hover.

## A small prototype to test the idea

Before modelling a landmark, try these three behaviours with primitive geometry and a rough sound loop. The objects are placeholders. Keep the behaviours that feel good and adapt them to the chosen setting.

| Gesture | Visible response | Musical response |
| --- | --- | --- |
| Drag a disc up and down | A band of light travels across the scene | A low-pass filter opens on a sustained chord, bringing out the upper harmonics |
| Tap one of three lamps | The lamp glows immediately, then pulses on its beat | A bell pattern joins or leaves on the next beat |
| Turn a ring | A reflection rotates around its rim | The melody moves through a small set of chord voicings |

Build the disc first. If opening the filter feels satisfying with a plain disc and a single chord, the interaction is worth spending art time on. If the connection is hard to hear, simplify the mix before adding more controls.

For continuous gestures, smooth audio changes to prevent clicks. For changes that wait for a beat, acknowledge the input visually right away and show the moment the sound enters. Keep effects and levels within a comfortable range even when every layer plays.

## Choosing the first scene

Spend the first couple of hours making two or three rough Blender compositions. New ideas are welcome. Use the same time limit for each and compare them at thumbnail size, then at phone width.

- Can someone spot a specific piece of Helsinki without reading the title?
- Is the impossible relationship clear in one frame?
- Can you point to two objects and imagine what each sounds like?
- Can those objects move convincingly without rebuilding the entire environment in real time?

Choose the strongest combination of picture and interaction. Save a reference render, a quick sound sketch and a sentence describing the impossible rule. Those three things are the brief for the rest of the build.

## Rendering and engineering plan

**Proposed starting point** — Blender and Cycles for art direction, Three.js and TypeScript for the live scene, and Web Audio for sound. Try a hybrid render first. The amount of geometry that needs to run live is an open technical decision.

### Test the hardest shot early

Render a small sample with one moving reflective object near a surface that should reflect it. Compare the browser result against a full Cycles frame at both ends of the object's motion. Look for a baked shadow that stays behind, a missing reflection or a silhouette that slips when the screen resizes.

If that shot works, proceed with the hybrid approach. If the illusion breaks, move the affected surface into the live scene, constrain the motion or change the composition. If the whole idea depends on moving architecture and changing reflections, test a fully real-time scene before committing to detailed assets.

### Suggested pipeline

1. **Blender** — Build the camera, lighting and geometry in one master scene. Keep static elements and playable objects in separate collections. Give interactive objects stable names and useful pivots.
2. **Cycles** — Render a clean background without the moving objects or their shadows. Keep high-quality source renders offline. Export only the masks, foreground layers and lighting references the browser actually needs.
3. **Three.js** — Export the camera and live geometry as glTF. Match the framing and colour of the reference render. Use the same crop for the plate, live camera and pointer picking. Start with a locked view. Add parallax only if the layers hold up.
4. **Audio** — Start or resume the audio context from the visitor's gesture. Schedule loops and note changes against the audio clock. Let the visuals read the same clock so a dropped frame doesn't move the beat. Consider Tone.js if sequencing becomes substantial.
5. **Interaction** — Keep one set of scene values for both sound and graphics. For example, the disc's height drives both the position of the light and the filter frequency. Store the authored starting values so reset reliably restores the piece.
6. **Delivery** — Ship a standalone static web build. Show a lightweight poster while assets load and retain it if graphics are unavailable. Keep the Blender project, audio masters and export notes separate from the files served to visitors.

## First build schedule

| Day | Work | End-of-day check |
| --- | --- | --- |
| 1 | Compare compositions, sketch the score and test one live object against a rendered plate | A browser gesture changes both the image and the sound |
| 2 | Finish the main forms and lighting, match the browser framing and add a second interaction | The scene is recognisable and playable with a mouse or touch |
| 3 | Finish the short arrangement, tune the mix, add reset and mute, publish a preview build to a test environment when ready | A visitor can discover and play the piece without a walkthrough |
| 4 | Refine reflections, motion, transitions, keyboard access and mobile performance | The illusion holds across the intended screen sizes |
| 5 | Test the deployed build, capture a poster and a short performance, document the process | The project has a playable link and material for a portfolio entry |

If time gets tight, keep the camera fixed, use two interactions and finish one musical passage. Cut the third interaction, extra animation and complex reflections first. Protect the time needed to make the sound and picture respond together.

## Ready to show

- [ ] The opening frame works as a standalone image and reads clearly with the sound off.
- [ ] A first-time visitor can find the first gesture without instructions from the creator.
- [ ] At least two objects produce distinct, audible changes with corresponding visual feedback.
- [ ] The piece can run unattended for two minutes without obvious loop seams, drift or clipping.
- [ ] Mute, reset and returning from a background tab work without doubling the audio.
- [ ] The main interactions work on desktop and a touch device. A keyboard user can reach and operate them.
- [ ] A fresh visit loads a poster promptly and gives a clear way to start audio.
- [ ] A short capture shows the untouched composition, a gesture and the resulting change. Save a clean still and a Blender-to-browser comparison for the project write-up.

## Location sketchbook

**Entirely optional.** These studies explore different ways to make an environment playable. They can share landmarks, swap musical ideas or give way to a completely different set of places.

| Study | Impossible view | Musical idea |
| --- | --- | --- |
| **Senaatintori · The Sea of Steps** | Helsinki Cathedral rises from open water. The steps disappear below the surface between the lantern bearers borrowed from Central Station. | Light each lantern to bring in a choir voice. Touch the water to scatter piano notes across the chord. |
| **Rautatientori · The Last Departure** | The station clock tower stands in a checkerboard desert. Green trams orbit it on rails that curve into the sky. | Move the hands to scrub a phrase. Switch signals to rearrange mechanical percussion. |
| **Temppeliaukio · The Resonator** | The copper church roof hovers above a granite sphere split open to reveal organ pipes descending into blue space. | Lift the roof to lengthen the decay. Strike the suspended pipes and listen to the room change. |
| **Suomenlinna · The Archipelago** | A yellow ferry crosses empty air between floating islands and their inverted doubles. Each island holds a fragment of the city. | Trace a ferry route to set the order in which the islands play their phrases. |
| **Pasila · The Infinite Office** | Concrete towers and pedestrian bridges repeat above a mirror floor. Each facade has a different pattern of lit windows. | Draw across the windows to write a sequence. A travelling light reads it back one column at a time. |

## After the first scene

Watch someone play before choosing what to build next. If they spend time finding a particular arrangement, try a shareable URL that restores it. If they leave it running, explore longer generative performances. If they keep asking what's beyond the frame, build a second location with a different musical rule.

Other possibilities include exporting a postcard, recording a performance and moving continuously between tracks. Wait until a second scene exists before generalising the project into a reusable scene framework.
