# Vybra Live

Vybra on an LED wall, driven by the DJ. A Mac app that runs Vybra's own engine and adds what a set needs: the mixer as input, a full-screen wall output, Syphon, Ableton Link, MIDI learn and a blackout.

## A night with it

1. **Open Vybra Live** (in Applications). The first time, allow the microphone: that is how it hears the mixer. Allow the local network too: that is how it finds Link.
2. **Audio input** menu (top bar): pick the interface that carries the mixer's booth/rec out. It starts listening at once.
3. **Wall** (⌘E): a full-screen output on the LED processor's display (the first external one, or the one picked in Live › Wall display). With no external display it opens a preview window. Plug the processor in mid-set and the wall moves there.
4. **Syphon**: a server called "Vybra Live" for Resolume, MadMapper or VDMX.
5. Play. The plate takes the output's proportions, follows the notes, and with Link on the DJ software's beats make the sand jump (the downbeat harder).

The **LIVE panel** on the left always says what is on air, and warns in colour when something needs you: no input chosen, the interface unplugged (it reconnects when it is back), no signal, no Link peers, blackout on.

| Key | Does |
|---|---|
| ⌘E | Wall on/off |
| ⌘B | Blackout: fades every output to black and back |
| ⌘L | MIDI learn: click a slider, button or switch (the LIVE panel's buttons too), then move a knob, fader or pad |
| Plate / Poster (top right) | while on air, picks the outputs' look; the Style sliders tune the poster look |
| Record | while on air, films the outputs (up to 5 min) |

- Videos and posters save straight to **Movies › Vybra Live** and **Pictures › Vybra Live**: no dialog in the middle of a set.
- The Mac does not sleep while on air, and quitting asks first.
- After a restart (or a crash) the wall, Syphon, the look and the listening input come back by themselves.

## Notes

- Syphon is a pixel copy, capped at about 1080p's pixel count (3840×1080 goes out as 2693×769; the VJ software scales it back) and at 60 fps, and it only copies while a client is connected. Copying pixels out of WebGL costs about 4 ms per 8 MB, so a full-size copy would cost frames. The HDMI wall is always full resolution.
- A rectangular plate fills the wall edge to edge; on a very wide wall raise Grain count if the lines look thin.

## Develop

```
npm install          # npm 11 asks to approve the install scripts of electron, abletonlink and node-syphon (it downloads Syphon.framework)
npm run rebuild      # builds Ableton Link for Electron
npm start            # runs from source, with ../Vybra as the engine (or double-click "Avvia Vybra Live.command")
npm test             # a whole night end to end: input, wall, wide plate, Link peer, Syphon client, blackout, look, recording, MIDI learn, display hotplug, restart
npm run dist         # builds dist/…/Vybra Live.app with its own copy of Vybra; VYBRA_APP=<its binary> npm test tests it
```

## Not yet

NDI, zero-copy Syphon (needs an offscreen window Electron can't give a WebGL page yet), one plate per deck, a Developer ID signature (the app is signed ad hoc: it runs on this Mac; on another Mac, right-click › Open the first time).
