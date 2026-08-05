# FantasyFootballRanker
An app meant to help you create your own custom rankings over time

## Run locally

Because the app loads the CSV with `fetch`, serve this folder through a local web server:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000 in a browser.

## Add player headshots

`FootballNameMatcher` and the standard Python library are used once to match
the players in `data/master_sheet.csv` to nflverse's free player data.

First run a dry run:

```bash
python3 scripts/get_headshots.py --dry-run
```

To write an enriched copy and a review report:

```bash
python3 scripts/get_headshots.py
```

This creates `data/player_headshots.csv`, a small stable lookup containing
`PLAYER NAME`, `POS`, `TEAM`, and `HEADSHOT`, plus
`data/headshots_unmatched.csv` for players that could not be matched uniquely.
The website loads `master_sheet.csv` for rankings and merges this lookup for
images. You can update `master_sheet.csv` without rerunning the script. Rerun
it only when you add new players or need to refresh the image mapping.
