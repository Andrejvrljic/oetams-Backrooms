# Oetams Backrooms

Ein realistisches Backrooms-Horrorspiel für den Browser, am Computer und auf dem Handy.

Finde in den gelben Räumen fünf Sicherungen, bring sie zum grünen EXIT-Schild und entkomme. Das Monster sieht dich, hört dich rennen und jagt dich. Drei Mal darf es dich erwischen.

## Starten

Das Spiel muss über einen kleinen Webserver laufen, ein Doppelklick auf `index.html` reicht nicht. Im Projektordner:

```bash
python3 -m http.server 8000 --directory game
```

Dann im Browser `http://localhost:8000` öffnen. Es braucht WebGL 2 (aktuelles Chrome, Edge, Firefox oder Safari) und am besten Kopfhörer.

## Steuerung

| | Computer | Handy |
|---|---|---|
| Gehen | WASD oder Pfeiltasten | links ziehen |
| Umsehen | Maus | rechts ziehen |
| Rennen | Umschalt | „Rennen“ halten |
| Schleichen | C | „Leise“ |
| Taschenlampe | F | „Licht“ |
| Pause | P oder Esc | „Pause“ |

Der Kompass zeigt zur nächsten Sicherung und am Ende zum Ausgang. Schleichen macht dich leise, Mandelwasser füllt die Ausdauer, Batterien laden die Taschenlampe.

**Schwierigkeit:** Erkunden (das Monster tut nichts), Normal, Albtraum. **Grafik:** Schnell, Schön, Ultra.
Mit „Monster ansehen“ im Titelbild kannst du es von allen Seiten betrachten.

## Texturen

- Räume und Gegenstände: Texturen aus dem Internet von [ambientCG](https://ambientcg.com) und [Poly Haven](https://polyhaven.com), alle CC0. Einzelnachweise in [`game/assets/tex/QUELLEN.md`](game/assets/tex/QUELLEN.md).
- Monster: die einzige eigene Textur, gebaut nach der gezeichneten Vorlage.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `game/` | das fertige Spiel, ohne Build-Schritt |
| `game/lib/` | [three.js](https://threejs.org) (MIT-Lizenz) |
| `tools/monster/` | erzeugt Form, Fell und Textur des Monsters |
| `tools/level/` | erzeugt den Grundriss und berechnet das Licht |
| `tools/texturen/` | lädt die Internet-Texturen und bereitet sie auf |
