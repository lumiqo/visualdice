import assert from "node:assert/strict";
import { test } from "node:test";
import { Games, rollHand } from "../dist/game.js";

test("a hand draws five times from the full inclusive D6 range", () => {
  const draws = [1, 6, 2, 6, 3];
  let count = 0;
  assert.deepEqual(rollHand((min, max) => {
    assert.equal(min, 1);
    assert.equal(max, 7);
    return draws[count++];
  }), draws);
  assert.equal(count, 5);
});

test("storage evicts the oldest game at capacity", () => {
  const games = new Games();
  const rounds = Array.from({ length: 17 }, () => games.start());
  assert.equal(new Set(rounds.map(({ game_id }) => game_id)).size, 17);
  assert.equal(games.reveal(rounds[0].game_id), undefined);
  assert.deepEqual(games.reveal(rounds[1].game_id), rounds[1]);
});
