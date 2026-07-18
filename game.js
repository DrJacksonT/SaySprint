export const CATEGORIES = ["people", "world", "things", "nature", "actions", "wild"];

export const CATEGORY_META = {
  people: { label: "People", color: "#d9c7e5" },
  world: { label: "World", color: "#c8e1ec" },
  things: { label: "Things", color: "#f8e29b" },
  nature: { label: "Nature", color: "#dce9b7" },
  actions: { label: "Actions", color: "#f1c3bf" },
  wild: { label: "Wild", color: "#f8c5b4" },
};

export const TEAM_COLORS = ["#1e6a4c", "#f2643d"];

export function cleanName(value, fallback = "Player") {
  const cleaned = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18);
  return cleaned || fallback;
}

export function cleanRoomCode(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}

export function createRoomCode(random = Math.random) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 4 }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
}

export function categoryAt(position) {
  return CATEGORIES[Math.max(0, Number(position) || 0) % CATEGORIES.length];
}

export function createInitialState({ roomCode, hostId, hostName }) {
  return {
    version: 1,
    roomCode,
    hostId,
    phase: "lobby",
    settings: { roundSeconds: 45, targetScore: 30 },
    players: [{ id: hostId, name: cleanName(hostName), team: 0, connected: true }],
    teams: [
      { id: 0, name: "Clever Clogs", color: TEAM_COLORS[0], score: 0, describerIndex: 0 },
      { id: 1, name: "Fast Talkers", color: TEAM_COLORS[1], score: 0, describerIndex: 0 },
    ],
    turnTeam: 0,
    turnNumber: 0,
    round: null,
    winner: null,
    history: [],
    revision: 0,
  };
}

export function addPlayer(state, { id, name }) {
  const existing = state.players.find((player) => player.id === id);
  if (existing) {
    existing.connected = true;
    existing.name = cleanName(name, existing.name);
    return state;
  }

  const teamCounts = state.teams.map((team) => state.players.filter((player) => player.team === team.id).length);
  const team = teamCounts[0] <= teamCounts[1] ? 0 : 1;
  state.players.push({ id, name: cleanName(name), team, connected: true });
  return state;
}

export function setPlayerConnection(state, playerId, connected) {
  const player = state.players.find((item) => item.id === playerId);
  if (player) player.connected = Boolean(connected);
  return state;
}

export function removePlayer(state, playerId) {
  state.players = state.players.filter((player) => player.id !== playerId);
  return state;
}

export function teamPlayers(state, teamId, connectedOnly = false) {
  return state.players.filter((player) => player.team === teamId && (!connectedOnly || player.connected));
}

export function currentDescriber(state) {
  const players = teamPlayers(state, state.turnTeam, true);
  if (!players.length) return null;
  const index = state.teams[state.turnTeam].describerIndex % players.length;
  return players[index];
}

export function canStartGame(state) {
  return state.teams.every((team) => teamPlayers(state, team.id, true).length > 0) && state.players.filter((player) => player.connected).length >= 2;
}

export function updateSetting(state, key, value) {
  const allowed = {
    roundSeconds: [30, 45, 60],
    targetScore: [20, 30, 40],
  };
  const numericValue = Number(value);
  if (allowed[key]?.includes(numericValue)) state.settings[key] = numericValue;
  return state;
}

export function beginGame(state) {
  if (!canStartGame(state)) return state;
  state.phase = "ready";
  state.turnTeam = 0;
  state.turnNumber = 0;
  state.round = null;
  state.winner = null;
  state.history = [];
  state.teams.forEach((team) => {
    team.score = 0;
    team.describerIndex = 0;
  });
  return state;
}

export function beginRound(state, word, now = Date.now()) {
  if (state.phase !== "ready" || !currentDescriber(state)) return state;
  state.phase = "round";
  state.round = {
    category: categoryAt(state.teams[state.turnTeam].score),
    word,
    correct: 0,
    skipped: 0,
    seen: [word],
    startedAt: now,
    endsAt: now + state.settings.roundSeconds * 1000,
  };
  return state;
}

export function scoreWord(state, result, nextWord) {
  if (state.phase !== "round" || !state.round) return state;
  if (result === "correct") state.round.correct += 1;
  if (result === "skip") state.round.skipped += 1;
  if (nextWord) {
    state.round.word = nextWord;
    state.round.seen.push(nextWord);
  }
  return state;
}

export function endRound(state) {
  if (state.phase !== "round" || !state.round) return state;
  state.phase = "result";
  state.round.endedAt = Date.now();
  return state;
}

export function adjustRoundScore(state, delta) {
  if (state.phase !== "result" || !state.round) return state;
  state.round.correct = Math.max(0, state.round.correct + Number(delta || 0));
  return state;
}

export function confirmRound(state) {
  if (state.phase !== "result" || !state.round) return state;
  const team = state.teams[state.turnTeam];
  team.score = Math.min(state.settings.targetScore, team.score + state.round.correct);
  state.history.unshift({
    teamId: team.id,
    correct: state.round.correct,
    skipped: state.round.skipped,
    category: state.round.category,
  });
  state.history = state.history.slice(0, 12);

  if (team.score >= state.settings.targetScore) {
    state.phase = "winner";
    state.winner = team.id;
    return state;
  }

  team.describerIndex += 1;
  state.turnTeam = (state.turnTeam + 1) % state.teams.length;
  state.turnNumber += 1;
  state.round = null;
  state.phase = "ready";
  return state;
}

export function restartGame(state) {
  state.teams.forEach((team) => {
    team.score = 0;
    team.describerIndex = 0;
  });
  state.turnTeam = 0;
  state.turnNumber = 0;
  state.round = null;
  state.winner = null;
  state.history = [];
  state.phase = "ready";
  return state;
}

export function returnToLobby(state) {
  restartGame(state);
  state.phase = "lobby";
  return state;
}

export function copyState(state) {
  return JSON.parse(JSON.stringify(state));
}
