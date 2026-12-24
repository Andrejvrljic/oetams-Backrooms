# Oetams Backrooms

Ein realistisches Backrooms-Horrorspiel für den Browser, am Computer und auf dem Handy.

Finde in den gelben Räumen fünf Sicherungen, steck sie in den Kasten am grünen EXIT-Schild und entkomme. Das Monster sieht dich, hört dich und jagt dich. Drei Mal darf es dich erwischen.

## Starten

Das Spiel muss über einen kleinen Webserver laufen, ein Doppelklick auf `index.html` reicht nicht. Im Projektordner:

```bash
python3 -m http.server 8000 --directory game
```

Dann im Browser `http://localhost:8000` öffnen. Es braucht WebGL 2 (aktuelles Chrome, Edge, Firefox oder Safari) und am besten Kopfhörer.

## Steuerung

| | Computer | Handy |
|---|---|---|
| Gehen | WASD | links ziehen |
| Umsehen | Maus | rechts ziehen |
| Springen, klettern | Leertaste | „Springen“ |
| Schleichen | Umschalt | „Leise“ |
| Rennen | R halten oder zweimal W | „Rennen“ halten |
| Benutzen, durchsuchen | E (oder Linksklick) | „Benutzen“ halten |
| Flasche werfen | G (oder Rechtsklick) | „Werfen“ |
| Taschenlampe | F | „Licht“ |
| Über die Schulter schauen | Q | |
| Nur mit Tastatur | Pfeiltasten gehen und drehen, Bild auf/ab für den Blick | |
| Pause | P oder Esc | „Pause“ |

Menüs lassen sich mit Pfeiltasten und Eingabe bedienen.

## Was man alles machen kann

- **Verstecken:** unter Schreibtischen und in Schränken. Steht es davor, Leertaste halten und die Luft anhalten.
- **Ablenken:** Flaschen werfen, Stühle und Rollstühle anstoßen, Fernseher und Radios einschalten, mit einer Münze ein fernes Telefon klingeln lassen. Es geht dem Geräusch nach.
- **Durchsuchen:** Kartons, Schubladen und Schrankfächer. Der Inhalt ist jede Runde anders: Batterien, Mandelwasser, Flaschen, Münzen, Zettel. Oder etwas Schlimmeres.
- **Klettern:** über halbhohe Mauern, auf Tische und Kartons.
- **Spuren lesen:** Das Monster blutet. Tropfen und Abdrücke zeigen, wo es war.

Der Kompass zeigt zur nächsten Sicherung und am Ende zum Ausgang.

**Schwierigkeit:** Erkunden (das Monster tut nichts), Normal, Albtraum. **Grafik:** Schnell, Schön, Ultra.
Mit „Monster ansehen“ im Titelbild kannst du es von allen Seiten betrachten.

## Als Webseite veröffentlichen (GitHub und Cloudflare)

Jeder Push auf `main` oder `claude/sleepy-davinci-zw1npw` lädt `game/` automatisch zu [Cloudflare Pages](https://pages.cloudflare.com) hoch. Einmalig einrichten:

1. In Cloudflare einen API-Token mit der Berechtigung **Account / Cloudflare Pages / Edit** bereitlegen.
2. Hier auf GitHub unter **Settings → Secrets and variables → Actions → New repository secret** zwei Secrets anlegen: `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID`.
3. Unter **Actions → Webseite veröffentlichen → Run workflow** starten. Die Adresse steht danach in der Zusammenfassung des Laufs.

Token und ID gehören nur in die Secrets, nie in eine Datei im Projekt.

## Texturen

- Räume und Gegenstände: Texturen aus dem Internet von [ambientCG](https://ambientcg.com) und [Poly Haven](https://polyhaven.com), alle CC0. Einzelnachweise in [`game/assets/tex/QUELLEN.md`](game/assets/tex/QUELLEN.md).
- Monster: die einzige eigene Textur, gebaut nach der gezeichneten Vorlage.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `game/` | das fertige Spiel, ohne Build-Schritt |
| `game/lib/` | [three.js](https://threejs.org) (MIT-Lizenz) |
| `.github/` | veröffentlicht das Spiel bei Cloudflare Pages |
| `tools/monster/` | erzeugt Form, Fell und Textur des Monsters |
| `tools/level/` | erzeugt den Grundriss und berechnet das Licht |
| `tools/texturen/` | lädt die Internet-Texturen und bereitet sie auf |
