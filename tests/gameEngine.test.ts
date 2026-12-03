import test from 'node:test';
import assert from 'node:assert/strict';
import { createStandardDeck, getRankPoints, RANKS, SUITS } from '../shared/cards';
import {
  addPlayer,
  createInitialGameState,
  getValidGuessSuits,
  guessCard,
  MAX_PLAYERS,
  sanitizeStateForPlayer,
  startGame,
} from '../shared/engine/gameEngine';
import { stepBot } from '../shared/engine/botAi';
import { Card } from '../shared/types';

function makeDeterministicDeck(): Card[] {
  return createStandardDeck();
}

test('standard deck has 52 unique cards and accurate point values', () => {
  const deck = createStandardDeck();
  assert.equal(deck.length, 52);
  const unique = new Set(deck.map((c) => `${c.rank}:${c.suit}`));
  assert.equal(unique.size, 52);

  assert.equal(getRankPoints('A'), 11);
  assert.equal(getRankPoints('2'), 2);
  assert.equal(getRankPoints('6'), 6);
  assert.equal(getRankPoints('10'), 10);
  assert.equal(getRankPoints('J'), 10);
  assert.equal(getRankPoints('Q'), 10);
  assert.equal(getRankPoints('K'), 10);
});

test('lobby enforces max 6 players and unique names', () => {
  const state = createInitialGameState('ABCDE', 'p1');
  for (let i = 1; i <= MAX_PLAYERS; i++) {
    addPlayer(state, `p${i}`, `Pemain ${i}`);
  }
  assert.equal(state.players.length, 6);
  assert.throws(() => addPlayer(state, 'p7', 'Pemain 7'));

  const state2 = createInitialGameState('FGHIJ', 'p1');
  addPlayer(state2, 'p1', 'Riko');
  assert.throws(() => addPlayer(state2, 'p2', 'riko'));
});

test('no bluffing: cannot ask for owned suit or unowned rank', () => {
  const state = createInitialGameState('TEST1', 'p1');
  addPlayer(state, 'p1', 'Alice');
  addPlayer(state, 'p2', 'Bob');

  // Construct custom deck:
  // p1 gets A♥, A♦, 2♥, 3♥
  // p2 gets A♣, A♠, 4♥, 5♥
  const custom: Card[] = [
    { rank: 'A', suit: 'love' },
    { rank: 'A', suit: 'diamond' },
    { rank: '2', suit: 'love' },
    { rank: '3', suit: 'love' },
    { rank: 'A', suit: 'clover' },
    { rank: 'A', suit: 'spade' },
    { rank: '4', suit: 'love' },
    { rank: '5', suit: 'love' },
  ];
  const used = new Set(custom.map((c) => `${c.rank}:${c.suit}`));
  for (const c of makeDeterministicDeck()) {
    if (!used.has(`${c.rank}:${c.suit}`)) custom.push(c);
  }

  startGame(state, 'p1', custom);
  assert.equal(state.drawPileCount, 44);

  // Owned suit -> rejected
  assert.throws(() => guessCard(state, 'p1', 'p2', 'A', 'love'));
  // Unowned rank -> rejected
  assert.throws(() => guessCard(state, 'p1', 'p2', '9', 'clover'));

  // Valid missing suits for A
  assert.deepEqual(getValidGuessSuits(state.players[0], 'A'), ['clover', 'spade']);
});

test('hit keeps turn and completes set, miss draws 1 card and passes turn', () => {
  const state = createInitialGameState('TEST2', 'p1');
  addPlayer(state, 'p1', 'Alice');
  addPlayer(state, 'p2', 'Bob');

  // p1 gets A♥, A♦, A♣, 2♥
  // p2 gets A♠, 3♥, 4♥, 5♥
  const custom: Card[] = [
    { rank: 'A', suit: 'love' },
    { rank: 'A', suit: 'diamond' },
    { rank: 'A', suit: 'clover' },
    { rank: '2', suit: 'love' },
    { rank: 'A', suit: 'spade' },
    { rank: '3', suit: 'love' },
    { rank: '4', suit: 'love' },
    { rank: '5', suit: 'love' },
  ];
  const used = new Set(custom.map((c) => `${c.rank}:${c.suit}`));
  for (const c of makeDeterministicDeck()) {
    if (!used.has(`${c.rank}:${c.suit}`)) custom.push(c);
  }

  startGame(state, 'p1', custom);

  // Hit -> completes As set (+11 points), Alice still has 2♥ so keeps turn!
  const hitRes = guessCard(state, 'p1', 'p2', 'A', 'spade');
  assert.equal(hitRes.hit, true);
  assert.equal(hitRes.completedSetRank, 'A');
  assert.equal(state.players[0].score, 11);
  assert.equal(state.players[0].handCount, 1);
  assert.equal(state.currentTurnIndex, 0);

  // Miss -> Alice guesses 2♦, Bob doesn't have it -> Alice draws 1 card and turn passes to Bob
  const missRes = guessCard(state, 'p1', 'p2', '2', 'diamond');
  assert.equal(missRes.hit, false);
  assert.equal(missRes.drewCard, true);
  assert.equal(state.drawPileCount, 43);
  assert.equal(state.currentTurnIndex, 1);
});

test('last survivor claims remaining draw pile and finishes all 13 sets', () => {
  const state = createInitialGameState('TEST3', 'p1');
  addPlayer(state, 'p1', 'Alice');
  addPlayer(state, 'p2', 'Bob');

  // p1 gets A♥, A♦, A♣, A♠ (immediately completes 1 set and becomes spectator!)
  // p2 becomes last active survivor and must claim all remaining 44 draw pile cards -> all 13 sets!
  const custom: Card[] = [
    { rank: 'A', suit: 'love' },
    { rank: 'A', suit: 'diamond' },
    { rank: 'A', suit: 'clover' },
    { rank: 'A', suit: 'spade' },
    { rank: '2', suit: 'love' },
    { rank: '3', suit: 'love' },
    { rank: '4', suit: 'love' },
    { rank: '5', suit: 'love' },
  ];
  const used = new Set(custom.map((c) => `${c.rank}:${c.suit}`));
  for (const c of makeDeterministicDeck()) {
    if (!used.has(`${c.rank}:${c.suit}`)) custom.push(c);
  }

  startGame(state, 'p1', custom);

  assert.equal(state.phase, 'game_over');
  assert.equal(state.players[0].status, 'spectator');
  assert.equal(state.players[0].score, 11);
  assert.equal(state.totalCompletedSets, 13);
  assert.equal(state.drawPileCount, 0);
  assert.deepEqual(state.winnerIds, ['p2']);
});

test('empty draw pile on miss continues game without drawing', () => {
  const state = createInitialGameState('TEST4', 'p1');
  addPlayer(state, 'p1', 'Alice');
  addPlayer(state, 'p2', 'Bob');

  const custom: Card[] = [
    { rank: 'A', suit: 'love' },
    { rank: '2', suit: 'love' },
    { rank: '3', suit: 'love' },
    { rank: '4', suit: 'love' },
    { rank: '5', suit: 'love' },
    { rank: '6', suit: 'love' },
    { rank: '7', suit: 'love' },
    { rank: '8', suit: 'love' },
  ];
  const used = new Set(custom.map((c) => `${c.rank}:${c.suit}`));
  for (const c of makeDeterministicDeck()) {
    if (!used.has(`${c.rank}:${c.suit}`)) custom.push(c);
  }

  startGame(state, 'p1', custom);

  // Drain draw pile intentionally (leaving cards in hands)
  state.drawPile = [];
  state.drawPileCount = 0;

  const p1FirstRank = state.players[0].hand[0].rank;
  const missingSuit = getValidGuessSuits(state.players[0], p1FirstRank).find(
    (s) => !state.players[1].hand.some((c) => c.rank === p1FirstRank && c.suit === s)
  );
  assert.ok(missingSuit, 'expected at least one suit absent from p2 hand');

  const p1HandBefore = state.players[0].handCount;
  const res = guessCard(state, 'p1', 'p2', p1FirstRank, missingSuit);
  assert.equal(res.hit, false);
  assert.equal(res.drewCard, false);
  assert.equal(state.players[0].handCount, p1HandBefore);
  assert.equal(state.currentTurnIndex, 1);
  assert.equal(state.phase, 'playing');
});

test('sanitizeStateForPlayer hides opponent hands and draw pile', () => {
  const state = createInitialGameState('TEST5', 'p1');
  addPlayer(state, 'p1', 'Alice');
  addPlayer(state, 'p2', 'Bob');
  startGame(state, 'p1');

  const forP2 = sanitizeStateForPlayer(state, 'p2');
  assert.equal(forP2.drawPile.length, 0);
  assert.equal(forP2.drawPileCount, 44);
  assert.equal(forP2.players[0].hand.length, 0);
  assert.equal(forP2.players[0].handCount, 4);
  assert.equal(forP2.players[1].hand.length, 4);
});

test('full 4-bot simulation completes cleanly with all 13 sets', () => {
  const state = createInitialGameState('BOTSIM', 'b1');
  for (let i = 1; i <= 4; i++) {
    addPlayer(state, `b${i}`, `Bot ${i}`, undefined, true);
  }
  startGame(state, 'b1');

  let steps = 0;
  while (state.phase === 'playing' && steps < 1000) {
    const stepped = stepBot(state);
    assert.equal(stepped, true);
    steps += 1;
  }

  assert.equal(state.phase, 'game_over');
  assert.equal(state.totalCompletedSets, RANKS.length);
  assert.equal(state.drawPileCount, 0);
  const totalCardsLeft = state.players.reduce((acc, p) => acc + p.hand.length, 0);
  assert.equal(totalCardsLeft, 0);
  assert.ok(state.winnerIds.length >= 1);

  // Sum of all completed set points equals sum of all 13 ranks
  const expectedTotalPoints = RANKS.reduce((acc, r) => acc + getRankPoints(r), 0);
  const actualTotalPoints = state.players.reduce((acc, p) => acc + p.score, 0);
  assert.equal(actualTotalPoints, expectedTotalPoints);
});
