import React, { useState } from 'react';
import { Bot, Check, Copy, Play, Trash2, Users, Sparkles } from 'lucide-react';
import { AVATAR_COLORS, AVATAR_HEX } from '@shared/cards';
import { AvatarColor, GameState } from '@shared/types';
import { emitAction } from '../socket';

interface LobbyProps {
  gameState: GameState | null;
  playerId: string | null;
  initialRoomCode: string;
  onSessionReady: (roomId: string, playerId: string, state: GameState) => void;
  onError: (msg: string) => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  gameState,
  playerId,
  initialRoomCode,
  onSessionReady,
  onError,
}) => {
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [selectedColor, setSelectedColor] = useState<AvatarColor>('sky');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return onError('Masukkan namamu terlebih dahulu');
    setBusy(true);
    try {
      const res = await emitAction<{
        ok: boolean;
        roomId: string;
        playerId: string;
        state: GameState;
      }>('room:create', {
        playerName: name.trim(),
        color: selectedColor,
      });
      onSessionReady(res.roomId, res.playerId, res.state);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal membuat room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return onError('Masukkan namamu terlebih dahulu');
    if (!joinCode.trim()) return onError('Masukkan kode room');
    setBusy(true);
    try {
      const res = await emitAction<{
        ok: boolean;
        roomId: string;
        playerId: string;
        state: GameState;
      }>('room:join', {
        roomId: joinCode.trim().toUpperCase(),
        playerName: name.trim(),
        color: selectedColor,
      });
      onSessionReady(res.roomId, res.playerId, res.state);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal bergabung ke room');
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = () => {
    if (!gameState) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${gameState.roomId}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  if (gameState && gameState.phase === 'lobby') {
    const isHost = gameState.hostId === playerId;
    return (
      <div className="lobby-wrap">
        <div className="panel-card" style={{ maxWidth: 680, margin: '0 auto' }}>
          <div className="lobby-header-row">
            <div>
              <h2 style={{ margin: 0 }}>
                Kode Room:{' '}
                <span style={{ color: '#38bdf8', letterSpacing: 3 }}>{gameState.roomId}</span>
              </h2>
              <p className="muted-text" style={{ margin: '4px 0 0' }}>
                Bagikan kode atau link undangan ini. Rahasia kartu tiap pemain aman di perangkat masing-masing!
              </p>
            </div>
            <button className="btn btn-ghost" onClick={copyInvite}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Link Disalin!' : 'Salin Link Undangan'}
            </button>
          </div>

          <hr className="divider" />

          <div className="lobby-players-header">
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={18} /> Pemain ({gameState.players.length}/6)
            </h3>
            {isHost && (
              <button
                className="btn btn-ghost btn-sm"
                disabled={gameState.players.length >= 6}
                onClick={() =>
                  emitAction('room:add_bot', { roomId: gameState.roomId }).catch((e) =>
                    onError(e.message)
                  )
                }
              >
                <Bot size={15} /> Tambah AI Bot
              </button>
            )}
          </div>

          <div className="lobby-player-list">
            {gameState.players.map((p) => (
              <div key={p.id} className="lobby-player-row">
                <div className="lobby-player-info">
                  <span
                    className="avatar-dot"
                    style={{ background: AVATAR_HEX[p.color] }}
                  >
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <div className="player-name-line">
                      <strong>{p.name}</strong>
                      {p.id === gameState.hostId && <span className="badge badge-host">HOST</span>}
                      {p.isBot && <span className="badge badge-bot">AI BOT</span>}
                      {p.id === playerId && <span className="badge badge-you">KAMU</span>}
                    </div>
                  </div>
                </div>
                {isHost && p.id !== gameState.hostId && (
                  <button
                    className="btn btn-ghost btn-sm"
                    title="Keluarkan"
                    onClick={() =>
                      emitAction('room:remove_player', {
                        roomId: gameState.roomId,
                        targetPlayerId: p.id,
                      }).catch((e) => onError(e.message))
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="lobby-footer">
            <div className="muted-text" style={{ fontSize: '0.84rem' }}>
              52 Kartu · 4 Kartu Awal · Tanpa Bluffing · Maks 6 Pemain
            </div>
            {isHost ? (
              <button
                className="btn btn-primary"
                disabled={gameState.players.length < 2}
                onClick={() =>
                  emitAction('game:start', { roomId: gameState.roomId }).catch((e) =>
                    onError(e.message)
                  )
                }
              >
                <Play size={16} /> Mulai Permainan ({gameState.players.length}/6)
              </button>
            ) : (
              <span className="pill">Menunggu Host memulai permainan...</span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lobby-wrap">
      <div className="hero-banner">
        <div className="hero-suits" aria-hidden="true">
          <span style={{ color: '#ef4444' }}>♥</span>
          <span style={{ color: '#ef4444' }}>♦</span>
          <span style={{ color: '#e2e8f0' }}>♣</span>
          <span style={{ color: '#e2e8f0' }}>♠</span>
        </div>
        <h1>TEBAK SIMBOL</h1>
        <p>
          Game kartu deduksi 2–6 pemain tanpa server. Tebak simbol kartu lawan, baca petunjuk dari setiap pertanyaan, dan kumpulkan 13 set!
        </p>
      </div>

      <div className="panel-card" style={{ maxWidth: 820, margin: '0 auto 20px' }}>
        <div className="form-grid">
          <div>
            <label className="field-label">Nama Pemain</label>
            <input
              className="text-input"
              maxLength={18}
              placeholder="Contoh: Zhafran"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Warna Profil</label>
            <div className="color-picker">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`color-swatch ${selectedColor === c ? 'active' : ''}`}
                  style={{ background: AVATAR_HEX[c] }}
                  onClick={() => setSelectedColor(c)}
                  aria-label={`Pilih warna ${c}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="lobby-cards-grid">
        <form className="panel-card" onSubmit={handleCreate}>
          <div className="card-kicker">
            <Sparkles size={16} /> HOST ROOM BARU
          </div>
          <h3 style={{ margin: '6px 0 8px' }}>Buat Room Permainan</h3>
          <p className="muted-text" style={{ marginTop: 0, fontSize: '0.88rem' }}>
            Buat room P2P baru, tambah AI Bot untuk main solo, atau bagikan kode room ke maksimal 6 teman.
          </p>
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}>
            {busy ? 'Menghubungkan...' : 'Buat Room Baru'}
          </button>
        </form>

        <form className="panel-card" onSubmit={handleJoin}>
          <div className="card-kicker">GABUNG KE TEMAN</div>
          <h3 style={{ margin: '6px 0 8px' }}>Masuk dengan Kode Room</h3>
          <input
            className="text-input"
            maxLength={6}
            placeholder="KODE ROOM (mis. A7K2M)"
            style={{ textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          />
          <button type="submit" className="btn btn-emerald" disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
            {busy ? 'Menghubungkan...' : 'Gabung Room'}
          </button>
        </form>
      </div>
    </div>
  );
};
