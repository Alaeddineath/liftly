<p align="center"><img src="docs/banner.svg" alt="Liftly, a gym log" width="100%"></p>

# Liftly

A gym log that keeps up with you between sets. Start a routine and last time's weights and reps are already there. Tick a set and the rest timer starts. Finish, and Liftly tells you which records you just broke. Over the weeks it shows each lift going up, and in the gym it tells you which plates to put on the bar.

No account, no server, no tracking. Everything stays in your browser and it works offline.

## Features

- **Fast logging.** Each exercise is a small table: last time's set, weight, reps and a tick. Empty boxes show last time's numbers, and ticking an empty set takes them as they are. Tap "last time" to copy a set over. Enter moves from weight to reps, and from reps ticks the set and jumps to the next one.
- **Rest timer.** Starts when you tick a set, with a countdown bar, +15 and −15 seconds, skip, a soft chime and a vibration when it's over. Pick the length (or turn it off) in Settings.
- **Routines.** Save the exercises you do together with target sets and reps, then start them in one tap. Start from three samples (Push, Pull, Legs), build your own, or turn any finished workout into a routine.
- **Records.** Liftly compares every workout with all the ones before it: best estimated one-rep max, heaviest weight, and most reps for bodyweight moves. A trophy shows on the set the moment you beat your best, and the summary lists every record with what it was before.
- **Progress charts.** Pick an exercise to see its estimated max, heaviest weight or volume over time, with your best sessions, how far you've come since the first one, and your recent records across all lifts.
- **History.** A 16-week heat map, week streak, monthly volume, and every workout with its time, sets, volume and records. Open one to see each set, do it again, save it as a routine, or delete it (with undo).
- **Plate calculator.** Type the total weight and see the plates for each side, drawn on a bar, using as few plates as possible. Tell it how many pairs of each plate your gym has, and it finds the closest load you can actually make.
- **One-rep max calculator.** From any set, estimate your max and a table of weights from 50 to 100 percent with the reps you can expect.
- **Over 30 exercises built in**, by muscle group and equipment, with names in all three languages. Add your own in a few seconds.
- **Kilograms or pounds.** Everything is stored in kilograms and shown in your unit, so switching never loses precision.
- **Three languages.** English, French and Arabic, with a full right-to-left layout and proper Arabic plurals. Number boxes accept Arabic digits and a comma as the decimal mark.
- **Made for the gym floor.** Big touch targets, bottom tabs on a phone, the screen stays on during a workout (where the browser allows it), and a workout in progress survives closing the tab.
- **Light and dark.** Follows your system, or pick one.
- **Backup and restore** as a JSON file. Restoring merges with what's already there.
- **Installable** as an app (PWA), and works with no connection.

## Keyboard

| Key | Action |
| --- | --- |
| 1, 2, 3, 4 | Train, History, Progress, Tools |
| Enter in a weight box | Go to reps |
| Enter in a reps box | Tick the set and go to the next one |
| Esc | Close a panel |

## Run it

It's plain HTML, CSS and JavaScript with no build step and no dependencies.

```bash
git clone https://github.com/Alaeddineath/liftly.git
cd liftly
python3 -m http.server 8000
```

Then open http://localhost:8000. You can also open `index.html` straight from disk; only the offline install needs a web server.

To put it online, turn on GitHub Pages for the `main` branch in the repository settings.

## Tests

```bash
npm test
```

The tests use Node's built-in test runner (Node 18 or newer) and cover the one-rep max formulas and percentage table, the plate calculator (fewest plates, limited plates, pounds, loads lighter than the bar), unit conversion, number input in all three languages, workout totals, "last time" lookups, starting a workout from a routine, record detection, progress history, week streaks, the heat map layout, backup checks and round trips, the exercise library, and the translations (every key in every language, matching placeholders, Arabic plural forms).

## Files

| File | What it does |
| --- | --- |
| `core.js` | Exercise library, strength maths, plate calculator, records, streaks and data checks. Pure functions, no DOM. |
| `i18n.js` | English, French and Arabic text. |
| `app.js` | The interface. |
| `styles.css` | Layout and themes. |
| `sw.js` | Service worker for offline use. |

## How the numbers work

- **Estimated one-rep max** uses the Epley formula: weight × (1 + reps ÷ 30). It's a guide, most reliable up to about 10 reps.
- **Volume** is weight × reps, added up over the sets you ticked.
- **Records** only count once you've done an exercise before, so your first session never floods you with trophies.

## Privacy

Liftly stores your workouts, routines and settings in your browser's local storage. Nothing is sent anywhere. Use **Settings → Download backup** to keep a copy or move it to another device.

## License

MIT
