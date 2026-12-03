export type Suit = 'love' | 'diamond' | 'clover' | 'spade';

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export interface Card {
  rank: Rank;
  suit: Suit;
}

export interface CompletedSet {
  rank: Rank;
  points: number;
  cards: Card[];
  completedAt: number;
}

export type PlayerStatus = 'active' | 'spectator';

export type AvatarColor = 'sky' | 'rose' | 'amber' | 'emerald' | 'violet' | 'cyan';

export interface Player {
  id: string;
  name: string;
  color: AvatarColor;
  isBot: boolean;
  connected: boolean;
  hand: Card[];
  handCount: number;
  completedSets: CompletedSet[];
  score: number;
  status: PlayerStatus;
}

export interface GuessRecord {
  id: string;
  turnNumber: number;
  askerId: string;
  askerName: string;
  targetId: string;
  targetName: string;
  rank: Rank;
  suit: Suit;
  hit: boolean;
  drewCard: boolean;
  completedSetRank: Rank | null;
  timestamp: number;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  text: string;
  type: 'info' | 'hit' | 'miss' | 'set' | 'system';
}

export type GamePhase = 'lobby' | 'playing' | 'game_over';

export interface GameState {
  roomId: string;
  hostId: string;
  phase: GamePhase;
  players: Player[];
  currentTurnIndex: number;
  turnNumber: number;
  drawPile: Card[];
  drawPileCount: number;
  totalCompletedSets: number;
  guessHistory: GuessRecord[];
  lastGuess: GuessRecord | null;
  logs: LogEntry[];
  winnerIds: string[];
  createdAt: number;
}
