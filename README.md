# Vybra Stage

Vybra on an LED wall, driven by the DJ. A Mac app that runs Vybra's own engine and adds what a set needs: the mixer as input, a full-screen wall output, Syphon, Ableton Link, MIDI learn and a blackout.

## Download

**[Vybra Stage for Mac (Apple silicon)](https://github.com/stearde/vybra-stage/releases/latest/download/Vybra-Stage-mac-arm64.zip)**: unzip it and drag Vybra Stage into Applications.

The app is not notarized by Apple, so the first time macOS refuses to open it: right-click it › **Open** › **Open**. On recent macOS versions, open it once, then go to System Settings › Privacy & Security and press **Open Anyway**. After that it opens normally.

The first launch shows a short animated tour of the controls; it is in Help › Vybra Stage tour any time.

## A night with it

1. **Open Vybra Stage** (in Applications). The first time, allow the microphone: that is how it hears the mixer. Allow the local network too: that is how it finds Link.
2. **Audio input** menu (top bar): pick the interface that carries the mixer's booth/rec out. It starts listening at once.
3. **Wall** (⌘E): a full-screen output on the LED processor's display (the first external one, or the one picked in Live › Wall display). With no external display it opens a preview window. Plug the processor in mid-set and the wall moves there.
4. **Syphon**: a server called "Vybra Stage" for Resolume, MadMapper or VDMX.
5. Play. The plate takes the output's proportions, follows the notes, and with Link on the DJ software's beats make the sand jump (the downbeat harder).
6. Change the look with the **scenes** (keys 1–8, or a pad mapped with MIDI learn). With Link on, a scene lands on the next beat.
7. Or press **Auto**: the next scene comes every 16 bars, on the downbeat, and the button counts the bars left. Without Link it changes every 30 seconds. Picking a scene by hand restarts the count.

The **Live** card on the right is all a set needs: eight scenes, the colour, Sensitivity, Complexity, Glow, Flow, Zoom and Freeze. Each scene sets colour, style, plate shape and complexity; to keep a look you made, press **Save** and then a scene (or Shift-click it). The other cards below it hold the rest of Vybra's controls, folded.

The **LIVE panel** on the left always says what is on air, and warns in colour when something needs you: no input chosen, the interface unplugged (it reconnects when it is back), no signal, no Link peers, blackout on.

| Key | Does |
|---|---|
| ⌘E | Wall on/off |
| 1–8 | Scenes (Shift: save the look on screen into that scene) |
| Auto | the next scene every 16 bars, on the downbeat (MIDI-learnable) |
| ⌘B | Blackout (also the big button bottom right): fades every output to black and back |
| ⌘L | MIDI learn: click a slider, button or switch (the LIVE panel's buttons too), then move a knob, fader or pad |

- Only what a set needs is on screen: Vybra's other sources, poster maker, recording and note readings are left out, and a file dropped on the plate is ignored (it would switch the source away from the mixer).
- The Mac does not sleep while on air, and quitting asks first.
- After a restart (or a crash) the wall, Syphon, the scenes and the listening input come back by themselves.

## Notes

- Syphon is a pixel copy, capped at about 1080p's pixel count (3840×1080 goes out as 2693×769; the VJ software scales it back) and at 60 fps, and it only copies while a client is connected. The copy is made by two background workers, never by the thread that draws, so it costs the wall no frames. The HDMI wall is always full resolution.
- A rectangular plate fills the wall edge to edge; on a very wide wall raise Grain count if the lines look thin.

## Develop

```
npm install          # npm 11 asks to approve the install scripts of electron, abletonlink and node-syphon (it downloads Syphon.framework)
npm run rebuild      # builds Ableton Link for Electron
npm start            # runs from source, with ../Vybra as the engine (or double-click "Avvia Vybra Stage.command")
npm test             # a whole night end to end: input, wall, wide plate, Link peer, Syphon client, scenes, Auto, blackout, MIDI learn, display hotplug, restart
npm run test:mixer   # a virtual two-deck mix (128 BPM, crossfade) played into the input, with a Link peer and a Syphon client: notes, figures, beats, Auto, frame times
npm run dist         # builds dist/…/Vybra Stage.app with its own copy of Vybra; VYBRA_APP=<its binary> npm test tests it
```

## Not yet

NDI, zero-copy Syphon (needs an offscreen window Electron can't give a WebGL page yet), one plate per deck, a Developer ID signature (the app is signed ad hoc: it runs on this Mac; on another Mac, right-click › Open the first time).
