// Injected first: the app's words in English (as written in the code) or Italian. main.js sets window.__lang before this runs.
// t('English text', { n: 3 }) gives the chosen language, with {n} filled in; t.dom(el) translates Vybra's own labels inside el.
(() => {
  if (window.__t) return;
  const lang = window.__lang === 'it' ? 'it' : 'en';
  const IT = {
    // the left bar
    'AUDIO IN': 'INGRESSO AUDIO', 'BEAT': 'BEAT', 'OUTPUT': 'USCITA',
    'The audio interface that carries the mixer’s booth or rec out': 'La scheda audio che riceve il booth o il rec out del mixer',
    'Audio input': 'Ingresso audio', 'Input': 'Ingresso', 'Chosen input (unplugged)': 'Ingresso scelto (scollegato)',
    'Choose the mixer…': 'Scegli il mixer…', 'No inputs: allow the microphone': 'Nessun ingresso: consenti il microfono',
    'Wall output (⌘E)': 'Uscita Wall (⌘E)', 'Syphon output for Resolume, MadMapper…': 'Uscita Syphon per Resolume, MadMapper…',
    'Click a control, then move a knob (⌘L)': 'Clicca un controllo, poi muovi una manopola (⌘L)',
    'Settings': 'Impostazioni', 'Language and tour (⌘,)': 'Lingua e tour (⌘,)', 'Language': 'Lingua',
    'Fade the outputs to black and back (⌘B)': 'Sfuma le uscite al nero e ritorno (⌘B)',
    'listening': 'in ascolto', 'lost: plug it back in': 'perso: ricollegalo', 'not found: listening to {name}': 'non trovato: ascolto {name}',
    'no signal: check the booth/rec out': 'nessun segnale: controlla il booth/rec out', 'not listening: choose it again': 'non in ascolto: sceglilo di nuovo',
    'Choose the mixer above (or in the Audio input menu)': 'Scegli il mixer qui sopra (o nel menu Ingresso audio)', '{src}: not the mixer': '{src}: non è il mixer',
    'Track': 'Brano', 'Test tone': 'Tono di prova',
    'Link unavailable': 'Link non disponibile', 'Link off': 'Link spento', 'peer': 'peer', 'peers': 'peer',
    'no Link peers: turn on Link in the DJ software': 'nessun peer Link: attiva Link nel software DJ',
    'off: press Wall or Syphon': 'spenta: premi Wall o Syphon', 'off': 'spento', 'preview window': 'finestra di anteprima',
    'preview window (no external display)': 'finestra di anteprima (nessun display esterno)', 'sending': 'in invio', 'no client yet': 'nessun client', 'waiting for a client': 'in attesa di un client',
    'no controller': 'nessun controller', '{n} mapped': '{n} mappati', 'MIDI mappings forgotten': 'Mappature MIDI dimenticate',
    'Now move a knob, fader or pad for {name}': 'Ora muovi una manopola, un fader o un pad per {name}',
    'Click a control, then move a knob, fader or pad': 'Clicca un controllo, poi muovi una manopola, un fader o un pad',
    '{what} {n} (ch {ch}) → {name}. Click the next control, or ⌘L to finish': '{what} {n} (canale {ch}) → {name}. Clicca il prossimo controllo, o ⌘L per finire',
    'Choose the mixer under AUDIO IN': 'Scegli il mixer in INGRESSO AUDIO',
    // presets
    'Presets · keys 1–8': 'Preset · tasti 1–8', 'Preset': 'Preset', 'Save': 'Salva',
    'Next preset every 16 bars, on the downbeat (Link’s, or the tempo heard in the music; with neither, every 30 seconds), and right on a drop, when the kick comes back after a break. Picking a preset restarts the count': 'Il preset successivo ogni 16 battute, sul primo tempo (di Link, o del tempo sentito nella musica; senza nessuno dei due, ogni 30 secondi), e subito sul drop, quando la cassa torna dopo un break. Scegliere un preset fa ripartire il conto',
    'Save the look on screen into a preset: press Save, then the preset (or Shift-click it)': 'Salva il look sullo schermo in un preset: premi Salva, poi il preset (o Maiusc-clic sul preset)',
    '{name}: key {n}. Shift-click saves the look on screen here': '{name}: tasto {n}. Maiusc-clic salva qui il look sullo schermo',
    '{name}: key {n}. Right-click to rename, set a shortcut, move or delete. Shift-click saves the look on screen here': '{name}: tasto {n}. Clic destro per rinominare, dare una scorciatoia, spostare o eliminare. Maiusc-clic salva qui il look sullo schermo',
    'New preset: the look on screen': 'Nuovo preset: il look sullo schermo', 'New preset': 'Nuovo preset', 'New preset {n}: the look on screen.': 'Nuovo preset {n}: il look sullo schermo.',
    'Rename…': 'Rinomina…', 'Shortcut…': 'Scorciatoia…', 'Save the look on screen here': 'Salva qui il look sullo schermo', 'Duplicate': 'Duplica',
    'Move left': 'Sposta a sinistra', 'Move right': 'Sposta a destra', 'Delete': 'Elimina', 'Delete the preset “{name}”?': 'Eliminare il preset “{name}”?', 'Preset name': 'Nome del preset',
    'Press a key for “{name}”. Esc cancels, Backspace removes the shortcut.': 'Premi un tasto per “{name}”. Esc annulla, Backspace toglie la scorciatoia.',
    '“{name}” has no shortcut now.': '“{name}” ora non ha scorciatoia.', '{key} → “{name}”, from any visual.': '{key} → “{name}”, da qualunque visual.',
    '{key} is taken: keys 1–8 pick the first eight presets, ⌘ keys are the menu’s.': '{key} è già usato: i tasti 1–8 scelgono i primi otto preset, i tasti con ⌘ sono del menu.',
    'Saved into preset {n}.': 'Salvato nel preset {n}.', 'Now tap the preset to save the look on screen into.': 'Ora tocca il preset in cui salvare il look sullo schermo.',
    // visuals and their controls
    'Visual · ⌘1–6': 'Visual · ⌘1–6', 'Visual': 'Visual', 'More settings': 'Altre impostazioni',
    'Chladni': 'Chladni', 'Particles': 'Particelle', 'Nebula': 'Nebula', '3D': '3D', 'Mosaic': 'Mosaico', 'Video': 'Video',
    'Colour': 'Colore', 'Original': 'Originale', 'Shape': 'Forma', 'Sphere': 'Sfera', 'Torus': 'Toro', 'Cube': 'Cubo', 'Rings': 'Anelli', 'Galaxy': 'Galassia',
    'Music reaction': 'Reazione alla musica', 'Glow': 'Bagliore', 'Size': 'Dimensione', 'Deform': 'Deformazione', 'Spin': 'Rotazione',
    'Zoom': 'Zoom', 'Trails': 'Scie', 'Kick burst': 'Esplosione sul kick', 'Streaks': 'Scie di luce', 'Streak length': 'Lunghezza scie', 'Turbulence': 'Turbolenza',
    'Speed': 'Velocità', 'Clip': 'Clip', 'Music drives speed': 'La musica guida la velocità', 'Jump on': 'Salta su', 'Off': 'Spento', 'Beat': 'Beat', 'Bar': 'Battuta',
    '4 bars': '4 battute', '8 bars': '8 battute', '16 bars': '16 battute', '32 bars': '32 battute', 'Kick punch': 'Colpo sul kick', 'Backwards': 'All’indietro',
    'Next clip': 'Clip successiva', 'Source': 'Sorgente', 'Glitch': 'Glitch', 'Change on': 'Cambia su', 'Blocks': 'Blocchi', 'Look': 'Aspetto', 'Wire': 'Wireframe',
    'Points': 'Punti', 'Solid': 'Solido', 'Facets': 'Sfaccettato', 'Model': 'Modello', 'Knot': 'Nodo', 'Crystal': 'Cristallo',
    'All clips, in turn': 'Tutte le clip, a turno', 'The Chladni plate': 'La piastra di Chladni', 'Add…': 'Aggiungi…', 'Remove': 'Rimuovi',
    'Add 3D models: GLB, glTF, OBJ, FBX': 'Aggiungi modelli 3D: GLB, glTF, OBJ, FBX', 'Add videos or pictures': 'Aggiungi video o immagini', 'Remove the selected file from the library': 'Rimuovi il file scelto dalla libreria',
    'Remove “{name}” from Vybra Stage? Presets that use it will show something else.': 'Rimuovere “{name}” da Vybra Stage? I preset che lo usano mostreranno altro.',
    'Add a video: the clips play with the music': 'Aggiungi un video: le clip suonano con la musica',
    'The instruments recognised in the mix, once a second': 'Gli strumenti riconosciuti nel mix, una volta al secondo',
    'VOICE': 'VOCE', 'SYNTH': 'SYNTH', 'KEYS': 'TASTIERE', 'GUITAR': 'CHITARRA', 'STRINGS': 'ARCHI', 'BRASS': 'FIATI',
    'Tap the tempo: four taps or more': 'Batti il tempo: quattro colpi o più', 'Half the tempo heard': 'Metà del tempo sentito', 'Double the tempo heard': 'Il doppio del tempo sentito',
    'The bar starts here: press it on the one': 'La battuta comincia qui: premilo sull’uno',
    'Copies': 'Copie', 'Arrangement': 'Disposizione', 'Line': 'Linea', 'Grid': 'Griglia', 'Circle': 'Cerchio', 'Spiral': 'Spirale',
    'Spacing': 'Distanza', 'Wave between copies': 'Onda tra le copie', 'Position X': 'Posizione X', 'Position Y': 'Posizione Y', 'Tilt': 'Inclinazione', 'Roll': 'Rotazione',
    'Animation timing': 'Tempo dell’animazione', 'Free': 'Libero', '2 bars': '2 battute', 'Animation speed': 'Velocità dell’animazione',
    'Flower': 'Fiore', 'Star': 'Stella', 'Shell': 'Conchiglia', 'Spring': 'Molla', 'Möbius': 'Möbius',
    'Animation': 'Animazione', 'Still': 'Ferma', 'Figure changes': 'La figura cambia', 'Every note': 'A ogni nota', 'On the beat': 'Sul beat', 'On the bar': 'Sulla battuta',
    'What Vybra Stage hears in the mix': 'Quello che Vybra Stage sente nel mix', 'KICK': 'CASSA', 'SNARE': 'RULLANTE', 'HATS': 'HI-HAT', 'BASS': 'BASSO',
    '{bpm} BPM · heard in the music': '{bpm} BPM · sentiti nella musica',
    // FX
    'Mirror': 'Specchio', 'Radial mirror': 'Specchio radiale', 'ASCII': 'ASCII', 'Blob tracking': 'Blob tracking',
    'Left ↔ right': 'Sinistra ↔ destra', 'Top ↕ bottom': 'Sopra ↕ sotto', 'Four ways': 'Quattro lati', 'Segments': 'Spicchi', 'Character size': 'Dimensione caratteri',
    'Picture': 'Immagine', 'White': 'Bianco', 'Terminal': 'Terminale', 'Threshold': 'Soglia', 'Blobs': 'Blob', 'Lines': 'Linee', 'None': 'Nessuna',
    'Chain': 'Catena', 'Web': 'Rete', 'Red': 'Rosso', 'Acid': 'Acido', 'Labels': 'Etichette', 'On': 'Acceso',
    // palettes and Vybra's colour maps and materials
    'Ice': 'Ghiaccio', 'Rose': 'Rosa', 'Aurora': 'Aurora', 'Lava': 'Lava', 'Fire': 'Fuoco', 'Static': 'Statico', 'Electric': 'Elettrico', 'Amber': 'Ambra',
    'Oranje': 'Oranje', 'Night': 'Notte', 'Mono': 'Mono', 'Sand': 'Sabbia', 'Salt': 'Sale', 'Iron filings': 'Limatura di ferro', 'Iron': 'Ferro',
    // preset names
    'Ice sphere': 'Sfera di ghiaccio', 'Lava torus': 'Toro di lava', 'Acid cube': 'Cubo acido', 'Bloom': 'Fioritura', 'Storm': 'Tempesta', 'Tracked': 'Tracciato',
    'Supernova': 'Supernova', 'Ice storm': 'Tempesta di ghiaccio', 'Kaleido': 'Caleido', 'Acid rain': 'Pioggia acida', 'Wire knot': 'Nodo wireframe', 'Chrome': 'Cromo',
    'Point torus': 'Toro di punti', 'Kaleido knot': 'Nodo caleido', 'ASCII torus': 'Toro ASCII', 'Plate glitch': 'Piastra glitch', 'Hard cut': 'Taglio netto',
    'Slow blocks': 'Blocchi lenti', 'Fire blocks': 'Blocchi di fuoco', 'Ice blocks': 'Blocchi di ghiaccio', 'Mirror blocks': 'Blocchi a specchio', 'Mono print': 'Stampa mono',
    'Clips': 'Clip', 'Beat jumps': 'Salti a tempo', 'Slow & back': 'Lento e indietro',
    // Vybra's own labels, moved into the Live card
    'Colour map': 'Colori', 'Complexity': 'Complessità', 'Flow': 'Flusso', 'Sensitivity': 'Sensibilità', 'Grain count': 'Quantità di granelli', 'Grains': 'Granelli',
    'Grain': 'Granello', 'Freeze the pattern': 'Blocca la figura', 'Round': 'Rotonda', 'Square': 'Quadrata', 'Material': 'Materiale', 'Plate': 'Piastra',
    'Reset': 'Reset', 'Scatter the sand and clear the figure (R key)': 'Sparge la sabbia e cancella la figura (tasto R)', 'Smear': 'Sfumatura', 'Pattern inertia': 'Inerzia della figura',
    // settings and tour
    'Show the tour': 'Mostra il tour', 'Done': 'Fatto', 'Skip': 'Salta', 'Back': 'Indietro', 'Next': 'Avanti', 'Start': 'Inizia',
    'Your set, on the wall': 'Il tuo set, sul wall',
    'Vybra Stage listens to the music of your set and draws it live on the LED wall. A two-minute tour.': 'Vybra Stage ascolta la musica del tuo set e la disegna dal vivo sul LED wall. Un tour di due minuti.',
    'Plug in the mixer': 'Collega il mixer',
    'Send the mixer’s booth or rec out into your audio interface, then pick it under <b>AUDIO IN</b> on the left. The level bar moves when the music arrives.': 'Manda il booth o il rec out del mixer nella scheda audio, poi sceglila in <b>INGRESSO AUDIO</b> a sinistra. La barra del livello si muove quando arriva la musica.',
    'Light the wall': 'Accendi il wall',
    '<b>Wall</b> <kbd>⌘E</kbd> fills the LED processor’s screen. <b>Syphon</b> sends the picture to Resolume, MadMapper or VDMX.': '<b>Wall</b> <kbd>⌘E</kbd> riempie lo schermo del processore LED. <b>Syphon</b> manda l’immagine a Resolume, MadMapper o VDMX.',
    'Follow the beat': 'Segui il beat',
    'Turn on <b>Ableton Link</b> in rekordbox, Serato, Traktor or djay: the changes land on the beat. Without it Vybra Stage finds the tempo in the music by itself, and lights up what it hears: kick, snare, hats, bass.': 'Attiva <b>Ableton Link</b> in rekordbox, Serato, Traktor o djay: i cambi cadono sul beat. Senza Link, Vybra Stage trova da solo il tempo nella musica e accende quello che sente: cassa, rullante, hi-hat, basso.',
    'Pick a visual': 'Scegli un visual',
    '<b>Chladni</b>, <b>Particles</b>, <b>Nebula</b>, <b>3D</b>, <b>Mosaic</b> or <b>Video</b>. Click one or press <kbd>⌘1</kbd>–<kbd>⌘6</kbd>: it morphs in.': '<b>Chladni</b>, <b>Particelle</b>, <b>Nebula</b>, <b>3D</b>, <b>Mosaico</b> o <b>Video</b>. Cliccane uno o premi <kbd>⌘1</kbd>–<kbd>⌘6</kbd>: entra con un morphing.',
    'Change the look': 'Cambia il look',
    'Every visual has its presets: tap one or press <kbd>1</kbd>–<kbd>8</kbd>. With a beat it changes on the next one. <b>+</b> keeps the look on screen as a new preset; right-click a preset to rename it, move it or give it a key of its own.': 'Ogni visual ha i suoi preset: toccane uno o premi <kbd>1</kbd>–<kbd>8</kbd>. Con un beat cambia su quello successivo. <b>+</b> tiene il look sullo schermo come nuovo preset; clic destro su un preset per rinominarlo, spostarlo o dargli un tasto tutto suo.',
    'Let it run': 'Lascialo andare',
    '<b>Auto</b> moves to the next preset every 16 bars, right on the downbeat, while you mix. The button counts the bars left.': '<b>Auto</b> passa al preset successivo ogni 16 battute, proprio sul primo tempo, mentre mixi. Il pulsante conta le battute che mancano.',
    '16 BARS → NEXT PRESET': '16 BATTUTE → PRESET SUCCESSIVO',
    'Make it yours': 'Fallo tuo',
    'A few controls for the visual right here, the rest under <b>More settings</b>. <b>Add…</b> loads your own clips, pictures and 3D models (GLB, glTF, OBJ, FBX); a preset remembers which one.': 'Pochi controlli del visual qui, il resto in <b>Altre impostazioni</b>. <b>Aggiungi…</b> carica le tue clip, immagini e modelli 3D (GLB, glTF, OBJ, FBX); un preset ricorda quale.',
    'Effects on top': 'Effetti sopra',
    '<b>Mirror</b>, <b>Radial mirror</b>, <b>ASCII</b> and <b>Blob tracking</b> work over any visual, and move with the music. Switch one on to see its settings.': '<b>Specchio</b>, <b>Specchio radiale</b>, <b>ASCII</b> e <b>Blob tracking</b> funzionano su ogni visual e si muovono con la musica. Accendine uno per vederne le impostazioni.',
    'Blackout': 'Blackout',
    'One press fades the wall and Syphon to black, one more brings them back. Also <kbd>⌘B</kbd>.': 'Una pressione sfuma il wall e Syphon al nero, un’altra li riporta. Anche <kbd>⌘B</kbd>.',
    'Your controller': 'Il tuo controller',
    'Press <b>MIDI learn</b>, click a preset, a visual, a fader or Blackout, then move a knob or hit a pad on your controller. Press it again when you’re done.': 'Premi <b>MIDI learn</b>, clicca un preset, un visual, un fader o Blackout, poi muovi una manopola o colpisci un pad del controller. Premilo di nuovo quando hai finito.',
    'Ready': 'Pronto',
    'That’s all. The tour is in <b>Settings</b> and in <b>Help › Vybra Stage tour</b> whenever you need it.': 'È tutto. Il tour è in <b>Impostazioni</b> e in <b>Aiuto › Tour di Vybra Stage</b> quando ti serve.',
  };
  const t = window.__t = (s, vars) => {
    let r = (lang === 'it' && IT[s]) || s;
    if (vars) r = r.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
    return r;
  };
  t.lang = lang; t.has = s => s in IT;
  // Vybra's own words (labels, tooltips) inside el: only exact matches, so nothing the engine writes is touched
  t.dom = el => {
    if (lang === 'en' || !el) return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const k = n.nodeValue.trim(); if (k && IT[k]) n.nodeValue = n.nodeValue.replace(k, IT[k]); }
    for (const e of el.querySelectorAll('[title], [aria-label]')) for (const a of ['title', 'aria-label']) { const v = e.getAttribute(a); if (v && IT[v]) e.setAttribute(a, IT[v]); }
  };
})();
