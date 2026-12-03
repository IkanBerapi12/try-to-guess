import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, LogOut, Volume2, VolumeX } from 'lucide-react';
import { GameState } from '@shared/types';
import { emitAction, leaveRoomSession, socket } from './socket';
import { sfx } from './sound';
import { Lobby } from './components/Lobby';
import { GameTable } from './components/GameTable';
import { RulesModal } from './components/RulesModal';

const STORAGE_KEY = 'tebak_simbol_session_v1';

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastGuessIdRef = useRef<string | null>(null);
  const lastPhaseRef = useRef<string | null>(null);

  const urlRoom = new URLSearchParams(window.location.search).get('room')?.toUpperCase() ?? '';

  const showError = (msg: string) => {
    setErrorMsg(msg);
    window.setTimeout(() => {
      setErrorMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  useEffect(() => {
    const handleState = (next: GameState) => {
      setGameState(next);

      if (next.lastGuess && next.lastGuess.id !== lastGuessIdRef.current) {
        lastGuessIdRef.current = next.lastGuess.id;
        if (next.lastGuess.completedSetRank) {
          sfx.setComplete();
        } else if (next.lastGuess.hit) {
          sfx.hit();
        } else {
          sfx.miss();
        }
      }

      if (next.phase === 'game_over' && lastPhaseRef.current !== 'game_over') {
        sfx.victory();
      }
      lastPhaseRef.current = next.phase;
    };

    socket.on('game:state', handleState);

    const savedRaw = sessionStorage.getItem(STORAGE_KEY);
    if (savedRaw) {
      try {
        const saved = JSON.parse(savedRaw) as { roomId: string; playerId: string };
        if (saved.roomId && saved.playerId) {
          emitAction<{ ok: boolean; roomId: string; playerId: string; state: GameState }>(
            'room:rejoin',
            saved
          )
            .then((res) => {
              setPlayerId(res.playerId);
              setGameState(res.state);
            })
            .catch(() => {
              sessionStorage.removeItem(STORAGE_KEY);
            });
        }
      } catch {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    }

    return () => {
      socket.off('game:state', handleState);
    };
  }, []);

  const handleSessionReady = (roomId: string, pid: string, state: GameState) => {
    setPlayerId(pid);
    setGameState(state);
    sfx.card();
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ roomId, playerId: pid }));
  };

  const handleLeave = () => {
    leaveRoomSession();
    sessionStorage.removeItem(STORAGE_KEY);
    setGameState(null);
    setPlayerId(null);
  };

  const toggleMute = () => {
    sfx.muted = !muted;
    setMuted(!muted);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">TEBAK SIMBOL</div>
          <span className="brand-sub">Deduction Card Game</span>
        </div>

        <div className="topbar-meta">
          {gameState && (
            <span className="pill">
              Room: <strong style={{ color: '#38bdf8' }}>{gameState.roomId}</strong>
            </span>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => setShowRules(true)}>
            <BookOpen size={15} /> Aturan
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={toggleMute}
            aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          {gameState && (
            <button className="btn btn-ghost btn-sm" onClick={handleLeave}>
              <LogOut size={15} /> Keluar
            </button>
          )}
        </div>
      </header>

      {errorMsg && (
        <div className="toast-error">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <main className="main-content">
        {!gameState || gameState.phase === 'lobby' || !playerId ? (
          <Lobby
            gameState={gameState}
            playerId={playerId}
            initialRoomCode={urlRoom}
            onSessionReady={handleSessionReady}
            onError={showError}
          />
        ) : (
          <GameTable gameState={gameState} playerId={playerId} onError={showError} />
        )}
      </main>

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
}
