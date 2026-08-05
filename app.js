const state = {
  players: [],
  position: "QB",
  scoring: "ppr",
  ranking: [],
  pending: [],
  history: [],
  statsVisible: 6,
  headers: [],
  theme: localStorage.getItem("fantasy-theme") || "stadium",
  showUnranked: false,
};

const elements = {
  setup: document.querySelector("#setup-panel"),
  rankingView: document.querySelector("#ranking-view"),
  choices: document.querySelector("#player-choices"),
  rankingList: document.querySelector("#ranking-list"),
  rankingsPanel: document.querySelector("#rankings-panel"),
  comparisonPanel: document.querySelector("#comparison-panel"),
  allRankingsPanel: document.querySelector("#all-rankings-panel"),
  allRankingsGrid: document.querySelector("#all-rankings-grid"),
  allRankingsLabel: document.querySelector("#all-rankings-label"),
  loadStatus: document.querySelector("#load-status"),
  progressTitle: document.querySelector("#progress-title"),
  progressBar: document.querySelector("#progress-bar"),
  rankingLabel: document.querySelector("#ranking-label"),
  undoButton: document.querySelector("#undo-button"),
  skipButton: document.querySelector("#skip-button"),
  moreStatsButton: document.querySelector("#more-stats-button"),
  allStatsButton: document.querySelector("#all-stats-button"),
  displayedStatsButton: document.querySelector("#displayed-stats-button"),
  statsPicker: document.querySelector("#stats-picker"),
  statsPickerList: document.querySelector("#stats-picker-list"),
  themeSelect: document.querySelector("#theme-select"),
  positionsButton: document.querySelector("#positions-button"),
  resetAllButton: document.querySelector("#reset-all-button"),
  resetPositionButton: document.querySelector("#reset-position-button"),
  showAllUnrankedButton: document.querySelector("#show-all-unranked-button"),
  showPositionUnrankedButton: document.querySelector("#show-position-unranked-button"),
  allRankingKey: document.querySelector("#all-ranking-key"),
  positionRankingKey: document.querySelector("#position-ranking-key"),
  playerSearchInput: document.querySelector("#player-search-input"),
  playerSearchResults: document.querySelector("#player-search-results"),
  exportDialog: document.querySelector("#export-dialog"),
  exportForm: document.querySelector("#export-form"),
  exportUnranked: document.querySelector("#export-unranked"),
  exportPositionButton: document.querySelector("#export-position-button"),
  exportAllButton: document.querySelector("#export-all-button"),
  importRankingsButton: document.querySelector("#import-rankings-button"),
  importRankingsInput: document.querySelector("#import-rankings-input"),
  importStatus: document.querySelector("#import-status"),
};

let exportScope = "position";

function applyAppearance() {
  document.documentElement.dataset.theme = state.theme;
  elements.themeSelect.value = state.theme;
  localStorage.setItem("fantasy-theme", state.theme);
}

applyAppearance();

function parseCsvLine(line) {
  const values = [];
  let value = "";
  let quoted = false;
  for (const character of line) {
    if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) { values.push(value.trim()); value = ""; }
    else value += character;
  }
  values.push(value.trim());
  return values;
}

function parsePlayers(csv) {
  const lines = csv.split(/\r?\n/).filter(Boolean);
  const headers = parseCsvLine(lines[0]);
  state.headers = headers;
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  }).filter((player) => player["PLAYER NAME"] && ["QB", "RB", "WR", "TE"].includes(player.POS));
}

function parseHeadshots(csv) {
  const lines = csv.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return new Map();
  const headers = parseCsvLine(lines[0]);
  return new Map(lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
    return [`${row["PLAYER NAME"]}|${row.POS}|${row.TEAM}`, row.HEADSHOT];
  }));
}

function headshotKey(player) {
  return `${player["PLAYER NAME"]}|${player.POS}|${player.TEAM}`;
}

function rankKey(player) {
  return scoringKey(player, "PPR_AVG_RK", "AVG_RK");
}
function positionRankKey(player) {
  return scoringKey(player, "PPR_POS_RK", "POS_RK");
}
function number(value) { const parsed = Number.parseFloat(value); return Number.isFinite(parsed) ? parsed : null; }
function scoringKey(player, pprKey, standardKey) {
  return state.scoring === "ppr" && String(player?.[pprKey] ?? "").trim() ? pprKey : standardKey;
}
function statDefinitionsBase(player, opponent) {
  const scoringField = (pprKey, standardKey) => state.scoring === "ppr"
    && String(player?.[pprKey] ?? "").trim()
    && String(opponent?.[pprKey] ?? "").trim()
    ? pprKey
    : standardKey;
  const common = [
    { label: "Overall rank", key: scoringField("PPR_AVG_RK", "AVG_RK"), lowerIsBetter: true },
    { label: "Position rank", key: scoringField("PPR_POS_RK", "POS_RK"), lowerIsBetter: true },
    { label: "Overall tier", key: scoringField("PPR_TIERS", "TIERS"), lowerIsBetter: true },
    { label: "Position tier", key: scoringField("PPR_POS_TIERS", "POS_TIERS"), lowerIsBetter: true },
    { label: "Average Fantasy Points Per Game", key: scoringField("PPR_AVG_FAN PTS", "AVG_FAN PTS") },
    { label: "Average Draft Position", key: scoringField("PPR_ADP", "STANDARD_ADP"), lowerIsBetter: true },
    { label: "Boom Rate", key: scoringField("PPR_BOOM", "BOOM") },
    { label: "Bust Rate", key: scoringField("PPR_BUST", "BUST"), lowerIsBetter: true },
    { label: "Start Rate", key: scoringField("PPR_STARTER", "STARTER") },
  ];
  if (state.scoring === "ppr") {
    const websiteAdps = [
      ["PPR_ADP_ESPN", "ESPN PPR Average Draft Position"],
      ["PPR_ADP_SLEEPER", "Sleeper PPR Average Draft Position"],
      ["PPR_ADP_CBS", "CBS PPR Average Draft Position"],
    ];
    websiteAdps.forEach(([key, label]) => {
      if (state.headers.includes(key)) common.push({ label, key, lowerIsBetter: true });
    });
  }
  const positionStats = {
    QB: [
      { label: "Passing Attempts Per Game", key: "AVG_PASS_ATT" },
      { label: "Completions Per Game", key: "AVG_PASS_COMP" },
      { label: "Passing Yards Per Game", key: "AVG_PASS_YDS" },
      { label: "Passing Touchdowns Per Game", key: "AVG_PASS_TDS" },
      { label: "Rushing Attempts Per Game", key: "AVG_RUSH_ATT" },
      { label: "Rushing Yards Per Game", key: "AVG_RUSH_YDS" },
      { label: "Rushing Touchdowns Per Game", key: "AVG_RUSH_TDS" },
      { label: "Interceptions Per Game", key: "AVG_PASS_INT", lowerIsBetter: true },
      { label: "Completion Percentage", key: "AVG_PASS_PCT" },
      { label: "Passing Air Yards Per Attempt", key: "PASS_AIR_YDS_PER_ATT" },
    ],
    RB: [
      { label: "Rushing Attempts Per Game", key: "AVG_RUSH_ATT" },
      { label: "Rushing Yards Per Game", key: "AVG_RUSH_YDS" },
      { label: "Rushing Touchdowns Per Game", key: "AVG_RUSH_TDS" },
      { label: "Receptions Per Game", key: "AVG_REC" },
      { label: "Receiving Yards Per Game", key: "AVG_REC_YDS" },
      { label: "Receiving Touchdowns Per Game", key: "AVG_REC_TDS" },
      { label: "Targets Per Game", key: "AVG_TGT" },
      { label: "Yards Before Contact Per Game", key: "AVG_YDS_BEFORE_CONTACT" },
      { label: "Yards After Contact Per Game", key: "AVG_YDS_AFTER_CONTACT" },
      { label: "Broken Tackles Per Game", key: "AVG_BROKEN_TACKLES" },
    ],
    WR: [
      { label: "Targets Per Game", key: "AVG_TGT" },
      { label: "Receptions Per Game", key: "AVG_REC" },
      { label: "Receiving Yards Per Game", key: "AVG_REC_YDS" },
      { label: "Receiving Touchdowns Per Game", key: "AVG_REC_TDS" },
      { label: "Target Share", key: "TGT_SHARE" },
      { label: "Catchable Passes", key: "CATCHABLE" },
      { label: "Drops", key: "DROP", lowerIsBetter: true },
      { label: "Yards After Catch Per Game", key: "AVG_YAC" },
    ],
    TE: [
      { label: "Targets Per Game", key: "AVG_TGT" },
      { label: "Receptions Per Game", key: "AVG_REC" },
      { label: "Receiving Yards Per Game", key: "AVG_REC_YDS" },
      { label: "Receiving Touchdowns Per Game", key: "AVG_REC_TDS" },
      { label: "Target Share", key: "TGT_SHARE" },
      { label: "Catchable Passes", key: "CATCHABLE" },
      { label: "Drops", key: "DROP", lowerIsBetter: true },
      { label: "Yards After Catch Per Game", key: "AVG_YAC" },
    ],
  };
  return common.concat(positionStats[state.position]);
}
function filteredPlayers() {
  return state.players.filter((player) => player.POS === state.position && number(player[rankKey(player)]) !== null)
    .sort((left, right) => number(left[rankKey(left)]) - number(right[rankKey(right)]));
}
function storageKey() { return `fantasy-ranker:${state.scoring}:${state.position}`; }
function displayedStatsKey() { return `fantasy-displayed-stats:${state.scoring}:${state.position}`; }

function loadDisplayedStats() {
  return JSON.parse(localStorage.getItem(displayedStatsKey()) || "[]");
}

function saveDisplayedStats(keys) {
  localStorage.setItem(displayedStatsKey(), JSON.stringify(keys));
}

function savedRanking(position) {
  const saved = JSON.parse(localStorage.getItem(`fantasy-ranker:${state.scoring}:${position}`) || "null");
  return saved?.ranking || [];
}

function savedPositionData(position) {
  return JSON.parse(localStorage.getItem(`fantasy-ranker:${state.scoring}:${position}`) || "null") || { ranking: [], pending: [], history: [] };
}

function savePositionData(position, data) {
  localStorage.setItem(`fantasy-ranker:${state.scoring}:${position}`, JSON.stringify(data));
}

function formatPlayerName(name) {
  return name.toLowerCase().replace(/(^|[\s-])\S/g, (character) => character.toUpperCase());
}

function sentenceCase(text) {
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function save() {
  localStorage.setItem(storageKey(), JSON.stringify({ ranking: state.ranking, pending: state.pending, history: state.history }));
}

function csvValue(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function exportRows(position, includeUnranked) {
  const ranking = position === state.position && exportScope === "position" ? state.ranking : savedRanking(position);
  const rankedNames = new Set(ranking.map((player) => player["PLAYER NAME"]));
  const unranked = includeUnranked
    ? state.players
      .filter((player) => player.POS === position && number(player[rankKey(player)]) !== null && !rankedNames.has(player["PLAYER NAME"]))
      .sort((left, right) => number(left[positionRankKey(left)]) - number(right[positionRankKey(right)]))
    : [];
  return ranking.concat(unranked).map((player, index) => [
    index + 1,
    formatPlayerName(player["PLAYER NAME"]),
    position,
    player.TEAM || "",
    index < ranking.length ? "Ranked" : "Unranked",
  ]);
}

function downloadCsv() {
  const includeUnranked = elements.exportUnranked.checked;
  const positions = exportScope === "all" ? ["QB", "RB", "WR", "TE"] : [state.position];
  const rows = positions.flatMap((position) => exportRows(position, includeUnranked));
  const csv = [["User Rank", "Player Name", "Position", "Team", "Status"], ...rows]
    .map((row) => row.map(csvValue).join(","))
    .join("\n");
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.href = url;
  link.download = `fantasy-${state.scoring}-${exportScope === "all" ? "all-positions" : state.position}-rankings.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openExportDialog(scope) {
  exportScope = scope;
  elements.exportUnranked.checked = false;
  elements.exportDialog.showModal();
}

function parseCsvRows(csv) {
  return csv.split(/\r?\n/).filter((line) => line.trim()).map(parseCsvLine);
}

function importRankings(csv) {
  const rows = parseCsvRows(csv);
  const expectedHeaders = ["User Rank", "Player Name", "Position", "Team", "Status"];
  if (!rows.length || rows[0].length !== expectedHeaders.length || rows[0].some((header, index) => header !== expectedHeaders[index])) {
    throw new Error("CSV format not recognized. Use a CSV exported from this website.");
  }
  if (rows.length === 1) throw new Error("CSV has no player rows.");

  const playersByPosition = new Map(state.players.map((player) => [`${player.POS}:${player["PLAYER NAME"].toLowerCase()}`, player]));
  const imported = new Map();
  rows.slice(1).forEach((row) => {
    if (row.length !== expectedHeaders.length) throw new Error("CSV format not recognized. Use a CSV exported from this website.");
    const [rank, name, position, team, status] = row;
    const numericRank = Number.parseInt(rank, 10);
    if (!name || !["QB", "RB", "WR", "TE"].includes(position) || !Number.isInteger(numericRank) || numericRank < 1 || !["Ranked", "Unranked"].includes(status)) {
      throw new Error("CSV contains an invalid player row.");
    }
    const player = playersByPosition.get(`${position}:${name.toLowerCase()}`);
    if (!player || (team && player.TEAM.toLowerCase() !== team.toLowerCase())) {
      throw new Error(`Player not found in current data: ${name}.`);
    }
    if (!imported.has(position)) imported.set(position, []);
    imported.get(position).push({ player, rank: numericRank, status });
  });

  const importedData = new Map();
  imported.forEach((entries, position) => {
    const ranked = entries.filter((entry) => entry.status === "Ranked").sort((left, right) => left.rank - right.rank);
    if (new Set(ranked.map((entry) => entry.rank)).size !== ranked.length || ranked.some((entry, index) => entry.rank !== index + 1)) {
      throw new Error(`Invalid user ranks for ${position}.`);
    }
    const rankedNames = new Set(ranked.map((entry) => entry.player["PLAYER NAME"]));
    importedData.set(position, {
      ranking: ranked.map((entry) => entry.player),
      pending: state.players
        .filter((player) => player.POS === position && number(player[rankKey(player)]) !== null && !rankedNames.has(player["PLAYER NAME"]))
        .sort((left, right) => number(left[rankKey(left)]) - number(right[rankKey(right)])),
      history: [],
    });
  });
  importedData.forEach((data, position) => savePositionData(position, data));
}

async function handleImport(event) {
  const [file] = event.target.files;
  if (!file) return;
  try {
    if (!state.players.length) throw new Error("Player data is still loading. Try again in a moment.");
    importRankings(await file.text());
    elements.importStatus.textContent = "Rankings imported successfully.";
    elements.importStatus.dataset.status = "success";
  } catch (error) {
    elements.importStatus.textContent = error.message;
    elements.importStatus.dataset.status = "error";
  } finally {
    event.target.value = "";
  }
}

function loadSaved() {
  const saved = JSON.parse(localStorage.getItem(storageKey()) || "null");
  if (saved) Object.assign(state, saved);
}

function startRanking() {
  state.ranking = [];
  state.pending = filteredPlayers();
  state.history = [];
  state.statsVisible = 6;
  loadSaved();
  if (!state.pending.length) return;
  elements.setup.classList.add("is-hidden");
  elements.rankingView.classList.remove("is-hidden");
  elements.positionsButton.classList.remove("is-hidden");
  elements.rankingLabel.textContent = `${state.scoring.toUpperCase()} ${state.position}`;
  render();
}

function render() {
  const total = filteredPlayers().length;
  const completed = state.ranking.length;
  elements.progressTitle.textContent = completed === total ? "Ranking complete" : `${completed} of ${total} players ranked`;
  elements.progressBar.style.width = `${total ? (completed / total) * 100 : 0}%`;
  elements.undoButton.disabled = state.history.length === 0;
  elements.skipButton.disabled = state.pending.length < 2;
  renderChoices();
  renderSearchResults();
  renderList();
  elements.resetPositionButton.textContent = `Reset ${state.position} Rankings`;
  elements.showPositionUnrankedButton.textContent = state.showUnranked ? "Hide unranked players" : "Show unranked players";
  elements.positionRankingKey.classList.toggle("is-hidden", !state.showUnranked);
  elements.positionsButton.classList.remove("is-hidden");
  save();
}

function selectPlayerToRank(player) {
  const rankedNames = new Set(state.ranking.map((rankedPlayer) => rankedPlayer["PLAYER NAME"]));
  if (rankedNames.has(player["PLAYER NAME"])) return;
  state.pending = state.pending.filter((pendingPlayer) => pendingPlayer["PLAYER NAME"] !== player["PLAYER NAME"]);
  state.pending.unshift(player);
  delete state.pendingIndexLow;
  delete state.pendingIndexHigh;
  elements.playerSearchInput.value = "";
  elements.comparisonPanel.classList.remove("is-hidden");
  elements.rankingsPanel.classList.add("is-hidden");
  document.querySelector("#show-ranking-button").textContent = "View Rankings";
  render();
  elements.playerSearchInput.focus();
}

function renderSearchResults() {
  const query = elements.playerSearchInput.value.trim().toLowerCase();
  elements.playerSearchResults.replaceChildren();
  if (!query) {
    elements.playerSearchResults.classList.add("is-hidden");
    return;
  }
  const rankedNames = new Set(state.ranking.map((player) => player["PLAYER NAME"]));
  const matches = filteredPlayers()
    .filter((player) => !rankedNames.has(player["PLAYER NAME"]))
    .filter((player) => player["PLAYER NAME"].toLowerCase().includes(query))
    .slice(0, 8);
  if (!matches.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = "No unranked players found.";
    elements.playerSearchResults.append(empty);
  } else {
    matches.forEach((player) => {
      const result = document.createElement("button");
      result.className = "search-result";
      result.type = "button";
      result.innerHTML = `<span>${formatPlayerName(player["PLAYER NAME"])}</span><small>${player.TEAM || "--"} · ${player.POS}</small>`;
      result.addEventListener("click", () => selectPlayerToRank(player));
      elements.playerSearchResults.append(result);
    });
  }
  elements.playerSearchResults.classList.remove("is-hidden");
}

function renderChoices() {
  elements.choices.replaceChildren();
  if (state.pending.length === 0) {
    elements.comparisonPanel.querySelector(".question").textContent = "You have ranked every available player.";
    return;
  }
  if (state.ranking.length === 0) state.ranking.push(state.pending.shift());
  const candidate = state.pending[0];
  const low = state.pendingIndexLow ?? 0;
  const high = state.pendingIndexHigh ?? state.ranking.length;
  const midpoint = Math.floor((low + high) / 2);
  const comparisonPlayer = state.ranking[midpoint] || state.ranking[state.ranking.length - 1];
  const definitions = statDefinitions(candidate, comparisonPlayer);
  const displayedKeys = new Set(loadDisplayedStats());
  elements.moreStatsButton.disabled = state.statsVisible >= definitions.length;
  elements.allStatsButton.disabled = state.statsVisible >= definitions.length;
  [candidate, comparisonPlayer].forEach((player, index, players) => {
    const button = document.createElement("button");
    button.className = "player-card";
    button.type = "button";
    const imageUrl = player.HEADSHOT?.trim() || "data/unknown_player.jpg";
    button.innerHTML = `<span class="player-name">${formatPlayerName(player["PLAYER NAME"])}</span><span class="player-meta">${player.TEAM || "--"} · ${player.POS}</span><img class="player-image" src="${imageUrl}" referrerpolicy="no-referrer" alt="" />${renderStatTable(player, players[index === 0 ? 1 : 0], definitions, index === 1, displayedKeys)}`;
    button.querySelector(".player-image").addEventListener("error", (event) => { event.currentTarget.src = "data/unknown_player.jpg"; });
    button.addEventListener("click", () => choose(player === candidate));
    elements.choices.append(button);
  });
}

function playerHasFantasyPoints(player) {
  return (number(player["AVG_FAN PTS"]) || 0) > 0 || (number(player["PPR_AVG_FAN PTS"]) || 0) > 0;
}

function statLabel(header) {
  const normalizedHeader = header.trim().toUpperCase();
  const labels = {
    "AVG_FAN PTS": "Average Fantasy Points Per Game",
    "PPR_AVG_FAN PTS": "Average Fantasy Points Per Game",
    "FAN PTS": "Fantasy Points",
    "PPR_FAN PTS": "Fantasy Points",
    "AVG_RK": "Overall Rank",
    "PPR_AVG_RK": "Overall Rank",
    "AVG_PASS_ATT": "Passing Attempts Per Game",
    "AVG_PASS_COMP": "Completions Per Game",
    "AVG_PASS_YDS": "Passing Yards Per Game",
    "AVG_PASS_TDS": "Passing Touchdowns Per Game",
    "AVG_RUSH_ATT": "Rushing Attempts Per Game",
    "AVG_RUSH_YDS": "Rushing Yards Per Game",
    "AVG_RUSH_TDS": "Rushing Touchdowns Per Game",
    "AVG_PASS_INT": "Interceptions Per Game",
    "AVG_REC": "Receptions Per Game",
    "AVG_REC_YDS": "Receiving Yards Per Game",
    "AVG_REC_TDS": "Receiving Touchdowns Per Game",
    "AVG_TGT": "Targets Per Game",
    "PTS_100_SNAP": "Points Per 100 Snaps",
    "PPR_PTS_100_SNAP": "Points Per 100 Snaps",
    "SECOND_HALF_PTS_100_SNAP": "Second-Half Points Per 100 Snaps",
    "SECOND_HALF_PPR_PTS_100_SNAP": "Second-Half Points Per 100 Snaps",
    "SECOND_HALF_SNAPS_PER_GAME": "Second-Half Snaps Per Game",
    "POS_RK": "Position Rank",
    "PPR_POS_RK": "Position Rank",
    "STANDARD_ADP": "Standard Average Draft Position",
    "PPR_ADP": "Average Draft Position",
    "TIERS": "Overall Expert Consensus Ranking Tier",
    "PPR_TIERS": "Overall Expert Consensus Ranking Tier",
    "POS_TIERS": "Position Expert Consensus Ranking Tier",
    "PPR_POS_TIERS": "Position Expert Consensus Ranking Tier",
    "BOOM": "Boom Rate",
    "PPR_BOOM": "Boom Rate",
    "BUST": "Bust Rate",
    "PPR_BUST": "Bust Rate",
    "STARTER": "Start Rate",
    "PPR_STARTER": "Start Rate",
    "DEPTH": "Depth Chart Position",
    "UTIL_PCT": "Utilization %",
    "TGT_SHARE": "Target Share",
    "CATCHABLE": "Catchable Passes",
    "YACON": "Yards After Contact",
    "FULL_SOS": "Full-Season SOS",
    "SEASON_SOS": "Season SOS",
    "PLAYOFF_SOS": "Playoff SOS",
  };
  if (labels[normalizedHeader]) return sentenceCase(labels[normalizedHeader]);
  const abbreviations = {
    ADP: "Average Draft Position",
    ATT: "Attempts",
    AVG: "Average",
    BLITZ: "Blitzes",
    COMP: "Completions",
    DEV: "Deviation",
    DROP: "Drops",
    FUMR: "Fumbles Recovered",
    INT: "Interceptions",
    PCT: "%",
    PTS: "Points",
    POS: "Position",
    PASS: "Passing",
    REC: "Receptions",
    RK: "Rank",
    RUSH: "Rushing",
    SACK: "Sacks",
    SOS: "Strength Of Schedule",
    STD: "Standard Deviation",
    TD: "Touchdown",
    TDS: "Touchdowns",
    TGT: "Targets",
    UTIL: "Utilization",
    XPA: "Extra Point Attempts",
    XPM: "Extra Points Made",
    YAC: "Yards After Catch",
    YACON: "Yards After Contact",
    YDS: "Yards",
    SNAP: "Snaps",
  };
  const words = normalizedHeader.replace(/^PPR_/, "").replace(/_/g, " ").split(" ");
  const label = words.map((word) => abbreviations[word] || word.charAt(0) + word.slice(1).toLowerCase()).join(" ");
  const displayLabel = normalizedHeader.startsWith("AVG_") ? `${label.replace(/^Average /, "")} Per Game` : label;
  return sentenceCase(displayLabel);
}

function statDescription(key) {
  const descriptions = {
    "AVG_FAN PTS": "Average fantasy points scored per game in the selected scoring format.",
    "PPR_AVG_FAN PTS": "Average fantasy points scored per game in the selected scoring format.",
    "AVG_RK": "Overall expert consensus ranking across all players. Lower is better.",
    "PPR_AVG_RK": "Overall expert consensus ranking across all players. Lower is better.",
    "POS_RK": "Expert consensus ranking among players at this position. Lower is better.",
    "PPR_POS_RK": "Expert consensus ranking among players at this position. Lower is better.",
    "STANDARD_ADP": "Average draft position in Standard leagues. Lower is earlier and generally better.",
    "PPR_ADP": "Average draft position in PPR leagues. Lower is earlier and generally better.",
    "PPR_ADP_ESPN": "Average draft position from ESPN PPR leagues. Lower is earlier and generally better.",
    "PPR_ADP_SLEEPER": "Average draft position from Sleeper PPR leagues. Lower is earlier and generally better.",
    "PPR_ADP_CBS": "Average draft position from CBS PPR leagues. Lower is earlier and generally better.",
    "TIERS": "Expert Consensus Ranking overall tier or group. Lower is better.",
    "PPR_TIERS": "Expert Consensus Ranking overall tier or group. Lower is better.",
    "POS_TIERS": "Expert Consensus Ranking tier or group among players at this position. Lower is better.",
    "PPR_POS_TIERS": "Expert Consensus Ranking tier or group among players at this position. Lower is better.",
    "BOOM": "Percentage of last-season games in which the player boomed or performed very well.",
    "PPR_BOOM": "Percentage of last-season games in which the player boomed or performed very well.",
    "BUST": "Percentage of last-season games in which the player busted or performed very poorly.",
    "PPR_BUST": "Percentage of last-season games in which the player busted or performed very poorly.",
    "STARTER": "Percentage of last-season games in which the player performed well enough to start.",
    "PPR_STARTER": "Percentage of last-season games in which the player performed well enough to start.",
    "DEPTH": "Depth-chart position. 1 is the starter, 2 is the backup, and so on.",
    "UTIL_PCT": "How often the player touched the ball on a given play.",
    "TGT_SHARE": "Percentage of the team\'s pass attempts directed to this player.",
    "CATCHABLE": "Number of passes thrown to the player that were catchable.",
    "YACON": "Yards gained after contact.",
    "FULL_SOS": "Strength of schedule for the full schedule. Lower is easier and generally better.",
    "SEASON_SOS": "Strength of schedule for the regular season. Lower is easier and generally better.",
    "PLAYOFF_SOS": "Strength of schedule for the fantasy playoffs. Lower is easier and generally better.",
  };
  return descriptions[key] || "";
}

function isExcludedForScoring(key) {
  const standardKeys = new Set(["AVG_RK", "AVG_FAN PTS", "STANDARD_ADP", "TIERS", "BOOM", "BUST", "STARTER", "POS_RK", "POS_AVG.", "POS_BEST", "POS_STD.DEV", "POS_TIERS", "POS_WORST"]);
  const pprKeys = new Set(["PPR_AVG_RK", "PPR_AVG_FAN PTS", "PPR_ADP", "PPR_TIERS", "PPR_BOOM", "PPR_BUST", "PPR_STARTER", "PPR_POS_RK", "PPR_POS_AVG.", "PPR_POS_BEST", "PPR_POS_STD.DEV", "PPR_POS_TIERS", "PPR_POS_WORST"]);
  if (standardKeys.has(key)) return state.scoring === "ppr";
  if (pprKeys.has(key) || key.startsWith("PPR_") || key.includes("_PPR_")) return state.scoring === "standard";
  const pprVariants = [`PPR_${key}`];
  if (key.includes("PTS_100_SNAP")) pprVariants.push(key.replace("PTS_100_SNAP", "PPR_PTS_100_SNAP"));
  if (state.scoring === "ppr" && pprVariants.some((variant) => state.headers.includes(variant))) return true;
  return false;
}

function statDefinitions(player, opponent) {
  const baseDefinitions = statDefinitionsBase(player, opponent);
  if (!player || !opponent) return baseDefinitions;
  const knownKeys = new Set(baseDefinitions.map((stat) => stat.key));
  const advancedDefinitions = state.headers
    .filter((key) => !knownKeys.has(key) && !["PLAYER NAME", "POS", "TEAM"].includes(key) && !isExcludedForScoring(key))
    .filter((key) => number(player[key]) !== null || number(opponent[key]) !== null)
    .map((key) => ({ label: statLabel(key), key }));
  return baseDefinitions.concat(advancedDefinitions);
}

function hasStatData(player, value) {
  return value !== null && (playerHasFantasyPoints(player) || value !== 0);
}

function renderStatTable(player, opponent, definitions, reverseColumns, displayedKeys) {
  const visibleDefinitions = definitions.filter((stat, index) => index < state.statsVisible || displayedKeys.has(stat.key));
  const rows = visibleDefinitions.map((stat) => {
    const playerIsAvailable = playerHasFantasyPoints(player);
    const opponentIsAvailable = playerHasFantasyPoints(opponent);
    const playerValue = number(player[stat.key]);
    const opponentValue = number(opponent[stat.key]);
    let result = "is-tied";
    if (hasStatData(player, playerValue) && hasStatData(opponent, opponentValue) && playerValue !== opponentValue) {
      const playerIsBetter = stat.lowerIsBetter ? playerValue < opponentValue : playerValue > opponentValue;
      result = playerIsBetter ? "is-better" : "is-worse";
    }
    const displayValue = !playerIsAvailable && (playerValue === null || playerValue === 0)
      ? "N/A"
      : playerValue === null ? "--" : playerValue;
    const description = statDescription(stat.key);
    const info = description ? `<span class="info-icon" tabindex="0" role="img" aria-label="${description}">i<span class="stat-tooltip">${description}</span></span>` : "";
    const statCell = `<th scope="row">${statLabel(stat.key)}${info}</th>`;
    const valueCell = `<td class="${result}">${displayValue}</td>`;
    return `<tr>${reverseColumns ? valueCell + statCell : statCell + valueCell}</tr>`;
  }).join("");
  return `<table class="stats-table${reverseColumns ? " is-reversed" : ""}"><tbody>${rows}</tbody></table>`;
}

function showStatsPicker() {
  const candidate = state.pending[0];
  const low = state.pendingIndexLow ?? 0;
  const high = state.pendingIndexHigh ?? state.ranking.length;
  const comparisonPlayer = state.ranking[Math.floor((low + high) / 2)] || state.ranking[state.ranking.length - 1];
  if (!candidate || !comparisonPlayer) return;
  const definitions = statDefinitions(candidate, comparisonPlayer);
  const selected = new Set(loadDisplayedStats());
  elements.statsPickerList.replaceChildren();
  definitions.forEach((stat) => {
    const label = document.createElement("label");
    label.className = "stat-option";
    label.innerHTML = `<input type="checkbox" value="${stat.key}"${selected.has(stat.key) ? " checked" : ""} /> <span>${statLabel(stat.key)}</span>`;
    elements.statsPickerList.append(label);
  });
  elements.statsPicker.classList.remove("is-hidden");
}

function hideStatsPicker() {
  elements.statsPicker.classList.add("is-hidden");
}

function removeCurrentPlayer(index) {
  const [player] = state.ranking.splice(index, 1);
  if (!player) return;
  state.pending.unshift(player);
  state.history = [];
  delete state.pendingIndexLow;
  delete state.pendingIndexHigh;
  render();
}

function removeSavedPlayer(position, index) {
  const data = savedPositionData(position);
  const [player] = data.ranking.splice(index, 1);
  if (!player) return;
  data.pending = [...(data.pending || []), player];
  data.history = [];
  savePositionData(position, data);
  renderAllRankings();
}

function moveSavedPlayer(position, index, direction) {
  const data = savedPositionData(position);
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= data.ranking.length) return;
  [data.ranking[index], data.ranking[targetIndex]] = [data.ranking[targetIndex], data.ranking[index]];
  savePositionData(position, data);
  renderAllRankings();
}

function skip() {
  if (state.pending.length < 2) return;
  state.pending.push(state.pending.shift());
  delete state.pendingIndexLow;
  delete state.pendingIndexHigh;
  render();
}

function showSetup() {
  elements.rankingView.classList.add("is-hidden");
  elements.allRankingsPanel.classList.add("is-hidden");
  elements.setup.classList.remove("is-hidden");
  elements.positionsButton.classList.add("is-hidden");
}

function choose(candidateWins) {
  const candidate = state.pending[0];
  const low = state.pendingIndexLow ?? 0;
  const high = state.pendingIndexHigh ?? state.ranking.length;
  const midpoint = Math.floor((low + high) / 2);
  const nextLow = candidateWins ? low : midpoint + 1;
  const nextHigh = candidateWins ? midpoint : high;
  if (nextLow < nextHigh) {
    state.pendingIndexLow = nextLow;
    state.pendingIndexHigh = nextHigh;
    render();
    return;
  }
  const insertAt = candidateWins ? nextLow : nextHigh;
  state.history.push({ ranking: [...state.ranking], pending: [...state.pending], low, high });
  state.ranking.splice(insertAt, 0, candidate);
  state.pending.shift();
  delete state.pendingIndexLow;
  delete state.pendingIndexHigh;
  render();
}

function undo() {
  const previous = state.history.pop();
  if (!previous) return;
  state.ranking = previous.ranking;
  state.pending = previous.pending;
  state.pendingIndexLow = previous.low;
  state.pendingIndexHigh = previous.high;
  render();
}

function renderList() {
  elements.rankingList.replaceChildren();
  const rankedNames = new Set(state.ranking.map((player) => player["PLAYER NAME"]));
  const unranked = filteredPlayers()
    .filter((player) => !rankedNames.has(player["PLAYER NAME"]))
    .sort((left, right) => number(left[positionRankKey(left)]) - number(right[positionRankKey(right)]));
  const players = state.showUnranked ? state.ranking.concat(unranked) : state.ranking;
  players.forEach((player) => {
    const index = state.ranking.findIndex((rankedPlayer) => rankedPlayer["PLAYER NAME"] === player["PLAYER NAME"]);
    const isRanked = rankedNames.has(player["PLAYER NAME"]);
    const item = document.createElement("li");
    item.classList.toggle("is-ranked", isRanked && state.showUnranked);
    item.innerHTML = `<div class="rank-entry"><span><span class="rank-name">${formatPlayerName(player["PLAYER NAME"])}</span><span class="rank-meta">${player.TEAM || "--"} · ${player.POS}</span></span>${isRanked ? '<button class="row-action" type="button" title="Remove from ranking">Remove</button>' : ""}</div>`;
    if (isRanked) item.querySelector(".row-action").addEventListener("click", () => removeCurrentPlayer(index));
    elements.rankingList.append(item);
  });
}

function renderAllRankings() {
  elements.allRankingsLabel.textContent = `${state.scoring.toUpperCase()} rankings`;
  elements.allRankingsGrid.replaceChildren();
  elements.resetAllButton.textContent = "Reset All Rankings";
  elements.showAllUnrankedButton.textContent = state.showUnranked ? "Hide unranked players" : "Show unranked players";
  elements.allRankingKey.classList.toggle("is-hidden", !state.showUnranked);
  elements.positionsButton.classList.remove("is-hidden");
  ["QB", "RB", "WR", "TE"].forEach((position) => {
    const column = document.createElement("section");
    column.className = "ranking-column";
    const ranking = savedRanking(position);
    const rankedNames = new Set(ranking.map((player) => player["PLAYER NAME"]));
    const unranked = state.players
      .filter((player) => player.POS === position && number(player[rankKey(player)]) !== null && !rankedNames.has(player["PLAYER NAME"]))
      .sort((left, right) => number(left[positionRankKey(left)]) - number(right[positionRankKey(right)]));
    const players = state.showUnranked ? ranking.concat(unranked) : ranking;
    column.innerHTML = `<h3>${position} <span class="rank-count">(${ranking.length})</span></h3><ol class="ranking-list"></ol>`;
    const list = column.querySelector(".ranking-list");
    if (!players.length) {
      const empty = document.createElement("li");
      empty.textContent = "Not ranked";
      list.append(empty);
    } else {
        players.forEach((player) => {
        const index = ranking.findIndex((rankedPlayer) => rankedPlayer["PLAYER NAME"] === player["PLAYER NAME"]);
        const isRanked = rankedNames.has(player["PLAYER NAME"]);
        const item = document.createElement("li");
        item.classList.toggle("is-ranked", isRanked && state.showUnranked);
        item.innerHTML = `<div class="rank-entry"><span><span class="rank-name">${formatPlayerName(player["PLAYER NAME"])}</span><span class="rank-meta">${player.TEAM || "--"}</span></span>${isRanked ? '<span class="row-actions"><button class="row-action" type="button" title="Move up">Up</button><button class="row-action" type="button" title="Move down">Down</button><button class="row-action" type="button" title="Remove from ranking">Remove</button></span>' : ""}</div>`;
        if (isRanked) {
          item.querySelector(".row-action").disabled = index === 0;
          item.querySelectorAll(".row-action")[1].disabled = index === ranking.length - 1;
          item.querySelector(".row-action").addEventListener("click", () => moveSavedPlayer(position, index, -1));
          item.querySelectorAll(".row-action")[1].addEventListener("click", () => moveSavedPlayer(position, index, 1));
          item.querySelectorAll(".row-action")[2].addEventListener("click", () => removeSavedPlayer(position, index));
        }
        list.append(item);
      });
    }
    elements.allRankingsGrid.append(column);
  });
}

function showAllRankings() {
  elements.positionsButton.classList.remove("is-hidden");
  elements.setup.classList.add("is-hidden");
  elements.allRankingsPanel.classList.remove("is-hidden");
  renderAllRankings();
}

function showPositions() {
  elements.allRankingsPanel.classList.add("is-hidden");
  elements.setup.classList.remove("is-hidden");
  elements.positionsButton.classList.add("is-hidden");
}

document.querySelectorAll("[data-scoring]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("[data-scoring]").forEach((item) => item.classList.remove("is-selected"));
  button.classList.add("is-selected");
  state.scoring = button.dataset.scoring;
}));
document.querySelectorAll("[data-position]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("[data-position]").forEach((item) => item.classList.remove("is-selected"));
  button.classList.add("is-selected");
  state.position = button.dataset.position;
}));
elements.themeSelect.addEventListener("change", () => {
  state.theme = elements.themeSelect.value;
  applyAppearance();
});
document.querySelector("#start-button").addEventListener("click", startRanking);
document.querySelector("#displayed-stats-button").addEventListener("click", showStatsPicker);
document.querySelector("#close-stats-picker-button").addEventListener("click", hideStatsPicker);
document.querySelector("#save-displayed-stats-button").addEventListener("click", () => {
  const selected = [...elements.statsPickerList.querySelectorAll("input:checked")].map((input) => input.value);
  saveDisplayedStats(selected);
  hideStatsPicker();
  render();
});
document.querySelector("#more-stats-button").addEventListener("click", () => {
  state.statsVisible += 6;
  render();
});
document.querySelector("#all-stats-button").addEventListener("click", () => {
  state.statsVisible = Number.MAX_SAFE_INTEGER;
  render();
});
document.querySelector("#all-rankings-button").addEventListener("click", showAllRankings);
document.querySelector("#back-to-positions-button").addEventListener("click", showPositions);
document.querySelector("#undo-button").addEventListener("click", undo);
document.querySelector("#skip-button").addEventListener("click", skip);
document.querySelector("#positions-button").addEventListener("click", showSetup);
elements.resetPositionButton.addEventListener("click", () => {
  localStorage.removeItem(storageKey());
  state.ranking = [];
  state.pending = [];
  state.history = [];
  showSetup();
});
elements.resetAllButton.addEventListener("click", () => {
  ["QB", "RB", "WR", "TE"].forEach((position) => localStorage.removeItem(`fantasy-ranker:${state.scoring}:${position}`));
  renderAllRankings();
});
elements.showPositionUnrankedButton.addEventListener("click", () => {
  state.showUnranked = !state.showUnranked;
  render();
});
elements.showAllUnrankedButton.addEventListener("click", () => {
  state.showUnranked = !state.showUnranked;
  renderAllRankings();
});
document.querySelector("#show-ranking-button").addEventListener("click", () => {
  const showingList = !elements.rankingsPanel.classList.contains("is-hidden");
  elements.comparisonPanel.classList.toggle("is-hidden", !showingList);
  elements.rankingsPanel.classList.toggle("is-hidden", showingList);
  document.querySelector("#show-ranking-button").textContent = showingList ? "View Rankings" : "Compare Players";
});
elements.playerSearchInput.addEventListener("input", renderSearchResults);
elements.exportPositionButton.addEventListener("click", () => openExportDialog("position"));
elements.exportAllButton.addEventListener("click", () => openExportDialog("all"));
elements.exportForm.addEventListener("submit", (event) => {
  if (event.submitter?.value === "export") downloadCsv();
});
elements.importRankingsButton.addEventListener("click", () => elements.importRankingsInput.click());
elements.importRankingsInput.addEventListener("change", handleImport);
document.addEventListener("click", (event) => {
  if (elements.importStatus.dataset.status !== "success" || !event.target.closest("button")) return;
  elements.importStatus.textContent = "";
  delete elements.importStatus.dataset.status;
}, true);

Promise.all([
  fetch(`data/master_sheet.csv?updated=${Date.now()}`, { cache: "no-store" }).then((response) => response.text()),
  fetch(`data/player_headshots.csv?updated=${Date.now()}`, { cache: "no-store" })
    .then((response) => response.ok ? response.text() : "")
    .catch(() => ""),
])
  .then(([csv, headshotsCsv]) => {
    state.players = parsePlayers(csv);
    const headshots = parseHeadshots(headshotsCsv);
    state.players.forEach((player) => {
      player.HEADSHOT = headshots.get(headshotKey(player)) || player.HEADSHOT || "";
    });
    elements.loadStatus.textContent = `${state.players.length} players ready.`;
  })
  .catch(() => { elements.loadStatus.textContent = "Could not load player data. Run the app through a local web server."; });