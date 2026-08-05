#!/usr/bin/env python3
"""Create a stable nflverse headshot lookup for the fantasy ranking CSV."""

from __future__ import annotations

import argparse
import csv
import io
import sys
import urllib.request
from pathlib import Path
from typing import Any, Optional

NFLVERSE_PLAYERS_URL = (
    "https://github.com/nflverse/nflverse-data/releases/download/players/players.csv"
)
REQUIRED_COLUMNS = {"PLAYER NAME", "POS", "TEAM"}
OUTPUT_COLUMN = "HEADSHOT"
# To restore ID output later, use OUTPUT_COLUMN = "ESPN_ID" and player["espn_id"].


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=Path("data/master_sheet.csv"))
    parser.add_argument("--output", type=Path, default=Path("data/player_headshots.csv"))
    parser.add_argument(
        "--unmatched", type=Path, default=Path("data/headshots_unmatched.csv")
    )
    parser.add_argument("--source-url", default=NFLVERSE_PLAYERS_URL)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Report matches without writing output files.",
    )
    return parser.parse_args()


def load_nflverse(url: str) -> list[dict[str, str]]:
    request = urllib.request.Request(url, headers={"User-Agent": "FantasyFootballRanker"})
    with urllib.request.urlopen(request, timeout=30) as response:
        text = response.read().decode("utf-8")
    return list(csv.DictReader(io.StringIO(text)))


def match_names(names: list[str], positions: list[Optional[str]]) -> list[Optional[str]]:
    try:
        from FootballNameMatcher import match_names as football_match_names
    except ImportError as error:
        raise RuntimeError(
            "FootballNameMatcher is not installed in this Python environment. "
            "Install your local package or select the correct interpreter."
        ) from error
    return football_match_names(names, positions=positions, warning_score=0, force_last_name_match=True)


def clean_nflverse_players(nflverse_players: list[dict[str, str]]) -> list[dict[str, str]]:
    """Update the player names to match my format"""
    # only keep QB, RB, WR, TE, K, DEF positions, and throw out any that don't have headshots
    nflverse_players = [
        player
        for player in nflverse_players
        if player.get("position", "").upper() in ["QB", "RB", "WR", "TE", "K", "DEF"]
        and "/private/" not in player.get("headshot", "").strip()
    ] 
    player_names_positions = [
        (player.get("display_name", None), player.get("position", None))
        for player in nflverse_players
    ]
    # remove any entries with empty names
    player_names_positions = [
        (name, position)
        for name, position in player_names_positions
        if name is not None and name.strip() != "" and position is not None and position.strip() != ""
    ]
    cleaned_names = match_names(
        [name for name, _ in player_names_positions],
        [position for _, position in player_names_positions],
    )
    for player, cleaned_name in zip(nflverse_players, cleaned_names):
        if cleaned_name == "CHRISTIAN MCCAFFREY":
            print(player)
        player["display_name"] = cleaned_name or player.get("display_name", "")

        
    return nflverse_players # type: ignore



def find_player(
    source_player: dict[str, str], nflverse_players: list[dict[str, str]]
) -> tuple[dict[str, str] | None, str, str]:
    original_name = source_player["PLAYER NAME"]
    position = source_player["POS"].upper()
    source_team = source_player["TEAM"].upper()
    for player in nflverse_players:
        nflverse_name = player.get("display_name", "")
        nflverse_position = player.get("position", "").upper()
        nflverse_team = player.get("team", "").upper()
        if (
            original_name == nflverse_name
            and position == nflverse_position
            and source_team == nflverse_team
        ):
            return player, nflverse_name, "Exact match"
    # If no exact match, try a name match with position and team
    for player in nflverse_players:
        nflverse_name = player.get("display_name", "")
        nflverse_position = player.get("position", "").upper()
        nflverse_team = player.get("team", "").upper()
        if (
            original_name == nflverse_name
            and position == nflverse_position
            and source_team != nflverse_team
        ):
            return player, nflverse_name, "Position match, team mismatch"
    # If still no match, try a name match with position only
    for player in nflverse_players:
        nflverse_name = player.get("display_name", "")
        nflverse_position = player.get("position", "").upper()
        if original_name == nflverse_name and position == nflverse_position:
            return player, nflverse_name, "Position match, team unknown"
    # If still no match, try a name match only
    for player in nflverse_players:
        nflverse_name = player.get("display_name", "")
        if original_name == nflverse_name:
            return player, nflverse_name, "Name match only"
    return None, original_name, "No match found"


def write_csv(path: Path, rows: list[dict[str, Any]], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as output_file:
        writer = csv.DictWriter(output_file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    args = parse_args()
    with args.input.open(newline="", encoding="utf-8-sig") as input_file:
        reader = csv.DictReader(input_file)
        if not reader.fieldnames or not REQUIRED_COLUMNS.issubset(reader.fieldnames):
            missing = sorted(REQUIRED_COLUMNS - set(reader.fieldnames or []))
            print(f"Input CSV is missing required columns: {', '.join(missing)}", file=sys.stderr)
            return 1
        source_rows = list(reader)

    print(f"Downloading nflverse player data from {args.source_url}")
    nflverse_players = load_nflverse(args.source_url)
    nflverse_players = clean_nflverse_players(nflverse_players)
    output_rows = []
    unmatched_rows = []
    matched_count = 0

    for source_player in source_rows:
        player, matcher_name, match_method = find_player(source_player, nflverse_players)
        if player:
            matched_count += 1
            output_rows.append(
                {
                    "PLAYER NAME": source_player["PLAYER NAME"],
                    "POS": source_player["POS"],
                    "TEAM": source_player["TEAM"],
                    OUTPUT_COLUMN: player["headshot"],
                    # Future ID field: "ESPN_ID": player["espn_id"],
                }
            )
        else:
            unmatched_rows.append(
                {
                    "PLAYER NAME": source_player["PLAYER NAME"],
                    "POS": source_player["POS"],
                    "TEAM": source_player["TEAM"],
                    "MATCHER NAME": matcher_name,
                    "REASON": match_method,
                }
            )

    print(f"Matched {matched_count}/{len(source_rows)} players.")
    if unmatched_rows:
        print(f"Unmatched or ambiguous players: {len(unmatched_rows)}")
    if args.dry_run:
        print("Dry run: no files written.")
        return 0

    write_csv(args.output, output_rows, ["PLAYER NAME", "POS", "TEAM", OUTPUT_COLUMN])
    write_csv(
        args.unmatched,
        unmatched_rows,
        ["PLAYER NAME", "POS", "TEAM", "MATCHER NAME", "REASON"],
    )
    print(f"Wrote enriched CSV: {args.output}")
    print(f"Wrote review report: {args.unmatched}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
