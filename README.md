# ACorder

ACorder begleitet eine einstimmige Live-Melodie mit Akkorden. Die Begleitung ist beim Start eingeschaltet. Wähle zum Beispiel **Trompete** und **Sinfonieorchester**, starte das Mikrofon und spiele einen langen Ton. Die Begleitung hält mit dir aus und reagiert auf die Lautstärke. Mit **Gegenmelodie** bewegt sich zusätzlich eine Oberstimme durch die Akkordtöne.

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
6. **Aufnehmen** erfasst die aktive Quelle inklusive der eingeschalteten Begleitung. Die Akkordanzeige und die Akkordsymbole in der Notenskizze bleiben auch bei ausgeschalteter Begleitung verfügbar. Das Mikrofon muss dafür separat gestartet sein. Auch ohne Mithören wird das aktive Mikrofon aufgenommen. Mit **Stopp** abschließen. Unter **Aufnahmen** lassen sich MP3 (mono), MusicXML und über die Druckfunktion PDF sichern. **Vor dem Neuladen oder Schließen herunterladen**, da die Aufnahmen nur im Tab liegen.

### Grundakkord halten

**Begleitung** und **Grundakkord halten** sind beim Start eingeschaltet. Spiele C–D–E. Die Begleitung bleibt bei C-Dur, auch wenn du das D länger hältst. Bei fester Tonart wird der Grundakkord dieser Tonart verwendet. Nach 1,3 Sekunden Pause beginnt eine neue Phrase. Ein bewusster Dur-/Moll-Wechsel per Dirigentenstab hat Vorrang.

Deaktiviere **Grundakkord halten**, damit die Akkorde wieder der Melodie folgen. Mit **Begleitung** kannst du den Klang der Begleitstimmen unabhängig davon ausschalten.

### Pedalmodus

Aktiviere im Klangsetup **Pedalmodus**, um den letzten Ton samt Begleitung nach dem Loslassen weiterklingen zu lassen. Beim nächsten Ton endet der vorherige. Auch der erneute Anschlag derselben Taste zählt. Bei einer Mikrofonpause erzeugt ACorder einen synthetischen Halteton in der erkannten Tonhöhe. Der Pedalmodus ist beim Start aus. Schalte ihn zum Beenden wieder aus oder stoppe das Mikrofon.

### Mit der Leertaste dirigieren

Die **Leertaste** merkt einen Akkordwechsel vor. Der laufende Ton bleibt unverändert. ACorder wählt erst beim nächsten angeschlagenen oder vom Mikrofon erkannten Ton einen passenden Dreiklang der bisherigen Tonart. Bei einer erneuten Artikulation desselben Mikrofontons muss eine kurze Pause erkannt werden. Die Leertaste funktioniert auch ohne den Dirigentenmodus.

Probiere bei aktiver Begleitung mit **Grundakkord halten** diese Folge ohne längere Pausen aus.

| Tasten | Melodie | Akkord in C-Dur |
| --- | --- | --- |
| A S D | C D E | C |
| Leertaste, dann H | A | F |
| Leertaste, dann S | D | G |
| Leertaste, dann A | C | C |

„Wechsel bereit“ bleibt auch über eine Atempause erhalten. Erneut die Leertaste oder Esc drücken bricht die Vormerkung ab. Der Button **Akkordwechsel** hat dieselbe Funktion. Wenn es in der Tonart keinen anderen passenden Akkord gibt, kann der aktuelle Akkord stehen bleiben.

## Dirigentenstab ausprobieren

Öffne ACorder auf dem Handy über HTTPS, halte das Display leicht schräg und tippe auf **Dirigent**. Erlaube bei Nachfrage den Bewegungssensor. Tippe auf **Zentrieren**, um die aktuelle Haltung als Mitte zu setzen, und dann auf **C halten**. Damit hörst du den Effekt ohne Mikrofon. **C stoppen** beendet den Testton.

- Links wird die kleine Terz eingeblendet (Moll), rechts die große (Dur). Die Oberkante anheben verstärkt Bass und hohe Stimmen, Absenken reduziert die Besetzung. Der erste kleine Neigungsbereich filtert Zittern.
- Ziehen im Feld oder Pfeiltasten nach Fokussieren schalten auf manuelle Steuerung. **Zentrieren** versucht erneut, die Neigung zu aktivieren. Der Ton kommt direkt vom Handy. Eine Verbindung zum Rechner gibt es in diesem Modus nicht.
- Beim Wechsel über die Mitte bleibt der laufende Akkord erhalten. Die Anzeige „Nächster Ton“ zeigt die vorgemerkte Richtung. Erst der nächste gespielte Ton übernimmt die dann aktuelle Position. Zurückneigen vor dem Anschlag verwirft den Wechsel. Eine offene Quinte kann ihre erste Terz sofort bekommen. Die Besetzungsgröße reagiert jederzeit.
- Bei ausgeschaltetem **Grundakkord halten** und **Auto · Moll** berücksichtigt die Erkennung nur Molltonarten und wählt einen Mollakkord, der den Melodieton enthält. Bei **Auto · Dur** gilt dasselbe für Dur. Die Tonart kann dabei wechseln. Ein C gefolgt von E passt beispielsweise zu a-Moll. Die Melodie bleibt unverändert.
- Bei automatischer Tonart in der Mitte beginnt eine Phrase mit Grundton und Quinte (z. B. C5 als Akkordsymbol). In der Mitte entscheidet eine mindestens 160 ms gehaltene kleine oder große Terz über Moll oder Dur. Nur bei ausgeschaltetem **Grundakkord halten** kann ein anderer Ton nach 650 ms zum neuen Grundton werden. 1,3 Sekunden Pause setzen die Phrase zurück. Auf der Klaviatur, mit der Computertastatur und im Mikrofonprofil Klavier wird die Harmonie sofort beim erkannten Anschlag gewählt.
- Eine ausgewählte Tonart fixiert im Dirigentenmodus den Grundton und gibt Dur oder Moll in der Mitte vor. Die Neigung kann die Terz der Begleitung verändern. Der gesungene Ton bleibt davon unabhängig.

## Stand des Prototyps

- Pitchy erkennt die Grundfrequenz. Zwei übereinstimmende Messungen, eine Umschaltschwelle und eine kurze Haltezeit reduzieren Flackern. Die tatsächliche Latenz hängt auch vom Audiogerät und Browser ab.
- Bei ausgeschaltetem Dirigenten liefern die letzten 20 Notenwechsel Hinweise auf die Tonart. Die Harmonisierung bevorzugt passende Dreiklänge, gemeinsame Harmonien und Quintfälle. Der erste Ton startet in Dur, sofern keine Tonart vorgegeben ist. Kurze Phrasen sind mehrdeutig. Die App erkennt keine Liedtitel und kennt den nächsten Ton nicht im Voraus.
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
