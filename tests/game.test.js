import test from "node:test";
import assert from "node:assert/strict";
import {
  addPlayer,
  beginGame,
  beginRound,
  canStartGame,
  categoryAt,
  cleanName,
  cleanRoomCode,
  confirmRound,
  createInitialState,
  createRoomCode,
  currentDescriber,
  scoreWord,
} from "../game.js";
import { randomWord, WORDS } from "../words.js";

function room() {
  return createInitialState({ roomCode: "TEST", hostId: "host", hostName: "Alex" });
}

test("room codes avoid ambiguous characters", () => {
  assert.equal(createRoomCode(() => 0), "AAAA");
  assert.match(createRoomCode(() => 0.99), /^[A-HJ-NP-Z]{4}$/);
  assert.equal(cleanRoomCode(" a-1bc d "), "ABCD");
});

test("names are cleaned and length limited", () => {
  assert.equal(cleanName("  <Sam>   Jones  "), "Sam Jones");
  assert.equal(cleanName(""), "Player");
  assert.equal(cleanName("a".repeat(30)).length, 18);
});

test("players are balanced into teams and both teams are required", () => {
  const state = room();
  assert.equal(canStartGame(state), false);
  addPlayer(state, { id: "guest", name: "Jo" });
  assert.equal(state.players[1].team, 1);
  assert.equal(canStartGame(state), true);
});

test("a complete round scores, rotates teams, and rotates describers", () => {
  const state = room();
  addPlayer(state, { id: "guest", name: "Jo" });
  addPlayer(state, { id: "host-two", name: "Dev" });
  state.players[2].team = 0;
  beginGame(state);
  assert.equal(state.phase, "ready");
  assert.equal(currentDescriber(state).id, "host");
  beginRound(state, "Astronaut", 1000);
  scoreWord(state, "correct", "Baker");
  scoreWord(state, "correct", "Detective");
  state.phase = "result";
  confirmRound(state);
  assert.equal(state.teams[0].score, 2);
  assert.equal(state.turnTeam, 1);
  state.turnTeam = 0;
  assert.equal(currentDescriber(state).id, "host-two");
});

test("a team wins at the configured finish line", () => {
  const state = room();
  addPlayer(state, { id: "guest", name: "Jo" });
  state.settings.targetScore = 20;
  beginGame(state);
  state.teams[0].score = 19;
  beginRound(state, "Astronaut", 1000);
  scoreWord(state, "correct", "Baker");
  state.phase = "result";
  confirmRound(state);
  assert.equal(state.phase, "winner");
  assert.equal(state.winner, 0);
  assert.equal(state.teams[0].score, 20);
});

test("category spaces repeat in a stable six-space sequence", () => {
  assert.equal(categoryAt(0), "people");
  assert.equal(categoryAt(5), "wild");
  assert.equal(categoryAt(6), "people");
});

test("word selection avoids seen words until the category is exhausted", () => {
  const seen = WORDS.people.slice(0, -1);
  assert.equal(randomWord("people", seen, () => 0), WORDS.people.at(-1));
  assert.ok(WORDS.people.includes(randomWord("people", WORDS.people, () => 0)));
});
