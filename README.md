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
6. Pick a **visual** (⌘1–6) and one of its eight **presets** (keys 1–8, or a pad mapped with MIDI learn). With Link on, a preset lands on the next beat.
7. Or press **Auto**: the visual's next preset comes every 16 bars, on the downbeat, and the button counts the bars left. Without Link it changes every 30 seconds. Picking a preset by hand restarts the count.

The **Live** card on the right is all a set needs: the visual, its presets, its few controls (the rest under **More settings**) and the input's Sensitivity. Every change morphs into place: faders glide (one bar with Link), and the old picture leaves in patches while the new one is already there. To keep a look you made, press **Save** and then a preset (or Shift-click it): each visual keeps its own eight.

The **left bar** always says what is on air, and warns in colour when something needs you: no input chosen, the interface unplugged (it reconnects when it is back), no signal, no Link peers, blackout on. A red **LIVE** tally shows over the picture only while the wall or a Syphon client is really on air. The preview takes the output's proportions.

### Visuals and effects

- **Chladni** (⌘1): the sand plate.
- **Particles** (⌘2): a cloud in a shape (sphere, torus, cube, rings, galaxy) that the bass bends; every kick sends a shock wave through it.
- **Nebula** (⌘3): streaks bursting from a core on the kick.
- **3D** (⌘4): a shape (sphere, knot, torus, cube, crystal) or your own model (**GLB, glTF, OBJ, FBX**, animations included), as wireframe, points, solid, facets or its own materials; the bass bends it, the kick ripples it.
- **Mosaic** (⌘5): a glitch collage of blocks over a clip, an image or the plate, reshuffled on the beat, bar or phrase.
- **Video** (⌘6): your clips, played by the music: louder runs faster, the kick punches in, it jumps on the beat, bar or phrase, sometimes plays backwards, and moves to the next clip.

Each visual has a **Glow** that swells with the bass and flashes on the kick. **Add…** next to a media menu copies a file into the app's library (videos: mp4, mov, m4v, webm; images: jpg, png, webp, gif; 3D: glb, gltf, obj, fbx; a .gltf's .bin and textures and an .obj's .mtl and textures come along). A preset remembers which one it shows.

The **FX** card works over any visual, and every FX moves with the music: **Mirror** (the axis sways, the kick punches in), **Radial mirror** (turns faster and twists on the kick), **ASCII** (denser and brighter on the kick) and **Blob tracking** (boxes on the bright shapes, labelled with their place, joined by lines).

| Key | Does |
|---|---|
| ⌘E | Wall on/off |
| ⌘1–6 | Visual: Chladni, Particles, Nebula, 3D, Mosaic, Video |
| 1–8 | The visual's presets (Shift: save the look on screen into that preset) |
| ⌘, | Settings: language, tour |
| Auto | the next preset every 16 bars, on the downbeat (MIDI-learnable) |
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
npm start            # runs from source, with ../Vybra as the engine (or double-click "Avvia Vybra Stage.command")
npm test             # a whole night end to end: input, wall, wide plate, Link peer, Syphon client, presets, visuals (⌘1–6), Auto, blackout, MIDI learn, display hotplug, restart
npm run test:mixer   # a virtual two-deck mix (128 BPM, crossfade) played into the input, with a Link peer and a Syphon client: notes, figures, beats, Auto, frame times
npm run dist         # builds dist/…/Vybra Stage.app with its own copy of Vybra; VYBRA_APP=<its binary> npm test tests it
```

## Not yet

NDI, zero-copy Syphon (needs an offscreen window Electron can't give a WebGL page yet), one plate per deck, a Developer ID signature (the app is signed ad hoc: it runs on this Mac; on another Mac, right-click › Open the first time).
