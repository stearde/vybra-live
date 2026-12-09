# Vybra Stage

Vybra on an LED wall, driven by the DJ. A Mac app that runs Vybra's own engine and adds what a set needs: the mixer as input, a full-screen wall output, Syphon, Ableton Link, MIDI learn and a blackout.

## Download

**[Download page](https://stearde.github.io/vybra/stage/)**. Vybra Stage runs on Macs with Apple silicon (M1 or later). Pick one of the two routes.

**Quickest: one line in Terminal.** Open Terminal (Applications › Utilities), paste this and press Return:

```sh
curl -fsSL https://raw.githubusercontent.com/stearde/vybra-stage/main/scripts/install.sh | bash
```

It downloads the latest version, puts it in Applications (replacing an older copy) and opens it. macOS asks no security questions, because the file never passed through a browser. Run the same line again to update.

**Or the classic way: [download the DMG](https://github.com/stearde/vybra-stage/releases/latest/download/Vybra-Stage-mac-arm64.dmg)**, open it and drag Vybra Stage onto Applications. The app is not notarized by Apple, so the first time macOS refuses to open it: right-click it › **Open** › **Open**. On recent macOS versions, open it once, then go to System Settings › Privacy & Security and press **Open Anyway**. After that it opens normally. (There is also a [zip](https://github.com/stearde/vybra-stage/releases/latest/download/Vybra-Stage-mac-arm64.zip), same app.)

The first launch asks for the language (English or Italian), then shows a short animated tour of the controls. Both are in **Settings** (⌘, or the button at the bottom left) any time; the tour also in Help › Vybra Stage tour.

## A night with it

1. **Open Vybra Stage** (in Applications). The first time, allow the microphone: that is how it hears the mixer. Allow the local network too: that is how it finds Link.
2. **AUDIO IN** (top of the left bar, or the Audio input menu): pick the interface that carries the mixer's booth/rec out. It starts listening at once.
3. **Wall** (⌘E): a full-screen output on the LED processor's display (the first external one, or the one picked in Live › Wall display). With no external display it opens a preview window. Plug the processor in mid-set and the wall moves there.
4. **Syphon**: a server called "Vybra Stage" for Resolume, MadMapper or VDMX.
5. Play. The picture follows the notes and the kick; with Link on, changes land on the DJ software's beats.
6. Pick a **visual** (⌘1–6) and one of its **presets** (keys 1–8, a key of the preset's own, or a pad mapped with MIDI learn). With a beat (Link's, or the tempo heard in the music) a preset lands on the next one.
7. Or press **Auto**: the visual's next preset comes every 16 bars, on the downbeat, and right on a drop (the kick back after a break of four bars or more); the button counts the bars left. With no beat it changes every 30 seconds. Picking a preset by hand restarts the count.

The **Live** card on the right is all a set needs: the visual, its presets, its few controls (the rest under **More settings**) and the input's Sensitivity. Every change morphs into place, over one bar when there is a beat: faders glide, palettes glide colour by colour, a shape flows into the next (the particles fly to their new places; the 3D shapes bend vertex by vertex), another visual comes in through the one that is still playing, and what can't flow leaves through a soft front over the new picture.

**Presets**: each visual has its own, eight to start with and up to 32. **+** keeps the look on screen as a new one; **Save** and then a preset (or Shift-click it) saves over it. Right-click a preset to rename it, give it a key of its own (it brings the preset back from any visual), save the look here, duplicate, move or delete it.

**BEAT** in the left bar: the tempo (Link's, else heard in the music), what plays (kick, snare, hats, bass, the note; voice, synth, keys, guitar, strings, brass, recognised by YAMNet once a second), and the tempo by hand: **TAP**, **÷2**, **×2**, and **1** on the bar's first beat (without it, the bass line sets where the bar starts).

The **left bar** always says what is on air, and warns in colour when something needs you: no input chosen, the interface unplugged (it reconnects when it is back), no signal, no Link peers, blackout on. A red **LIVE** tally shows over the picture only while the wall or a Syphon client is really on air. The preview takes the output's proportions.

### Visuals and effects

- **Chladni** (⌘1): the sand plate.
- **Particles** (⌘2): a cloud in a shape (sphere, torus, cube, rings, galaxy) that the bass bends; every kick sends a shock wave through it.
- **Nebula** (⌘3): streaks bursting from a core on the kick.
- **3D** (⌘4): a shape (sphere, knot, torus, cube, crystal, flower, star, shell, spring, Möbius) or your own model (**GLB, glTF, OBJ, FBX**, animations included: pick one, they crossfade, and they loop on the beat, the bar or freely), as wireframe, points, solid, facets or its own materials; the bass bends it, the kick ripples it. Position, size, tilt and roll, and up to 25 copies in a line, grid, circle or spiral, the kick travelling through them as a wave. The built-in shapes come in four levels of detail (up to Ultra), coloured flat, by height, depth or light, or in bands that move with the beat; as points, their size and scatter are yours.
- **Mosaic** (⌘5): a glitch collage of blocks over a clip, an image or the plate, reshuffled on the beat, bar or phrase.
- **Video** (⌘6): your clips, played by the music: louder runs faster, the kick punches in, it jumps on the beat, bar or phrase, sometimes plays backwards, stutters on the snare, and moves to the next clip, in turn or at random, with a cut or a fade. It can jump to the start or anywhere, and its speed can follow the tempo. The next clip loads ahead, so a change never shows black.

Each visual has a **Glow** that swells with the bass and flashes on the kick, and listens to the instruments the app hears (YAMNet, see Credits): the voice brings up the glow, a synth turns the colours, strings and brass swell the picture, each with its own amount under More settings. **Add…** next to a media menu copies a file into the app's library (videos: mp4, mov, m4v, webm; images: jpg, png, webp, gif; 3D: glb, gltf, obj, fbx; a .gltf's .bin and textures and an .obj's .mtl and textures come along). A preset remembers which one it shows.

The **FX** card works over any visual, and every FX moves with the music: **Mirror** (the axis sways, the kick punches in), **Radial mirror** (turns faster and twists on the kick), **ASCII** (denser and brighter on the kick; classic, block, dot or binary characters, and a character only changes when its brightness really does) and **Blob tracking** (boxes on the bright shapes, labelled, joined by lines; each box is followed from frame to frame, eased, kept a moment when it flickers away, and shown only once it has been seen a few times).

| Key | Does |
|---|---|
| ⌘E | Wall on/off |
| ⌘1–6 | Visual: Chladni, Particles, Nebula, 3D, Mosaic, Video |
| 1–8 | The visual's first eight presets (Shift: save the look on screen into that preset) |
| a preset's own key | that preset, from any visual (right-click a preset › Shortcut…) |
| ⌘, | Settings: language, tour |
| ? | Every shortcut. Click one of the keys below to change it |
| ← → | Previous / next preset |
| 0 · S · T · D | Auto on/off · Save · Tap the tempo · The bar starts here |
| M · K · A · B | Mirror · Radial · ASCII · Blob tracking |
| X | Blackout |
| Auto | the next preset every 16 bars, on the downbeat, and on a drop (MIDI-learnable) |
| ⌘B | Blackout (also the big button bottom right): fades every output to black and back |
| ⌘L | MIDI learn: click a slider, button or switch (the LIVE panel's buttons too), then move a knob, fader or pad |

- Only what a set needs is on screen: Vybra's other sources, poster maker, recording and note readings are left out, and a file dropped on the plate is ignored (it would switch the source away from the mixer).
- The Mac does not sleep while on air, and quitting asks first.
- After a restart, a crash or ⌘R the wall, Syphon, the presets and the listening input come back by themselves.

## Notes

- Syphon is a pixel copy, capped at about 1080p's pixel count (3840×1080 goes out as 2693×769; the VJ software scales it back) and at 60 fps, and it only copies while a client is connected. The copy is made by two background workers, never by the thread that draws, so it costs the wall no frames. The HDMI wall is always full resolution.
- A rectangular plate fills the wall edge to edge; on a very wide wall raise Grain count if the lines look thin.

## Develop

```
npm install          # npm 11 asks to approve the install scripts of electron, abletonlink and node-syphon (it downloads Syphon.framework)
npm run rebuild      # builds Ableton Link for Electron
npm start            # runs from source, with ../Vybra as the engine
npm test             # a whole night end to end: input, wall, wide plate, Link peer, Syphon client, presets, visuals (⌘1–6), Auto, blackout, MIDI learn, display hotplug, restart
npm run test:mixer   # a virtual two-deck mix (128 BPM, crossfade) played into the input, with a Link peer and a Syphon client: notes, figures, beats, Auto, frame times
npm run dist         # builds dist/…/Vybra Stage.app with its own copy of Vybra; VYBRA_APP=<its binary> npm test tests it
```

## Credits

Instrument recognition: YAMNet (Google) and TensorFlow.js, both under the Apache License 2.0 (see `ears/README.md`).

## Not yet

NDI, zero-copy Syphon (needs an offscreen window Electron can't give a WebGL page yet), one plate per deck, a Developer ID signature (the app is signed ad hoc: it runs on this Mac; on another Mac, right-click › Open the first time).
