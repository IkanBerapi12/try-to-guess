import { getRankPoints, SUITS } from '../cards';
import { GameState, Player, Rank, Suit } from '../types';
import { getValidGuessSuits, guessCard } from './gameEngine';

interface PublicKnowledge {
  // Known exact card holder from public hits: key `${rank}:${suit}` -> playerId
  knownHolder: Map<string, string>;
  // Players who asked for a rank at some point (strong hint they still hold it)
  playersWhoAskedRank: Map<Rank, Set<string>>;
  // Cards a player is known NOT to hold (because they asked for it or missed when asked)
  knownAbsent: Map<string, Set<string>>;
}

function cardKey(rank: Rank, suit: Suit): string {
  return `${rank}:${suit}`;
}

function buildPublicKnowledge(state: GameState): PublicKnowledge {
  const completedRanks = new Set<Rank>();
  for (const p of state.players) {
    for (const s of p.completedSets) {
      completedRanks.add(s.rank);
    }
  }

  const knownHolder = new Map<string, string>();
  const playersWhoAskedRank = new Map<Rank, Set<string>>();
  const knownAbsent = new Map<string, Set<string>>();

  const markAbsent = (playerId: string, rank: Rank, suit: Suit) => {
    let set = knownAbsent.get(playerId);
    if (!set) {
      set = new Set();
      knownAbsent.set(playerId, set);
    }
    set.add(cardKey(rank, suit));
  };

  for (const g of state.guessHistory) {
    if (completedRanks.has(g.rank)) continue;
    const key = cardKey(g.rank, g.suit);

    // Asker definitely has `g.rank` and did NOT have `(g.rank, g.suit)` before this guess
    let rankAskers = playersWhoAskedRank.get(g.rank);
    if (!rankAskers) {
      rankAskers = new Set();
      playersWhoAskedRank.set(g.rank, rankAskers);
    }
    rankAskers.add(g.askerId);

    if (g.hit) {
      // Target lost the card; asker now holds it
      markAbsent(g.targetId, g.rank, g.suit);
      knownHolder.set(key, g.askerId);
      knownAbsent.get(g.askerId)?.delete(key);
    } else {
      // Neither asker nor target had it at this moment
      markAbsent(g.askerId, g.rank, g.suit);
      markAbsent(g.targetId, g.rank, g.suit);
    }
  }

  return { knownHolder, playersWhoAskedRank, knownAbsent };
}

export function chooseBotGuess(
  state: GameState,
  bot: Player
): { targetId: string; rank: Rank; suit: Suit } | null {
  const activeOpponents = state.players.filter(
    (p) => p.id !== bot.id && p.status === 'active' && p.hand.length > 0
  );
  if (activeOpponents.length === 0 || bot.hand.length === 0) return null;

  const activeOpponentIds = new Set(activeOpponents.map((p) => p.id));
  const knowledge = buildPublicKnowledge(state);

  // Group bot's hand by rank
  const countByRank = new Map<Rank, number>();
  for (const c of bot.hand) {
    countByRank.set(c.rank, (countByRank.get(c.rank) ?? 0) + 1);
  }

  interface Candidate {
    targetId: string;
    rank: Rank;
    suit: Suit;
    score: number;
  }

  const candidates: Candidate[] = [];

  for (const [rank, ownedCount] of countByRank.entries()) {
    const missingSuits = getValidGuessSuits(bot, rank);
    const rankValue = getRankPoints(rank);
    const rankAskers = knowledge.playersWhoAskedRank.get(rank);

    for (const suit of missingSuits) {
      const key = cardKey(rank, suit);
      const certainHolder = knowledge.knownHolder.get(key);

      for (const opp of activeOpponents) {
        let score = ownedCount * 20 + rankValue * 0.5;

        // Guaranteed / high-probability hit if opp stole this exact card earlier
        if (certainHolder === opp.id) {
          score += 120;
        } else if (certainHolder && certainHolder !== opp.id && activeOpponentIds.has(certainHolder)) {
          // Someone else is known to hold it
          score -= 80;
        }

        // Strong hint if this opponent previously asked for this rank
        if (rankAskers?.has(opp.id)) {
          score += 45;
        }

        // Penalty if opp is known not to have this specific suit (unless they drew cards recently)
        if (knowledge.knownAbsent.get(opp.id)?.has(key)) {
          score -= 35;
        }

        // Slight preference for opponents with more cards
        score += Math.min(opp.hand.length, 6) * 2;

        // Small jitter so bots don't feel robotic on ties
        score += Math.random() * 6;

        candidates.push({ targetId: opp.id, rank, suit, score });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  // Pick top candidate (or from top 2 when no certain hit exists for natural play)
  const best = candidates[0];
  if (best.score < 100 && candidates.length > 1 && Math.random() < 0.2) {
    const alt = candidates[1];
    if (best.score - alt.score < 10) return { targetId: alt.targetId, rank: alt.rank, suit: alt.suit };
  }

  return { targetId: best.targetId, rank: best.rank, suit: best.suit };
}

export function stepBot(state: GameState): boolean {
  if (state.phase !== 'playing') return false;
  const current = state.players[state.currentTurnIndex];
  if (!current || !current.isBot || current.status !== 'active') return false;

  const move = chooseBotGuess(state, current);
  if (!move) return false;

  guessCard(state, current.id, move.targetId, move.rank, move.suit);
  return true;
}

export function getPublicSuitHints(
  state: GameState,
  rank: Rank,
  targetId: string
): { askedRankBefore: boolean; impossibleSuits: Set<Suit> } {
  const knowledge = buildPublicKnowledge(state);
  const askedRankBefore = knowledge.playersWhoAskedRank.get(rank)?.has(targetId) ?? false;
  const impossibleSuits = new Set<Suit>();
  const absent = knowledge.knownAbsent.get(targetId);
  if (absent) {
    for (const s of SUITS) {
      if (absent.has(cardKey(rank, s))) {
        impossibleSuits.add(s);
      }
    }
  }
  return { askedRankBefore, impossibleSuits };
}
