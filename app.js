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
};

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

function rankKey() { return state.scoring === "ppr" ? "PPR_AVG_RK" : "AVG_RK"; }
function number(value) { const parsed = Number.parseFloat(value); return Number.isFinite(parsed) ? parsed : null; }
function statDefinitionsBase() {
  const common = [
    { label: "Overall rank", key: rankKey(), lowerIsBetter: true },
    { label: "Position rank", key: state.scoring === "ppr" ? "PPR_POS_RK" : "POS_RK", lowerIsBetter: true },
    { label: "Overall tier", key: state.scoring === "ppr" ? "PPR_TIERS" : "TIERS", lowerIsBetter: true },
    { label: "Position tier", key: state.scoring === "ppr" ? "PPR_POS_TIERS" : "POS_TIERS", lowerIsBetter: true },
    { label: "Average Fantasy Points Per Game", key: state.scoring === "ppr" ? "PPR_AVG_FAN PTS" : "AVG_FAN PTS" },
    { label: "Average Draft Position", key: state.scoring === "ppr" ? "PPR_ADP" : "STANDARD_ADP", lowerIsBetter: true },
    { label: "Boom Rate", key: state.scoring === "ppr" ? "PPR_BOOM" : "BOOM" },
    { label: "Bust Rate", key: state.scoring === "ppr" ? "PPR_BUST" : "BUST", lowerIsBetter: true },
    { label: "Start Rate", key: state.scoring === "ppr" ? "PPR_STARTER" : "STARTER" },
  ];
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
  return state.players.filter((player) => player.POS === state.position && number(player[rankKey()]) !== null)
    .sort((left, right) => number(left[rankKey()]) - number(right[rankKey()]));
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

function save() {
  localStorage.setItem(storageKey(), JSON.stringify({ ranking: state.ranking, pending: state.pending, history: state.history }));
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
  renderList();
  save();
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
    button.innerHTML = `<span class="player-name">${player["PLAYER NAME"]}</span><span class="player-meta">${player.TEAM || "--"} · ${player.POS}</span><img class="player-image" src="data/unknown_player.jpg" alt="" />${renderStatTable(player, players[index === 0 ? 1 : 0], definitions, index === 1, displayedKeys)}`;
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
  if (labels[normalizedHeader]) return labels[normalizedHeader];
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
  return normalizedHeader.startsWith("AVG_") ? `${label.replace(/^Average /, "")} Per Game` : label;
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
  const baseDefinitions = statDefinitionsBase();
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

function skip() {
  if (state.pending.length < 2) return;
  state.pending.push(state.pending.shift());
  delete state.pendingIndexLow;
  delete state.pendingIndexHigh;
  render();
}

function showSetup() {
  elements.rankingView.classList.add("is-hidden");
  elements.setup.classList.remove("is-hidden");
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
  state.ranking.forEach((player) => {
    const item = document.createElement("li");
    item.innerHTML = `<span class="rank-name">${player["PLAYER NAME"]}</span><span class="rank-meta">${player.TEAM || "--"} · ${player.POS}</span>`;
    elements.rankingList.append(item);
  });
}

function renderAllRankings() {
  elements.allRankingsLabel.textContent = `${state.scoring.toUpperCase()} rankings`;
  elements.allRankingsGrid.replaceChildren();
  ["QB", "RB", "WR", "TE"].forEach((position) => {
    const column = document.createElement("section");
    column.className = "ranking-column";
    const ranking = savedRanking(position);
    column.innerHTML = `<h3>${position} <span class="rank-count">(${ranking.length})</span></h3><ol class="ranking-list"></ol>`;
    const list = column.querySelector(".ranking-list");
    if (!ranking.length) {
      const empty = document.createElement("li");
      empty.textContent = "Not ranked";
      list.append(empty);
    } else {
      ranking.forEach((player) => {
        const item = document.createElement("li");
        item.innerHTML = `<span class="rank-name">${player["PLAYER NAME"]}</span><span class="rank-meta">${player.TEAM || "--"}</span>`;
        list.append(item);
      });
    }
    elements.allRankingsGrid.append(column);
  });
}

function showAllRankings() {
  elements.setup.classList.add("is-hidden");
  elements.allRankingsPanel.classList.remove("is-hidden");
  renderAllRankings();
}

function showPositions() {
  elements.allRankingsPanel.classList.add("is-hidden");
  elements.setup.classList.remove("is-hidden");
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
document.querySelector("#reset-button").addEventListener("click", () => {
  localStorage.removeItem(storageKey());
  state.ranking = [];
  state.pending = [];
  state.history = [];
  showSetup();
});
document.querySelector("#show-ranking-button").addEventListener("click", () => {
  elements.comparisonPanel.classList.add("is-hidden");
  elements.rankingsPanel.classList.remove("is-hidden");
});
document.querySelector("#back-to-comparison-button").addEventListener("click", () => {
  elements.rankingsPanel.classList.add("is-hidden");
  elements.comparisonPanel.classList.remove("is-hidden");
});

fetch("data/master_sheet.csv")
  .then((response) => response.text())
  .then((csv) => {
    state.players = parsePlayers(csv);
    elements.loadStatus.textContent = `${state.players.length} players ready.`;
  })
  .catch(() => { elements.loadStatus.textContent = "Could not load player data. Run the app through a local web server."; });