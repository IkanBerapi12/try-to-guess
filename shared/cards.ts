import { AvatarColor, Card, Rank, Suit } from './types';

export const SUITS: readonly Suit[] = ['love', 'diamond', 'clover', 'spade'] as const;

export const RANKS: readonly Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;

export const SUIT_META: Record<
  Suit,
  { label: string; symbol: string; color: string; isRed: boolean }
> = {
  love: { label: 'Love', symbol: '♥', color: '#ef4444', isRed: true },
  diamond: { label: 'Diamond', symbol: '♦', color: '#ef4444', isRed: true },
  clover: { label: 'Clover', symbol: '♣', color: '#0f172a', isRed: false },
  spade: { label: 'Spade', symbol: '♠', color: '#0f172a', isRed: false },
};

export const RANK_LABELS: Record<Rank, string> = {
  A: 'As',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
};

export const AVATAR_COLORS: readonly AvatarColor[] = [
  'sky',
  'rose',
  'amber',
  'emerald',
  'violet',
  'cyan',
] as const;

export const AVATAR_HEX: Record<AvatarColor, string> = {
  sky: '#38bdf8',
  rose: '#fb7185',
  amber: '#fbbf24',
  emerald: '#34d399',
  violet: '#a78bfa',
  cyan: '#22d3ee',
};

export function getRankPoints(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number(rank);
}

export function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

export function shuffleCards(cards: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const rDiff = RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank);
    if (rDiff !== 0) return rDiff;
    return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit);
  });
}

export function formatCardName(card: Card): string {
  return `${RANK_LABELS[card.rank]} ${SUIT_META[card.suit].label}`;
}
