import {
  CATEGORY_META,
  CATEGORIES,
  addPlayer,
  adjustRoundScore,
  beginGame,
  beginRound,
  canStartGame,
  categoryAt,
  cleanName,
  cleanRoomCode,
  confirmRound,
  copyState,
  createInitialState,
  createRoomCode,
  currentDescriber,
  endRound,
  removePlayer,
  restartGame,
  returnToLobby,
  scoreWord,
  teamPlayers,
  updateSetting,
} from "./game.js";
import { randomWord } from "./words.js";

const $ = (selector) => document.querySelector(selector);
const views = { home: $("#homeView"), lobby: $("#lobbyView"), game: $("#gameView") };

const elements = {
  playerName: $("#playerName"),
  roomCodeInput: $("#roomCodeInput"),
  homeError: $("#homeError"),
  connectionPill: $("#connectionPill"),
  roomCode: $("#copyRoomCode"),
  teamGrid: $("#teamGrid"),
  hostSettings: $("#hostSettings"),
  startGame: $("#startGameButton"),
  lobbyHint: $("#lobbyHint"),
  gameRoomCode: $("#gameRoomCode"),
  turnBadge: $("#turnBadge"),
  scoreRail: $("#scoreRail"),
  boardProgress: $("#boardProgress"),
  boardTrack: $("#boardTrack"),
  turnPanel: $("#turnPanel"),
  toast: $("#toast"),
};

let peer = null;
let hostConnection = null;
let connections = new Map();
let state = null;
let myId = null;
let isHost = false;
let muted = localStorage.getItem("saysprint-muted") === "true";
let toastTimer = null;
let hostTimer = null;
let uiTimer = null;
let wakeLock = null;
let lastPhase = null;

function showView(name) {
  Object.entries(views).forEach(([key, view]) => { view.hidden = key !== name; });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setError(message = "") {
  elements.homeError.textContent = message;
}

function setConnection(label = "", visible = false) {
  elements.connectionPill.textContent = label;
  elements.connectionPill.hidden = !visible;
}

function toast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[character]);
}

function saveName() {
  const name = cleanName(elements.playerName.value, "");
  if (!name) {
    setError("Add your name first.");
    elements.playerName.focus();
    return null;
  }
  localStorage.setItem("saysprint-name", name);
  return name;
}

function roomPeerId(code) {
  return `saysprint-${cleanRoomCode(code).toLowerCase()}`;
}

function closeNetwork() {
  clearInterval(hostTimer);
  clearInterval(uiTimer);
  hostTimer = null;
  uiTimer = null;
  connections.forEach((connection) => connection.close());
  connections.clear();
  hostConnection?.close();
  hostConnection = null;
  peer?.destroy();
  peer = null;
  state = null;
  myId = null;
  isHost = false;
  lastPhase = null;
  setConnection();
  releaseWakeLock();
}

function createRoom(attempt = 0) {
  const name = saveName();
  if (!name) return;
  if (!window.Peer) {
    setError("The room service could not load. Check your connection and try again.");
    return;
  }

  setError();
  setConnection("Connecting…", true);
  $("#createRoomButton").disabled = true;
  const code = createRoomCode();
  peer = new window.Peer(roomPeerId(code));
  isHost = true;

  peer.on("open", (id) => {
    myId = id;
    state = createInitialState({ roomCode: code, hostId: id, hostName: name });
    setConnection();
    setupHost();
    showView("lobby");
    render();
    updateInviteUrl(code);
    startTimers();
  });

  peer.on("error", (error) => {
    if (error.type === "unavailable-id" && attempt < 4) {
      peer.destroy();
      peer = null;
      createRoom(attempt + 1);
      return;
    }
    $("#createRoomButton").disabled = false;
    setConnection();
    setError(friendlyPeerError(error));
  });
}

function joinRoom() {
  const name = saveName();
  if (!name) return;
  const code = cleanRoomCode(elements.roomCodeInput.value);
  elements.roomCodeInput.value = code;
  if (code.length !== 4) {
    setError("Enter the four-letter room code.");
    elements.roomCodeInput.focus();
    return;
  }
  if (!window.Peer) {
    setError("The room service could not load. Check your connection and try again.");
    return;
  }

  setError();
  setConnection("Joining…", true);
  $("#joinRoomButton").disabled = true;
  isHost = false;
  peer = new window.Peer();

  peer.on("open", (id) => {
    myId = id;
    hostConnection = peer.connect(roomPeerId(code), { reliable: true, metadata: { name } });
    hostConnection.on("open", () => {
      hostConnection.send({ type: "join", name });
      updateInviteUrl(code);
    });
    hostConnection.on("data", handleHostMessage);
    hostConnection.on("close", () => setConnection("Host disconnected", true));
    hostConnection.on("error", () => setConnection("Connection lost", true));
    setTimeout(() => {
      if (!state && hostConnection && !hostConnection.open) {
        setConnection();
        setError("That room was not found. Check the code and try again.");
        $("#joinRoomButton").disabled = false;
        closeNetwork();
      }
    }, 8000);
  });

  peer.on("disconnected", () => setConnection("Reconnecting…", true));
  peer.on("error", (error) => {
    setConnection();
    setError(friendlyPeerError(error));
    $("#joinRoomButton").disabled = false;
  });
}

function friendlyPeerError(error) {
  if (["peer-unavailable", "unavailable-id"].includes(error?.type)) return "That room is not available. Check the code and try again.";
  if (error?.type === "network") return "Could not reach the room service. Check your internet connection.";
  return "Something went wrong while opening the room. Please try again.";
}

function setupHost() {
  peer.on("connection", (connection) => {
    connections.set(connection.peer, connection);
    connection.on("open", () => {
      connection.send({ type: "state", state: copyState(state) });
    });
    connection.on("data", (message) => handleGuestMessage(connection.peer, message));
    connection.on("close", () => {
      connections.delete(connection.peer);
      const player = state?.players.find((item) => item.id === connection.peer);
      if (player && state.phase === "lobby") removePlayer(state, connection.peer);
      else if (player) player.connected = false;
      commit();
    });
  });
}

function handleHostMessage(message) {
  if (message?.type !== "state" || !message.state) return;
  const previousPhase = state?.phase;
  state = message.state;
  setConnection();
  $("#joinRoomButton").disabled = false;
  showView(state.phase === "lobby" ? "lobby" : "game");
  render(previousPhase);
  if (!uiTimer) startTimers();
}

function handleGuestMessage(senderId, message) {
  if (!message || typeof message !== "object") return;
  if (message.type === "join") {
    if (state.phase !== "lobby" && !state.players.some((player) => player.id === senderId)) {
      connections.get(senderId)?.send({ type: "state", state: copyState(state) });
      return;
    }
    addPlayer(state, { id: senderId, name: message.name });
    commit();
    return;
  }
  if (message.type === "action") handleAction(senderId, message.action, message.payload);
}

function sendAction(action, payload = {}) {
  if (isHost) handleAction(myId, action, payload);
  else if (hostConnection?.open) hostConnection.send({ type: "action", action, payload });
  else toast("You’re not connected to the room");
}

function handleAction(senderId, action, payload = {}) {
  if (!isHost || !state) return;
  const sender = state.players.find((player) => player.id === senderId);
  const senderIsHost = senderId === state.hostId;
  const describer = currentDescriber(state);

  switch (action) {
    case "joinTeam":
      if (state.phase === "lobby" && sender && [0, 1].includes(Number(payload.teamId))) sender.team = Number(payload.teamId);
      break;
    case "renameTeam":
      if (state.phase === "lobby" && senderIsHost && [0, 1].includes(Number(payload.teamId))) {
        state.teams[Number(payload.teamId)].name = cleanName(payload.name, `Team ${Number(payload.teamId) + 1}`);
      }
      break;
    case "setting":
      if (state.phase === "lobby" && senderIsHost) updateSetting(state, payload.key, payload.value);
      break;
    case "startGame":
      if (state.phase === "lobby" && senderIsHost) beginGame(state);
      break;
    case "startRound":
      if (state.phase === "ready" && describer?.id === senderId) {
        const category = categoryAt(state.teams[state.turnTeam].score);
        beginRound(state, randomWord(category));
      }
      break;
    case "word":
      if (state.phase === "round" && describer?.id === senderId && ["correct", "skip"].includes(payload.result)) {
        scoreWord(state, payload.result, randomWord(state.round.category, state.round.seen));
        playTone(payload.result === "correct" ? "correct" : "skip");
      }
      break;
    case "adjustScore":
      if (state.phase === "result" && (senderIsHost || describer?.id === senderId)) adjustRoundScore(state, Math.sign(Number(payload.delta)));
      break;
    case "confirmRound":
      if (state.phase === "result" && (senderIsHost || describer?.id === senderId)) confirmRound(state);
      break;
    case "restart":
      if (senderIsHost) restartGame(state);
      break;
    case "endGame":
      if (senderIsHost) returnToLobby(state);
      break;
    default:
      return;
  }
  commit();
}

function commit() {
  if (!state) return;
  state.revision += 1;
  if (isHost) {
    const packet = { type: "state", state: copyState(state) };
    connections.forEach((connection) => { if (connection.open) connection.send(packet); });
    localStorage.setItem(`saysprint-room-${state.roomCode}`, JSON.stringify(state));
  }
  showView(state.phase === "lobby" ? "lobby" : "game");
  render();
}

function render(previousPhase = lastPhase) {
  if (!state) return;
  renderLobby();
  renderGame();
  document.querySelectorAll(".host-only").forEach((element) => { element.hidden = !isHost; });

  if (previousPhase === "round" && state.phase === "result") {
    playTone("end");
    navigator.vibrate?.([100, 60, 100]);
    releaseWakeLock();
  }
  if (previousPhase !== "round" && state.phase === "round") requestWakeLock();
  if (previousPhase !== "winner" && state.phase === "winner") playTone("win");
  lastPhase = state.phase;
}

function renderLobby() {
  elements.roomCode.textContent = state.roomCode;
  elements.teamGrid.innerHTML = state.teams.map((team) => {
    const players = teamPlayers(state, team.id);
    return `
      <article class="team-card card" data-team="${team.id}">
        <div class="team-title-row">
          <input class="team-name-input" data-team-name="${team.id}" value="${escapeHtml(team.name)}" maxlength="18" ${isHost ? "" : "disabled"} aria-label="Team ${team.id + 1} name" />
          <span class="team-count">${players.length} ${players.length === 1 ? "player" : "players"}</span>
        </div>
        <div class="player-list">
          ${players.map((player) => `<span class="player-chip ${player.id === myId ? "is-you" : ""}"><i class="player-dot" style="background:${player.connected ? "#34a26d" : "#aaa"}"></i>${escapeHtml(player.name)}${player.id === state.hostId ? " · host" : ""}</span>`).join("") || `<span class="player-chip">Nobody yet</span>`}
        </div>
        <button class="button button-secondary join-team-button" data-join-team="${team.id}" type="button" ${state.players.find((player) => player.id === myId)?.team === team.id ? "disabled" : ""}>
          ${state.players.find((player) => player.id === myId)?.team === team.id ? "You’re on this team" : "Join this team"}
        </button>
      </article>`;
  }).join("");

  elements.hostSettings.hidden = !isHost;
  elements.hostSettings.querySelectorAll(".segmented button").forEach((button) => {
    const key = button.closest(".segmented").dataset.setting;
    button.classList.toggle("active", Number(button.dataset.value) === state.settings[key]);
  });
  elements.startGame.hidden = !isHost;
  elements.startGame.disabled = !canStartGame(state);
  elements.lobbyHint.textContent = isHost
    ? (canStartGame(state) ? "Everyone’s ready." : "Each team needs at least one player.")
    : "Pick your team while the host gets things ready.";
}

function renderGame() {
  elements.gameRoomCode.textContent = state.roomCode;
  const activeTeam = state.teams[state.turnTeam];
  elements.turnBadge.textContent = state.phase === "winner"
    ? `${state.teams[state.winner].name} win!`
    : `${activeTeam.name}’s turn`;

  elements.scoreRail.innerHTML = state.teams.map((team) => `
    <div class="score-card ${team.id === state.turnTeam && state.phase !== "winner" ? "active" : ""}" style="--team-color:${team.color}">
      <span class="score-card-name"><i class="score-dot"></i>${escapeHtml(team.name)}</span>
      <strong class="score-number">${team.score}</strong>
    </div>`).join("");

  elements.boardProgress.textContent = `First to ${state.settings.targetScore}`;
  const positions = Array.from({ length: state.settings.targetScore + 1 }, (_, index) => index);
  elements.boardTrack.innerHTML = positions.map((position) => {
    const pawns = state.teams.filter((team) => team.score === position).map((team) => `<i class="pawn" style="--team-color:${team.color}" title="${escapeHtml(team.name)}"></i>`).join("");
    const category = categoryAt(position);
    const specialClass = position === 0 ? "start" : position === state.settings.targetScore ? "finish" : "";
    const label = position === 0 ? "Go" : position === state.settings.targetScore ? "Win" : position;
    return `<div class="space ${specialClass}" style="--space-color:${CATEGORY_META[category].color}" title="${CATEGORY_META[category].label} · space ${position}"><span>${label}</span><span class="pawns">${pawns}</span></div>`;
  }).join("");

  renderTurnPanel();
}

function renderTurnPanel() {
  const team = state.teams[state.turnTeam];
  const describer = currentDescriber(state);
  const isDescriber = describer?.id === myId;
  const category = state.round?.category ?? categoryAt(team.score);
  const categoryMeta = CATEGORY_META[category];

  if (state.phase === "ready") {
    elements.turnPanel.innerHTML = `
      <div class="pre-turn" style="--category-color:${categoryMeta.color}">
        <span class="category-lozenge">${categoryMeta.label}</span>
        <h2>${isDescriber ? "You’re describing" : `${escapeHtml(describer?.name ?? "A player")} is describing`}</h2>
        <p>${isDescriber ? "Keep the word secret. When your team is ready, start the clock." : `Pass the phone to ${escapeHtml(describer?.name ?? "the describer")} and get ready to guess.`}</p>
        ${isDescriber ? `<button class="button button-primary" data-action="start-round" type="button">Start ${state.settings.roundSeconds}-second round <span>→</span></button>` : `<div class="waiting-illustration" aria-hidden="true">⏳</div>`}
      </div>`;
    return;
  }

  if (state.phase === "round") {
    const remaining = secondsRemaining();
    const circle = 2 * Math.PI * 44;
    const offset = circle * (1 - remaining / state.settings.roundSeconds);
    elements.turnPanel.innerHTML = `
      <div class="round-layout">
        <div class="timer-wrap" aria-label="${remaining} seconds remaining">
          <svg class="timer-ring" viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="44"></circle><circle class="progress" cx="50" cy="50" r="44" stroke-dasharray="${circle}" stroke-dashoffset="${offset}"></circle></svg>
          <span class="timer-number" data-timer-number>${remaining}</span>
        </div>
        <div class="word-area" style="--category-color:${categoryMeta.color}">
          <span class="round-category">${categoryMeta.label}</span>
          ${isDescriber ? `<h2>${escapeHtml(state.round.word)}</h2><p>Describe it — don’t say it or any part of it.</p>` : `<div class="spectator-word"><h2>Word hidden</h2><p>${escapeHtml(describer?.name ?? "The describer")} has the word. Listen closely!</p></div>`}
        </div>
        <div class="round-score"><strong>${state.round.correct}</strong><span>correct</span></div>
        ${isDescriber ? `<div class="round-actions"><button class="button button-secondary" data-action="skip-word" type="button">Skip</button><button class="button button-primary" data-action="correct-word" type="button">Got it! +1</button></div>` : ""}
      </div>`;
    return;
  }

  if (state.phase === "result") {
    const canControl = isHost || isDescriber;
    elements.turnPanel.innerHTML = `
      <div class="round-result">
        <p class="eyebrow">Time’s up</p>
        <h2>Nice sprint, ${escapeHtml(team.name)}.</h2>
        <div class="result-score">+${state.round.correct} <span>spaces</span></div>
        <p>${state.round.skipped} skipped · ${state.round.seen.length} words seen</p>
        ${canControl ? `<div class="adjust-score"><span>Adjust score</span><button data-action="score-down" type="button" aria-label="Remove one point">−</button><button data-action="score-up" type="button" aria-label="Add one point">+</button></div><button class="button button-primary" data-action="confirm-round" type="button">Move ${escapeHtml(team.name)} <span>→</span></button>` : `<p>Waiting for ${isHost ? "the describer" : "the host or describer"} to confirm…</p>`}
      </div>`;
    return;
  }

  if (state.phase === "winner") {
    const winner = state.teams[state.winner];
    elements.turnPanel.innerHTML = `
      <div class="round-result">
        <div class="winner-burst" aria-hidden="true">🎉</div>
        <p class="eyebrow">We have a winner</p>
        <h2>${escapeHtml(winner.name)} take it!</h2>
        <p>They reached ${state.settings.targetScore} spaces. Bragging rights officially secured.</p>
        ${isHost ? `<button class="button button-primary" data-action="restart" type="button">Play again <span>→</span></button>` : `<p>Waiting for the host to start another game.</p>`}
      </div>`;
  }
}

function secondsRemaining() {
  if (!state?.round?.endsAt) return 0;
  return Math.max(0, Math.ceil((state.round.endsAt - Date.now()) / 1000));
}

function startTimers() {
  clearInterval(hostTimer);
  clearInterval(uiTimer);
  hostTimer = setInterval(() => {
    if (isHost && state?.phase === "round" && Date.now() >= state.round.endsAt) {
      endRound(state);
      commit();
    }
  }, 200);
  uiTimer = setInterval(() => {
    if (state?.phase !== "round") return;
    const number = document.querySelector("[data-timer-number]");
    if (number) number.textContent = secondsRemaining();
    const progress = document.querySelector(".timer-ring .progress");
    if (progress) {
      const circle = 2 * Math.PI * 44;
      progress.style.strokeDashoffset = String(circle * (1 - secondsRemaining() / state.settings.roundSeconds));
    }
  }, 200);
}

function updateInviteUrl(code) {
  const url = new URL(window.location.href);
  url.searchParams.set("room", code);
  history.replaceState(null, "", url);
}

function invitation() {
  if (!state) return { title: "SaySprint", text: "Join my SaySprint game!", url: window.location.href };
  const url = new URL(window.location.href);
  url.searchParams.set("room", state.roomCode);
  return { title: "Join my SaySprint game", text: `Room ${state.roomCode} — open the link, enter your name, and join a team.`, url: url.toString() };
}

async function shareInvite() {
  const invite = invitation();
  if (navigator.share) {
    try { await navigator.share(invite); } catch (error) { if (error.name !== "AbortError") copyInvite(invite); }
  } else copyInvite(invite);
}

async function copyInvite(invite = invitation()) {
  try {
    await navigator.clipboard.writeText(`${invite.text} ${invite.url}`);
    toast("Invite copied");
  } catch {
    toast(`Room code: ${state?.roomCode ?? ""}`);
  }
}

async function requestWakeLock() {
  try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch { /* Optional enhancement. */ }
}

function releaseWakeLock() {
  wakeLock?.release?.();
  wakeLock = null;
}

function playTone(type) {
  if (muted) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const config = {
      correct: [620, 0.08], skip: [230, 0.05], end: [330, 0.3], win: [740, 0.45],
    }[type] ?? [440, 0.08];
    oscillator.frequency.setValueAtTime(config[0], context.currentTime);
    if (type === "win") oscillator.frequency.exponentialRampToValueAtTime(980, context.currentTime + config[1]);
    gain.gain.setValueAtTime(0.06, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + config[1]);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + config[1]);
  } catch { /* Sound is non-essential. */ }
}

elements.teamGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-join-team]");
  if (button) sendAction("joinTeam", { teamId: Number(button.dataset.joinTeam) });
});

elements.teamGrid.addEventListener("change", (event) => {
  if (event.target.matches("[data-team-name]")) sendAction("renameTeam", { teamId: Number(event.target.dataset.teamName), name: event.target.value });
});

elements.hostSettings.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-value]");
  if (!button) return;
  sendAction("setting", { key: button.closest(".segmented").dataset.setting, value: Number(button.dataset.value) });
});

elements.turnPanel.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "start-round") sendAction("startRound");
  if (action === "correct-word") sendAction("word", { result: "correct" });
  if (action === "skip-word") sendAction("word", { result: "skip" });
  if (action === "score-down") sendAction("adjustScore", { delta: -1 });
  if (action === "score-up") sendAction("adjustScore", { delta: 1 });
  if (action === "confirm-round") sendAction("confirmRound");
  if (action === "restart") sendAction("restart");
});

$("#createRoomButton").addEventListener("click", () => createRoom());
$("#joinRoomButton").addEventListener("click", joinRoom);
elements.roomCodeInput.addEventListener("input", () => { elements.roomCodeInput.value = cleanRoomCode(elements.roomCodeInput.value); });
elements.roomCodeInput.addEventListener("keydown", (event) => { if (event.key === "Enter") joinRoom(); });
elements.playerName.addEventListener("keydown", (event) => { if (event.key === "Enter" && elements.roomCodeInput.value) joinRoom(); });
$("#shareRoomButton").addEventListener("click", shareInvite);
$("#copyGameInvite").addEventListener("click", shareInvite);
elements.roomCode.addEventListener("click", () => copyInvite({ text: state.roomCode, url: "" }));
elements.startGame.addEventListener("click", () => sendAction("startGame"));
$("#helpButton").addEventListener("click", () => $("#helpDialog").showModal());
$("#gameMenuButton").addEventListener("click", () => $("#menuDialog").showModal());
document.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
$("#soundButton").addEventListener("click", (event) => {
  muted = !muted;
  localStorage.setItem("saysprint-muted", String(muted));
  event.currentTarget.querySelector("span").textContent = muted ? "×" : "♪";
  event.currentTarget.ariaLabel = muted ? "Turn sounds on" : "Mute sounds";
  toast(muted ? "Sounds off" : "Sounds on");
});

function leaveRoom() {
  closeNetwork();
  history.replaceState(null, "", window.location.pathname);
  $("#createRoomButton").disabled = false;
  $("#joinRoomButton").disabled = false;
  showView("home");
}

$("#leaveLobbyButton").addEventListener("click", leaveRoom);
$("#leaveGameButton").addEventListener("click", () => { $("#menuDialog").close(); leaveRoom(); });
$("#restartGameButton").addEventListener("click", () => { $("#menuDialog").close(); sendAction("restart"); });
$("#endGameButton").addEventListener("click", () => { $("#menuDialog").close(); sendAction("endGame"); });

window.addEventListener("online", () => setConnection());
window.addEventListener("offline", () => setConnection("Offline", true));
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && state?.phase === "round") requestWakeLock(); });

elements.playerName.value = localStorage.getItem("saysprint-name") ?? "";
const initialRoom = cleanRoomCode(new URLSearchParams(window.location.search).get("room"));
if (initialRoom) elements.roomCodeInput.value = initialRoom;
$("#soundButton").querySelector("span").textContent = muted ? "×" : "♪";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
