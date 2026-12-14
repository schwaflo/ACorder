# ACorder

ACorder begleitet eine einstimmige Live-Melodie mit Akkorden. Wähle zum Beispiel **Trompete** und **Sinfonieorchester**, starte das Mikrofon und spiele einen langen Ton. Die Begleitung hält mit dir aus und reagiert auf die Lautstärke. Mit **Gegenmelodie** bewegt sich zusätzlich eine Oberstimme durch die Akkordtöne.

[Hörbeispiel](examples/ACorder.mp3) · [Noten als PDF](examples/ACorder.pdf) · [MusicXML](examples/ACorder.musicxml)

![ACorder Live-Studio](examples/studio.png)

## Lokal starten

Du brauchst Node.js mit npm (getestet mit Node 26) und einen aktuellen Browser mit Web Audio und AudioWorklet. Im Projektordner ausführen

```sh
npm ci
npm run dev
```

Die im Terminal ausgegebene localhost-Adresse öffnen. Für Mikrofon und Audioprozessoren braucht die Seite localhost oder HTTPS. Alle Audiodaten werden im Browser verarbeitet. Es gibt keinen API-Schlüssel, keinen kostenpflichtigen KI-Dienst und keinen Audio-Upload.

## Erste Session

1. **Demo abspielen** funktioniert ohne Mikrofon. Wechsle während der Demo zwischen Sinfonieorchester, Streichensemble, Blechbläsern, virtuellem Chor und Ambient Pad.
2. **Klaviatur** mit Maus, Touch oder A S D F G H J K für die weißen Tasten spielen. W E T Z U spielen die schwarzen. Die Eingabe wechselt jeweils zwischen Demo, Mikrofon und Klaviatur.
3. **Live spielen** mit Kopfhörern. Wähle Gesang, Summen, Pfeifen, Trompete, Blasinstrument oder Klavier. Das Profil begrenzt den erkannten Frequenzbereich. Spiele einzelne Töne. Bei Fehlauslösungen hilft eine höhere Erkennungsschwelle in den Einstellungen.
4. **Tonart** automatisch schätzen lassen oder vorgeben. Angezeigt werden klingende Tonhöhen mit deutschen Notennamen. Ein notiertes C auf der B-Trompete erscheint als B. A4 entspricht 440 Hz.
5. **Mikrofon mithören** und **Tonhöhe korrigieren** sind standardmäßig aus. Die optionale Korrektur stimmt das Signal zum nächsten Halbton und kann Verzögerung und Klangartefakte verursachen. Sie wirkt auf das Mithören und die Aufnahme.
6. **Aufnehmen** erfasst die aktive Quelle inklusive Begleitung. Das Mikrofon muss dafür separat gestartet sein. Auch ohne Mithören wird das aktive Mikrofon aufgenommen. Mit **Stopp** abschließen. Unter **Aufnahmen** lassen sich MP3 (mono), MusicXML und über die Druckfunktion PDF sichern. **Vor dem Neuladen oder Schließen herunterladen**, da die Aufnahmen nur im Tab liegen.

## Stand des Prototyps

- Pitchy erkennt die Grundfrequenz. Zwei übereinstimmende Messungen, eine Umschaltschwelle und eine kurze Haltezeit reduzieren Flackern. Die tatsächliche Latenz hängt auch vom Audiogerät und Browser ab.
- Die letzten 20 Notenwechsel liefern Hinweise auf die Tonart. Die Harmonisierung bevorzugt passende Dreiklänge, gemeinsame Harmonien und Quintfälle. Der erste Ton startet in Dur, sofern keine Tonart vorgegeben ist. Kurze Phrasen sind mehrdeutig. Die App erkennt keine Liedtitel und kennt den nächsten Ton nicht im Voraus.
- Alle Stimmen entstehen mit Web-Audio-Oszillatoren, Obertönen, Vibrato und Hall. Der Chor formt einen offenen Vokal. Die Presets enthalten keine Orchesteraufnahmen und singen keinen Text. Die Gegenmelodie ist ein festes Muster aus Akkordtönen.
- Die Notenskizze enthält Melodie und Akkordsymbole. Sie rundet ab der ersten Note auf Sechzehntel bei 100 BPM im 4/4-Takt. Die Aufnahme selbst bleibt im gespielten Tempo.
- Als nächste Schritte bieten sich Praxistests mit Trompete und Gesang, Tempoerkennung, realistischere Instrumente, Song-Analyse sowie MIDI und Audioimport an.

## Entwickeln und teilen

```sh
npm test
npm run build
npm run test:browser
```

Der Browsertest benötigt lokal installiertes Google Chrome. Er startet eine Vorschau des Builds mit simuliertem Mikrofon. Mit `npm run test:browser -- --demo` erzeugt er zusätzlich Beispielausgaben im angezeigten temporären Ordner.

Bei jedem Push auf `main` führt [GitHub Actions](.github/workflows/pages.yml) die Tests aus, baut die App und veröffentlicht den Inhalt von `dist/` auf [GitHub Pages](https://schwaflo.github.io/ACorder/). Als Quelle unter **Settings → Pages → Source** muss **GitHub Actions** ausgewählt sein.

- `src/music.js` enthält Tonerkennung, Tonartschätzung und Akkordwahl.
- `src/audio.js`, `public/processor.js` und `src/encoder.js` verarbeiten Audio, synthetisieren die Stimmen und kodieren die MP3.
- `src/notation.js` erzeugt MusicXML und ABC für die Notenansicht.
- `src/main.js` verbindet Bedienung, Aufnahme und Wiedergabe.

ACorder nutzt [LAME](https://lame.sourceforge.net/) über @breezystack/lamejs für den MP3-Export. [Hinweise und Lizenzen der eingebundenen Bibliotheken](public/credits.txt).
