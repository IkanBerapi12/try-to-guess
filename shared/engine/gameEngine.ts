import {
  AVATAR_COLORS,
  createStandardDeck,
  formatCardName,
  getRankPoints,
  RANK_LABELS,
  RANKS,
  shuffleCards,
  sortHand,
  SUIT_META,
  SUITS,
} from '../cards';
import {
  AvatarColor,
  Card,
  GameState,
  GuessRecord,
  LogEntry,
  Player,
  Rank,
  Suit,
} from '../types';

export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;
export const INITIAL_HAND_SIZE = 4;
export const TOTAL_SETS = 13;

let seqCounter = 0;
function uid(prefix: string): string {
  seqCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${seqCounter}`;
}

function addLog(state: GameState, text: string, type: LogEntry['type'] = 'info'): void {
  state.logs.push({
    id: uid('log'),
    timestamp: Date.now(),
    text,
    type,
  });
  if (state.logs.length > 100) {
    state.logs.splice(0, state.logs.length - 100);
  }
}

function syncCounts(state: GameState): void {
  state.drawPileCount = state.drawPile.length;
  let totalSets = 0;
  for (const p of state.players) {
    p.handCount = p.hand.length;
    totalSets += p.completedSets.length;
  }
  state.totalCompletedSets = totalSets;
}

export function createInitialGameState(roomId: string, hostId: string): GameState {
  return {
    roomId,
    hostId,
    phase: 'lobby',
    players: [],
    currentTurnIndex: 0,
    turnNumber: 1,
    drawPile: [],
    drawPileCount: 0,
    totalCompletedSets: 0,
    guessHistory: [],
    lastGuess: null,
    logs: [],
    winnerIds: [],
    createdAt: Date.now(),
  };
}

export function addPlayer(
  state: GameState,
  playerId: string,
  name: string,
  preferredColor?: AvatarColor,
  isBot = false
): Player {
  if (state.phase !== 'lobby') {
    throw new Error('Permainan sudah dimulai, tidak bisa bergabung');
  }
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Nama pemain wajib diisi');
  }
  if (state.players.length >= MAX_PLAYERS) {
    throw new Error(`Room penuh (maksimal ${MAX_PLAYERS} pemain)`);
  }
  if (state.players.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`Nama "${cleanName}" sudah dipakai di room ini`);
  }

  const usedColors = new Set(state.players.map((p) => p.color));
  const color =
    preferredColor && !usedColors.has(preferredColor)
      ? preferredColor
      : AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? AVATAR_COLORS[state.players.length % AVATAR_COLORS.length];

  const player: Player = {
    id: playerId,
    name: cleanName,
    color,
    isBot,
    connected: true,
    hand: [],
    handCount: 0,
    completedSets: [],
    score: 0,
    status: 'active',
  };
  state.players.push(player);
  addLog(state, `${cleanName}${isBot ? ' (Bot)' : ''} bergabung ke room.`, 'system');
  return player;
}

export function removePlayerFromLobby(
  state: GameState,
  requesterId: string,
  targetPlayerId: string
): void {
  if (state.phase !== 'lobby') {
    throw new Error('Pemain hanya bisa dikeluarkan saat di lobby');
  }
  if (state.hostId !== requesterId && requesterId !== targetPlayerId) {
    throw new Error('Hanya host yang dapat mengeluarkan pemain lain');
  }
  if (targetPlayerId === state.hostId) {
    throw new Error('Host tidak bisa dikeluarkan dari lobby');
  }
  const idx = state.players.findIndex((p) => p.id === targetPlayerId);
  if (idx === -1) {
    throw new Error('Pemain tidak ditemukan');
  }
  const [removed] = state.players.splice(idx, 1);
  addLog(state, `${removed.name} keluar dari room.`, 'system');
}

function claimCompletedSetsForPlayer(state: GameState, player: Player): Rank[] {
  const claimedRanks: Rank[] = [];
  for (const rank of RANKS) {
    const matching = player.hand.filter((c) => c.rank === rank);
    if (matching.length === SUITS.length) {
      player.hand = player.hand.filter((c) => c.rank !== rank);
      const points = getRankPoints(rank);
      player.completedSets.push({
        rank,
        points,
        cards: sortHand(matching),
        completedAt: Date.now(),
      });
      player.score += points;
      claimedRanks.push(rank);
      addLog(
        state,
        `${player.name} melengkapi set ${RANK_LABELS[rank]} (+${points} poin)!`,
        'set'
      );
    }
  }
  player.hand = sortHand(player.hand);
  if (player.hand.length === 0 && player.status === 'active') {
    player.status = 'spectator';
    addLog(
      state,
      `Kartu ${player.name} habis! ${player.name} menjadi penonton hingga akhir permainan.`,
      'system'
    );
  }
  syncCounts(state);
  return claimedRanks;
}

function computeWinners(state: GameState): void {
  if (state.players.length === 0) {
    state.winnerIds = [];
    return;
  }
  const maxScore = Math.max(...state.players.map((p) => p.score));
  state.winnerIds = state.players.filter((p) => p.score === maxScore).map((p) => p.id);
}

function resolveLastSurvivorAndGameOver(state: GameState): boolean {
  syncCounts(state);
  const activePlayers = state.players.filter((p) => p.status === 'active');

  if (state.totalCompletedSets >= TOTAL_SETS || activePlayers.length === 0) {
    state.phase = 'game_over';
    computeWinners(state);
    return true;
  }

  if (activePlayers.length === 1) {
    const survivor = activePlayers[0];
    if (state.drawPile.length > 0) {
      const remainingCount = state.drawPile.length;
      survivor.hand.push(...state.drawPile);
      state.drawPile = [];
      addLog(
        state,
        `Hanya tersisa ${survivor.name}! Mengambil ${remainingCount} kartu sisa Draw Pile untuk menuntaskan set terakhir.`,
        'system'
      );
      claimCompletedSetsForPlayer(state, survivor);
    }
    state.phase = 'game_over';
    computeWinners(state);
    return true;
  }

  return false;
}

function advanceTurnToNextActive(state: GameState): void {
  const n = state.players.length;
  for (let offset = 1; offset <= n; offset++) {
    const nextIdx = (state.currentTurnIndex + offset) % n;
    if (state.players[nextIdx].status === 'active' && state.players[nextIdx].hand.length > 0) {
      state.currentTurnIndex = nextIdx;
      state.turnNumber += 1;
      return;
    }
  }
}

export function startGame(
  state: GameState,
  requesterId: string,
  customDeck?: Card[]
): void {
  if (state.phase !== 'lobby') {
    throw new Error('Permainan sudah berjalan');
  }
  if (state.hostId !== requesterId) {
    throw new Error('Hanya host yang dapat memulai permainan');
  }
  if (state.players.length < MIN_PLAYERS) {
    throw new Error(`Minimal ${MIN_PLAYERS} pemain untuk memulai permainan`);
  }

  const deck = customDeck ? [...customDeck] : shuffleCards(createStandardDeck());
  if (deck.length !== 52) {
    throw new Error('Dek harus berisi tepat 52 kartu');
  }

  for (const player of state.players) {
    player.hand = sortHand(deck.splice(0, INITIAL_HAND_SIZE));
    player.completedSets = [];
    player.score = 0;
    player.status = 'active';
  }

  state.drawPile = deck;
  state.currentTurnIndex = 0;
  state.turnNumber = 1;
  state.guessHistory = [];
  state.lastGuess = null;
  state.winnerIds = [];
  state.phase = 'playing';

  addLog(
    state,
    `Permainan dimulai dengan ${state.players.length} pemain! Masing-masing mendapat 4 kartu.`,
    'system'
  );

  for (const player of state.players) {
    claimCompletedSetsForPlayer(state, player);
  }

  syncCounts(state);

  if (!resolveLastSurvivorAndGameOver(state)) {
    if (state.players[state.currentTurnIndex].status !== 'active') {
      advanceTurnToNextActive(state);
    }
  }
}

export function getValidGuessSuits(player: Player, rank: Rank): Suit[] {
  const cardsOfRank = player.hand.filter((c) => c.rank === rank);
  if (cardsOfRank.length === 0) return [];
  const ownedSuits = new Set(cardsOfRank.map((c) => c.suit));
  return SUITS.filter((s) => !ownedSuits.has(s));
}

export function guessCard(
  state: GameState,
  askerId: string,
  targetId: string,
  rank: Rank,
  suit: Suit
): GuessRecord {
  if (state.phase !== 'playing') {
    throw new Error('Permainan sedang tidak berlangsung');
  }

  const asker = state.players[state.currentTurnIndex];
  if (!asker || asker.id !== askerId) {
    throw new Error('Sekarang bukan giliranmu');
  }
  if (asker.status !== 'active' || asker.hand.length === 0) {
    throw new Error('Kamu sudah tidak memiliki kartu di tangan');
  }
  if (targetId === askerId) {
    throw new Error('Tidak bisa menebak kartu milik sendiri');
  }

  const target = state.players.find((p) => p.id === targetId);
  if (!target) {
    throw new Error('Pemain target tidak ditemukan');
  }
  if (target.status !== 'active' || target.hand.length === 0) {
    throw new Error(`${target.name} sudah tidak memiliki kartu (Spectator)`);
  }

  if (!asker.hand.some((c) => c.rank === rank)) {
    throw new Error(`Kamu harus memegang kartu ${RANK_LABELS[rank]} untuk menebak angka tersebut`);
  }

  if (asker.hand.some((c) => c.rank === rank && c.suit === suit)) {
    throw new Error('Dilarang bluffing: kamu tidak boleh menebak simbol yang sudah kamu miliki');
  }

  const cardIdx = target.hand.findIndex((c) => c.rank === rank && c.suit === suit);
  const cardLabel = `${RANK_LABELS[rank]} ${SUIT_META[suit].label} (${SUIT_META[suit].symbol})`;

  if (cardIdx !== -1) {
    const [stolen] = target.hand.splice(cardIdx, 1);
    asker.hand.push(stolen);
    asker.hand = sortHand(asker.hand);

    addLog(
      state,
      `${asker.name} menebak ${cardLabel} milik ${target.name} — BENAR! Kartu diserahkan.`,
      'hit'
    );

    const claimed = claimCompletedSetsForPlayer(state, asker);

    if (target.hand.length === 0 && target.status === 'active') {
      target.status = 'spectator';
      addLog(
        state,
        `Kartu ${target.name} habis! ${target.name} menjadi penonton hingga akhir permainan.`,
        'system'
      );
    }

    syncCounts(state);

    const record: GuessRecord = {
      id: uid('guess'),
      turnNumber: state.turnNumber,
      askerId: asker.id,
      askerName: asker.name,
      targetId: target.id,
      targetName: target.name,
      rank,
      suit,
      hit: true,
      drewCard: false,
      completedSetRank: claimed[0] ?? null,
      timestamp: Date.now(),
    };
    state.guessHistory.push(record);
    state.lastGuess = record;

    if (!resolveLastSurvivorAndGameOver(state)) {
      if (asker.status !== 'active') {
        advanceTurnToNextActive(state);
      } else {
        state.turnNumber += 1;
      }
    }

    return record;
  }

  // Tebakan SALAH
  let drewCard = false;
  let claimedOnDraw: Rank[] = [];

  if (state.drawPile.length > 0) {
    const drawn = state.drawPile.pop()!;
    asker.hand.push(drawn);
    asker.hand = sortHand(asker.hand);
    drewCard = true;
    addLog(
      state,
      `${asker.name} menebak ${cardLabel} milik ${target.name} — SALAH! ${asker.name} mengambil 1 kartu dari tumpukan.`,
      'miss'
    );
    claimedOnDraw = claimCompletedSetsForPlayer(state, asker);
  } else {
    addLog(
      state,
      `${asker.name} menebak ${cardLabel} milik ${target.name} — SALAH! Draw Pile kosong, permainan lanjut.`,
      'miss'
    );
  }

  syncCounts(state);

  const record: GuessRecord = {
    id: uid('guess'),
    turnNumber: state.turnNumber,
    askerId: asker.id,
    askerName: asker.name,
    targetId: target.id,
    targetName: target.name,
    rank,
    suit,
    hit: false,
    drewCard,
    completedSetRank: claimedOnDraw[0] ?? null,
    timestamp: Date.now(),
  };
  state.guessHistory.push(record);
  state.lastGuess = record;

  if (!resolveLastSurvivorAndGameOver(state)) {
    advanceTurnToNextActive(state);
  }

  return record;
}

export function restartToLobby(state: GameState, requesterId: string): void {
  if (state.hostId !== requesterId) {
    throw new Error('Hanya host yang dapat memulai ulang ke lobby');
  }
  state.phase = 'lobby';
  state.currentTurnIndex = 0;
  state.turnNumber = 1;
  state.drawPile = [];
  state.drawPileCount = 0;
  state.totalCompletedSets = 0;
  state.guessHistory = [];
  state.lastGuess = null;
  state.winnerIds = [];
  for (const p of state.players) {
    p.hand = [];
    p.handCount = 0;
    p.completedSets = [];
    p.score = 0;
    p.status = 'active';
  }
  addLog(state, 'Host mengembalikan room ke lobby untuk ronde baru.', 'system');
}

export function sanitizeStateForPlayer(state: GameState, viewerId: string): GameState {
  const cloned = structuredClone(state);
  cloned.drawPile = [];
  for (const player of cloned.players) {
    if (player.id !== viewerId) {
      player.hand = [];
    }
  }
  return cloned;
}

export function formatLastGuessSummary(record: GuessRecord): string {
  const card = formatCardName({ rank: record.rank, suit: record.suit });
  return `${record.askerName} → ${record.targetName}: ${card}? ${record.hit ? 'BENAR!' : 'SALAH'}`;
}
