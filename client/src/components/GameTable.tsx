import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bot,
  Eye,
  Filter,
  HelpCircle,
  History,
  Layers,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import {
  AVATAR_HEX,
  RANK_LABELS,
  RANKS,
  SUIT_META,
  SUITS,
} from '@shared/cards';
import { getPublicSuitHints } from '@shared/engine/botAi';
import { getValidGuessSuits } from '@shared/engine/gameEngine';
import { Card, GameState, Rank, Suit } from '@shared/types';
import { emitAction } from '../socket';
import { CardBack, PlayingCard } from './PlayingCard';

interface GameTableProps {
  gameState: GameState;
  playerId: string;
  onError: (msg: string) => void;
}

export const GameTable: React.FC<GameTableProps> = ({ gameState, playerId, onError }) => {
  const [selectedRank, setSelectedRank] = useState<Rank | null>(null);
  const [selectedSuit, setSelectedSuit] = useState<Suit | null>(null);
  const [busy, setBusy] = useState(false);
  const [sideTab, setSideTab] = useState<'deduction' | 'logs'>('deduction');
  const [rankFilter, setRankFilter] = useState<Rank | 'ALL'>('ALL');

  const myPlayer = gameState.players.find((p) => p.id === playerId) ?? null;
  const currentTurnPlayer = gameState.players[gameState.currentTurnIndex] ?? null;
  const isMyTurn =
    gameState.phase === 'playing' &&
    currentTurnPlayer?.id === playerId &&
    myPlayer?.status === 'active';

  const opponents = useMemo(() => {
    const idx = gameState.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return gameState.players;
    return [
      ...gameState.players.slice(idx + 1),
      ...gameState.players.slice(0, idx),
    ];
  }, [gameState.players, playerId]);

  const activeOpponents = useMemo(
    () => opponents.filter((p) => p.status === 'active' && p.handCount > 0),
    [opponents]
  );

  // Group my cards by rank for clean visual stacking
  const groupedHand = useMemo(() => {
    if (!myPlayer) return [];
    const map = new Map<Rank, Card[]>();
    for (const c of myPlayer.hand) {
      const list = map.get(c.rank) ?? [];
      list.push(c);
      map.set(c.rank, list);
    }
    return RANKS.filter((r) => map.has(r)).map((r) => ({
      rank: r,
      cards: map.get(r)!,
    }));
  }, [myPlayer]);

  // Reset invalid selection when hand or turn changes
  useEffect(() => {
    if (!myPlayer || !isMyTurn) {
      setSelectedRank(null);
      setSelectedSuit(null);
      return;
    }
    if (selectedRank && !myPlayer.hand.some((c) => c.rank === selectedRank)) {
      setSelectedRank(null);
      setSelectedSuit(null);
    } else if (selectedRank && selectedSuit) {
      const valid = getValidGuessSuits(myPlayer, selectedRank);
      if (!valid.includes(selectedSuit)) {
        setSelectedSuit(null);
      }
    }
  }, [myPlayer, isMyTurn, selectedRank, selectedSuit]);

  const validSuitsForSelectedRank = useMemo(() => {
    if (!myPlayer || !selectedRank) return new Set<Suit>();
    return new Set(getValidGuessSuits(myPlayer, selectedRank));
  }, [myPlayer, selectedRank]);

  const handleSelectRank = (rank: Rank) => {
    if (!isMyTurn) return;
    if (selectedRank === rank) {
      setSelectedRank(null);
      setSelectedSuit(null);
      return;
    }
    setSelectedRank(rank);
    if (myPlayer) {
      const missing = getValidGuessSuits(myPlayer, rank);
      setSelectedSuit(missing.length === 1 ? missing[0] : null);
    }
  };

  const handleGuessTarget = async (targetId: string) => {
    if (!isMyTurn || !selectedRank || !selectedSuit || busy) return;
    setBusy(true);
    try {
      await emitAction('game:guess', {
        roomId: gameState.roomId,
        targetId,
        rank: selectedRank,
        suit: selectedSuit,
      });
      setSelectedSuit(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal mengirim tebakan');
    } finally {
      setBusy(false);
    }
  };

  const filteredGuesses = useMemo(() => {
    const reversed = [...gameState.guessHistory].reverse();
    if (rankFilter === 'ALL') return reversed;
    return reversed.filter((g) => g.rank === rankFilter);
  }, [gameState.guessHistory, rankFilter]);

  const sortedRanking = useMemo(() => {
    return [...gameState.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.completedSets.length - a.completedSets.length;
    });
  }, [gameState.players]);

  const canSelectTarget = Boolean(isMyTurn && selectedRank && selectedSuit && !busy);
  const isHost = gameState.hostId === playerId;

  return (
    <div className="game-layout">
      <div className="table-arena">
        {/* Opponents Row */}
        <div className={`opponents-grid count-${Math.max(1, opponents.length)}`}>
          {opponents.map((opp) => {
            const isTurn =
              gameState.phase === 'playing' && currentTurnPlayer?.id === opp.id;
            const isSpectator = opp.status === 'spectator';
            const isTargetable = canSelectTarget && !isSpectator && opp.handCount > 0;
            const hint =
              selectedRank && !isSpectator
                ? getPublicSuitHints(gameState, selectedRank, opp.id)
                : null;
            const suitImpossible =
              hint && selectedSuit ? hint.impossibleSuits.has(selectedSuit) : false;

            return (
              <div
                key={opp.id}
                className={[
                  'opponent-seat',
                  isTurn ? 'active-turn' : '',
                  isSpectator ? 'spectator' : '',
                  isTargetable ? 'targetable' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  if (isTargetable) handleGuessTarget(opp.id);
                }}
                role={isTargetable ? 'button' : undefined}
                tabIndex={isTargetable ? 0 : undefined}
              >
                <div className="seat-header">
                  <div className="seat-identity">
                    <span
                      className="avatar-dot sm"
                      style={{ background: AVATAR_HEX[opp.color] }}
                    >
                      {opp.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="seat-name-wrap">
                      <span className="seat-name">
                        {opp.name}
                        {opp.isBot && <Bot size={13} className="inline-icon" />}
                      </span>
                      <span className="seat-sub">
                        {isSpectator ? (
                          <span className="tag-spectator">
                            <Eye size={11} /> Spectator
                          </span>
                        ) : (
                          `${opp.handCount} kartu`
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="seat-score-box">
                    <span className="seat-score">{opp.score}</span>
                    <span className="seat-score-label">pt</span>
                  </div>
                </div>

                {!isSpectator ? (
                  <div className="opponent-backs">
                    {Array.from({ length: Math.min(opp.handCount, 8) }).map((_, i) => (
                      <CardBack key={i} small />
                    ))}
                    {opp.handCount > 8 && (
                      <span className="extra-cards">+{opp.handCount - 8}</span>
                    )}
                  </div>
                ) : (
                  <div className="spectator-note">Menonton hingga selesai</div>
                )}

                {opp.completedSets.length > 0 && (
                  <div className="seat-sets">
                    {opp.completedSets.map((s) => (
                      <span key={s.rank} className="set-chip" title={`Set ${RANK_LABELS[s.rank]} (+${s.points})`}>
                        {s.rank} <em>+{s.points}</em>
                      </span>
                    ))}
                  </div>
                )}

                {isTurn && <div className="turn-ribbon">GILIRAN</div>}
                {isTargetable && (
                  <div className="target-cta">
                    <Target size={13} /> Tebak {opp.name}
                  </div>
                )}
                {hint?.askedRankBefore && (
                  <div className="hint-pill">Pernah tanya {RANK_LABELS[selectedRank!]}</div>
                )}
                {suitImpossible && isTargetable && (
                  <div className="hint-pill warn">Tadi tidak punya {SUIT_META[selectedSuit!].symbol}</div>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Table */}
        <div className="center-felt">
          <div className="draw-pile-box">
            <div className="pile-visual">
              {gameState.drawPileCount > 0 ? (
                <>
                  <div className="pile-stack-layer" />
                  <CardBack />
                </>
              ) : (
                <div className="pile-empty">HABIS</div>
              )}
            </div>
            <div className="pile-meta">
              <div className="pile-title">Draw Pile</div>
              <div className="pile-count">
                {gameState.drawPileCount > 0
                  ? `${gameState.drawPileCount} kartu`
                  : '0 (Tanpa penalti ambil)'}
              </div>
              <div className="sets-progress">
                <Layers size={13} /> {gameState.totalCompletedSets} / 13 Set Selesai
              </div>
            </div>
          </div>

          <div className="spotlight-box">
            {gameState.lastGuess ? (
              <div className={`last-guess-card ${gameState.lastGuess.hit ? 'hit' : 'miss'}`}>
                <div className="guess-meta-line">
                  <span>Giliran #{gameState.lastGuess.turnNumber}</span>
                  <span className={`result-pill ${gameState.lastGuess.hit ? 'hit' : 'miss'}`}>
                    {gameState.lastGuess.hit ? 'TEPAT! TEBAK LAGI' : 'SALAH'}
                  </span>
                </div>
                <div className="guess-sentence">
                  <strong>{gameState.lastGuess.askerName}</strong> →{' '}
                  <strong>{gameState.lastGuess.targetName}</strong>:{' '}
                  <span className="asked-card-tag">
                    {RANK_LABELS[gameState.lastGuess.rank]}{' '}
                    <span
                      style={{
                        color: SUIT_META[gameState.lastGuess.suit].isRed
                          ? '#f87171'
                          : '#e2e8f0',
                      }}
                    >
                      {SUIT_META[gameState.lastGuess.suit].symbol}{' '}
                      {SUIT_META[gameState.lastGuess.suit].label}
                    </span>
                  </span>
                </div>
                {gameState.lastGuess.completedSetRank && (
                  <div className="set-banner-inline">
                    <Sparkles size={13} /> Set{' '}
                    {RANK_LABELS[gameState.lastGuess.completedSetRank]} lengkap!
                  </div>
                )}
              </div>
            ) : (
              <div className="last-guess-card neutral">
                <div className="guess-sentence">
                  Permainan dimulai! Giliran pertama:{' '}
                  <strong>{currentTurnPlayer?.name ?? '-'}</strong>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* My Player Dock */}
        {myPlayer && (
          <div className={`player-dock ${isMyTurn ? 'my-turn' : ''}`}>
            <div className="dock-header">
              <div className="dock-identity">
                <span
                  className="avatar-dot sm"
                  style={{ background: AVATAR_HEX[myPlayer.color] }}
                >
                  {myPlayer.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <div className="dock-title-row">
                    <strong>{myPlayer.name} (Kamu)</strong>
                    {isMyTurn ? (
                      <span className="badge badge-turn">GILIRANMU</span>
                    ) : myPlayer.status === 'spectator' ? (
                      <span className="badge badge-spec">SPECTATOR</span>
                    ) : (
                      <span className="badge badge-wait">
                        Menunggu {currentTurnPlayer?.name}
                      </span>
                    )}
                  </div>
                  <div className="muted-text" style={{ fontSize: '0.8rem' }}>
                    {myPlayer.handCount} kartu di tangan · {myPlayer.completedSets.length} set turun
                  </div>
                </div>
              </div>

              <div className="dock-score-area">
                {myPlayer.completedSets.length > 0 && (
                  <div className="my-sets-row">
                    {myPlayer.completedSets.map((s) => (
                      <span key={s.rank} className="set-chip mine">
                        {s.rank} <em>+{s.points}</em>
                      </span>
                    ))}
                  </div>
                )}
                <div className="my-total-score">
                  <span>Skor</span>
                  <strong>{myPlayer.score}</strong>
                </div>
              </div>
            </div>

            {/* Interactive Guess Builder */}
            {myPlayer.status === 'active' && isMyTurn && (
              <div className="guess-builder">
                {!selectedRank ? (
                  <div className="builder-prompt">
                    <HelpCircle size={16} />
                    <span>
                      <strong>Langkah 1:</strong> Klik salah satu angka kartumu di bawah untuk mulai menebak lawan.
                    </span>
                  </div>
                ) : (
                  <div className="builder-controls">
                    <div className="builder-step">
                      <span className="step-label">
                        Tebak <strong>{RANK_LABELS[selectedRank]}</strong> simbol:
                      </span>
                      <div className="suit-buttons">
                        {SUITS.map((suit) => {
                          const meta = SUIT_META[suit];
                          const isValid = validSuitsForSelectedRank.has(suit);
                          const isChosen = selectedSuit === suit;
                          return (
                            <button
                              key={suit}
                              type="button"
                              disabled={!isValid || busy}
                              className={`suit-btn ${isChosen ? 'active' : ''} ${
                                !isValid ? 'owned' : ''
                              }`}
                              onClick={() => setSelectedSuit(suit)}
                              title={
                                isValid
                                  ? `Tanya ${RANK_LABELS[selectedRank]} ${meta.label}`
                                  : 'Sudah kamu miliki (dilarang bluffing)'
                              }
                            >
                              <span
                                className="suit-glyph"
                                style={{ color: meta.isRed ? '#f87171' : '#f1f5f9' }}
                              >
                                {meta.symbol}
                              </span>
                              <span>{meta.label}</span>
                              {!isValid && <small>Milikmu</small>}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedSuit && (
                      <div className="builder-step targets">
                        <span className="step-label">Tanya ke:</span>
                        <div className="quick-targets">
                          {activeOpponents.map((opp) => (
                            <button
                              key={opp.id}
                              type="button"
                              disabled={busy}
                              className="btn btn-primary btn-sm"
                              onClick={() => handleGuessTarget(opp.id)}
                            >
                              <Target size={13} /> {opp.name} ({opp.handCount})
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Hand Cards or Spectator Banner */}
            {myPlayer.status === 'spectator' ? (
              <div className="spectator-dock-banner">
                <Eye size={18} />
                <span>
                  Kartu kamu sudah habis! Kamu menyaksikan sisa permainan hingga semua 13 set selesai. Skor <strong>{myPlayer.score} poin</strong> tetap dihitung.
                </span>
              </div>
            ) : (
              <div className="my-hand-groups">
                {groupedHand.map((group) => {
                  const isRankSelected = selectedRank === group.rank;
                  return (
                    <div
                      key={group.rank}
                      className={`rank-group ${isRankSelected ? 'selected' : ''}`}
                    >
                      <div className="rank-group-cards">
                        {group.cards.map((card) => (
                          <PlayingCard
                            key={`${card.rank}-${card.suit}`}
                            card={card}
                            selected={isRankSelected}
                            onClick={
                              isMyTurn ? () => handleSelectRank(group.rank) : undefined
                            }
                          />
                        ))}
                      </div>
                      <div className="rank-group-label">
                        {RANK_LABELS[group.rank]} ({group.cards.length}/4)
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Sidebar: Deduction History & Activity Log */}
      <aside className="side-panel">
        <div className="side-tabs">
          <button
            type="button"
            className={`side-tab ${sideTab === 'deduction' ? 'active' : ''}`}
            onClick={() => setSideTab('deduction')}
          >
            <History size={15} /> Riwayat Tebakan ({gameState.guessHistory.length})
          </button>
          <button
            type="button"
            className={`side-tab ${sideTab === 'logs' ? 'active' : ''}`}
            onClick={() => setSideTab('logs')}
          >
            <Award size={15} /> Log ({gameState.logs.length})
          </button>
        </div>

        {sideTab === 'deduction' ? (
          <div className="side-content">
            <div className="filter-bar">
              <Filter size={13} />
              <select
                className="filter-select"
                value={rankFilter}
                onChange={(e) => setRankFilter(e.target.value as Rank | 'ALL')}
              >
                <option value="ALL">Semua Angka</option>
                {RANKS.map((r) => (
                  <option key={r} value={r}>
                    Hanya {RANK_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div className="history-list">
              {filteredGuesses.length === 0 ? (
                <div className="empty-side">Belum ada tebakan untuk filter ini.</div>
              ) : (
                filteredGuesses.map((g) => (
                  <div key={g.id} className={`history-item ${g.hit ? 'hit' : 'miss'}`}>
                    <div className="history-top">
                      <span className="history-turn">#{g.turnNumber}</span>
                      <span className={`history-badge ${g.hit ? 'hit' : 'miss'}`}>
                        {g.hit ? 'BENAR' : 'SALAH'}
                      </span>
                    </div>
                    <div className="history-text">
                      <strong>{g.askerName}</strong> tanya <strong>{g.targetName}</strong>:{' '}
                      <span>
                        {RANK_LABELS[g.rank]}{' '}
                        <span style={{ color: SUIT_META[g.suit].isRed ? '#f87171' : '#e2e8f0' }}>
                          {SUIT_META[g.suit].symbol}
                        </span>
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="side-content">
            <div className="history-list">
              {[...gameState.logs].reverse().map((entry) => (
                <div key={entry.id} className={`log-item log-${entry.type}`}>
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Game Over Modal */}
      {gameState.phase === 'game_over' && (
        <div className="modal-backdrop">
          <div className="modal-card gameover-modal">
            <div className="gameover-hero">
              <Trophy size={42} color="#fbbf24" />
              <h2>Permainan Selesai!</h2>
              <p className="muted-text" style={{ margin: 0 }}>
                Seluruh 13 set kartu telah terkumpul.
              </p>
            </div>

            <div className="ranking-list">
              {sortedRanking.map((p, idx) => {
                const isWinner = gameState.winnerIds.includes(p.id);
                return (
                  <div key={p.id} className={`ranking-row ${isWinner ? 'winner' : ''}`}>
                    <div className="ranking-left">
                      <span className="rank-num">#{idx + 1}</span>
                      <span
                        className="avatar-dot sm"
                        style={{ background: AVATAR_HEX[p.color] }}
                      >
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <div className="player-name-line">
                          <strong>{p.name}</strong>
                          {isWinner && <span className="badge badge-win">PEMENANG</span>}
                        </div>
                        <div className="ranking-sets">
                          {p.completedSets.length === 0 ? (
                            <span className="muted-text">Belum ada set</span>
                          ) : (
                            p.completedSets.map((s) => (
                              <span key={s.rank} className="set-chip">
                                {s.rank} <em>+{s.points}</em>
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="ranking-score">{p.score} pt</div>
                  </div>
                );
              })}
            </div>

            <div className="gameover-actions">
              {isHost ? (
                <button
                  className="btn btn-primary"
                  onClick={() =>
                    emitAction('game:restart', { roomId: gameState.roomId }).catch((e) =>
                      onError(e.message)
                    )
                  }
                >
                  <RotateCcw size={16} /> Main Lagi (Kembali ke Lobby)
                </button>
              ) : (
                <span className="pill">Menunggu Host memulai ronde baru...</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
