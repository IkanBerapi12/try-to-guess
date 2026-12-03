import { Peer, DataConnection } from 'peerjs';
import {
  addPlayer,
  createInitialGameState,
  guessCard,
  removePlayerFromLobby,
  restartToLobby,
  sanitizeStateForPlayer,
  startGame,
} from '@shared/engine/gameEngine';
import { stepBot } from '@shared/engine/botAi';
import { AvatarColor, GameState, Rank, Suit } from '@shared/types';

export interface ActionAck {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

const ROOM_PREFIX = 'tebak-simbol-v1-';
const HOST_BACKUP_KEY = 'tebak_simbol_host_backup_v1';
const BOT_NAMES = ['Bot Detektif', 'Bot Sherlock', 'Bot Cerdas', 'Bot Taktik', 'Bot Mata Elang', 'Bot Master'];

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
};

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function setUrlRoom(roomId: string | null) {
  try {
    const url = new URL(window.location.href);
    if (roomId) url.searchParams.set('room', roomId);
    else url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore outside browser
  }
}

type StateListener = (state: GameState) => void;

class PeerTransport {
  private listeners = new Set<StateListener>();
  private peer: Peer | null = null;
  private isHost = false;
  private hostState: GameState | null = null;
  private hostPlayerId: string | null = null;
  private guestConnections = new Map<string, DataConnection>();
  private connToPlayerId = new Map<string, string>();
  private hostConn: DataConnection | null = null;
  private pendingRequests = new Map<
    string,
    { resolve: (res: ActionAck) => void; reject: (err: Error) => void; timer: number }
  >();
  private botTimer: number | null = null;
  private reqSeq = 0;

  on(event: 'game:state', cb: StateListener) {
    if (event === 'game:state') this.listeners.add(cb);
  }

  off(event: 'game:state', cb: StateListener) {
    if (event === 'game:state') this.listeners.delete(cb);
  }

  private emitLocalState(state: GameState) {
    const cloned = structuredClone(state);
    for (const cb of this.listeners) {
      cb(cloned);
    }
  }

  private broadcastHostState() {
    if (!this.hostState || !this.hostPlayerId) return;
    try {
      sessionStorage.setItem(HOST_BACKUP_KEY, JSON.stringify(this.hostState));
    } catch {
      // ignore storage quota errors
    }

    for (const [connKey, conn] of this.guestConnections.entries()) {
      if (conn.open) {
        const guestPlayerId = this.connToPlayerId.get(connKey) ?? '';
        const sanitized = sanitizeStateForPlayer(this.hostState, guestPlayerId);
        try {
          conn.send({ type: 'state', state: sanitized });
        } catch {
          // ignore closed peer
        }
      }
    }

    const hostView = sanitizeStateForPlayer(this.hostState, this.hostPlayerId);
    this.emitLocalState(hostView);
    this.scheduleBotIfNeeded();
  }

  private scheduleBotIfNeeded() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    const state = this.hostState;
    if (!state || state.phase !== 'playing') return;

    const current = state.players[state.currentTurnIndex];
    if (!current || !current.isBot || current.status !== 'active') return;

    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (!this.hostState) return;
      try {
        if (stepBot(this.hostState)) {
          this.broadcastHostState();
        }
      } catch (err) {
        console.error('Bot step error:', err);
      }
    }, 900);
  }

  destroy() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    for (const req of this.pendingRequests.values()) {
      window.clearTimeout(req.timer);
      req.reject(new Error('Koneksi terputus'));
    }
    this.pendingRequests.clear();

    for (const conn of this.guestConnections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.guestConnections.clear();
    this.connToPlayerId.clear();

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.isHost = false;
    this.hostState = null;
    this.hostPlayerId = null;
  }

  leaveSession() {
    this.destroy();
    sessionStorage.removeItem(HOST_BACKUP_KEY);
    setUrlRoom(null);
  }

  private executeHostAction(
    playerId: string,
    event: string,
    payload: Record<string, unknown>
  ): ActionAck {
    const state = this.hostState;
    if (!state) throw new Error('Room belum aktif');

    switch (event) {
      case 'room:add_bot': {
        if (state.hostId !== playerId) throw new Error('Hanya host yang bisa menambah bot');
        const botId = `bot_${Math.random().toString(36).slice(2, 8)}`;
        const usedNames = new Set(state.players.map((p) => p.name));
        const botName =
          BOT_NAMES.find((n) => !usedNames.has(n)) ?? `Bot ${state.players.length + 1}`;
        addPlayer(state, botId, botName, undefined, true);
        break;
      }
      case 'room:remove_player': {
        const targetId = String(payload.targetPlayerId ?? '');
        removePlayerFromLobby(state, playerId, targetId);
        break;
      }
      case 'game:start': {
        startGame(state, playerId);
        break;
      }
      case 'game:guess': {
        guessCard(
          state,
          playerId,
          String(payload.targetId ?? ''),
          payload.rank as Rank,
          payload.suit as Suit
        );
        break;
      }
      case 'game:restart': {
        restartToLobby(state, playerId);
        break;
      }
      default:
        throw new Error(`Aksi tidak dikenal: ${event}`);
    }

    this.broadcastHostState();
    return {
      ok: true,
      state: sanitizeStateForPlayer(state, playerId),
    };
  }

  private bindGuestConnection(conn: DataConnection) {
    const connKey = conn.peer + '_' + Math.random().toString(36).slice(2, 7);
    this.guestConnections.set(connKey, conn);

    conn.on('data', (raw) => {
      const msg = raw as {
        type?: string;
        reqId?: string;
        event?: string;
        payload?: Record<string, unknown>;
      };
      if (msg?.type !== 'action' || !msg.reqId || !msg.event) return;

      const reply = (res: ActionAck) => {
        try {
          conn.send({ type: 'ack', reqId: msg.reqId, res });
        } catch {
          // ignore
        }
      };

      const state = this.hostState;
      if (!state) {
        reply({ ok: false, error: 'Room tidak aktif' });
        return;
      }

      const payload = msg.payload ?? {};

      try {
        if (msg.event === 'room:join') {
          const roomId = String(payload.roomId ?? '').trim().toUpperCase();
          if (roomId !== state.roomId) throw new Error('Kode room tidak cocok');
          const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
          addPlayer(
            state,
            playerId,
            String(payload.playerName ?? ''),
            payload.color as AvatarColor | undefined,
            false
          );
          this.connToPlayerId.set(connKey, playerId);
          this.broadcastHostState();
          reply({
            ok: true,
            roomId: state.roomId,
            playerId,
            state: sanitizeStateForPlayer(state, playerId),
          });
          return;
        }

        if (msg.event === 'room:rejoin') {
          const roomId = String(payload.roomId ?? '').trim().toUpperCase();
          const playerId = String(payload.playerId ?? '');
          if (roomId !== state.roomId) throw new Error('Kode room tidak cocok');
          const player = state.players.find((p) => p.id === playerId);
          if (!player) throw new Error('Sesi pemain tidak ditemukan di room');
          player.connected = true;
          this.connToPlayerId.set(connKey, playerId);
          this.broadcastHostState();
          reply({
            ok: true,
            roomId: state.roomId,
            playerId,
            state: sanitizeStateForPlayer(state, playerId),
          });
          return;
        }

        const boundPlayerId = this.connToPlayerId.get(connKey);
        if (!boundPlayerId) throw new Error('Belum terautentikasi ke room');
        const res = this.executeHostAction(boundPlayerId, msg.event, payload);
        reply(res);
      } catch (err) {
        reply({ ok: false, error: err instanceof Error ? err.message : 'Aksi gagal' });
      }
    });

    conn.on('close', () => {
      this.guestConnections.delete(connKey);
      const playerId = this.connToPlayerId.get(connKey);
      this.connToPlayerId.delete(connKey);
      if (playerId && this.hostState) {
        const player = this.hostState.players.find((p) => p.id === playerId);
        if (player) {
          player.connected = false;
          this.broadcastHostState();
        }
      }
    });
  }

  private createRoom(payload: Record<string, unknown>): Promise<ActionAck> {
    this.destroy();
    const roomId = generateRoomCode();
    const peerId = `${ROOM_PREFIX}${roomId}`;
    const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;

    return new Promise((resolve, reject) => {
      const peer = new Peer(peerId, { config: ICE_CONFIG });
      this.peer = peer;
      this.isHost = true;
      this.hostPlayerId = playerId;

      const timeout = window.setTimeout(() => {
        this.destroy();
        reject(new Error('Waktu koneksi ke server PeerJS habis. Silakan coba lagi.'));
      }, 15000);

      peer.on('open', () => {
        window.clearTimeout(timeout);
        try {
          const state = createInitialGameState(roomId, playerId);
          addPlayer(
            state,
            playerId,
            String(payload.playerName ?? ''),
            payload.color as AvatarColor | undefined,
            false
          );
          this.hostState = state;
          setUrlRoom(roomId);
          this.broadcastHostState();
          resolve({
            ok: true,
            roomId,
            playerId,
            state: sanitizeStateForPlayer(state, playerId),
          });
        } catch (err) {
          this.destroy();
          reject(err instanceof Error ? err : new Error('Gagal membuat room'));
        }
      });

      peer.on('connection', (conn) => this.bindGuestConnection(conn));
      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        if (!this.hostState) {
          this.destroy();
          reject(new Error(`PeerJS error: ${err.type || err.message}`));
        }
      });
    });
  }

  private restoreHostRoom(savedState: GameState, playerId: string): Promise<ActionAck> {
    this.destroy();
    const roomId = savedState.roomId;
    const peerId = `${ROOM_PREFIX}${roomId}`;

    return new Promise((resolve, reject) => {
      const peer = new Peer(peerId, { config: ICE_CONFIG });
      this.peer = peer;
      this.isHost = true;
      this.hostPlayerId = playerId;

      const timeout = window.setTimeout(() => {
        this.destroy();
        reject(new Error('Waktu pemulihan room host habis'));
      }, 10000);

      peer.on('open', () => {
        window.clearTimeout(timeout);
        this.hostState = savedState;
        const me = savedState.players.find((p) => p.id === playerId);
        if (me) me.connected = true;
        setUrlRoom(roomId);
        this.broadcastHostState();
        resolve({
          ok: true,
          roomId,
          playerId,
          state: sanitizeStateForPlayer(savedState, playerId),
        });
      });

      peer.on('connection', (conn) => this.bindGuestConnection(conn));
      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        if (!this.hostState) {
          this.destroy();
          reject(new Error(`PeerJS error: ${err.type || err.message}`));
        }
      });
    });
  }

  private joinOrRejoinGuest(
    event: 'room:join' | 'room:rejoin',
    payload: Record<string, unknown>
  ): Promise<ActionAck> {
    const roomId = String(payload.roomId ?? '')
      .trim()
      .toUpperCase();
    if (!roomId) return Promise.reject(new Error('Kode room wajib diisi'));

    if (event === 'room:rejoin') {
      try {
        const backupRaw = sessionStorage.getItem(HOST_BACKUP_KEY);
        if (backupRaw) {
          const backup = JSON.parse(backupRaw) as GameState;
          if (backup.roomId === roomId && backup.hostId === payload.playerId) {
            return this.restoreHostRoom(backup, String(payload.playerId));
          }
        }
      } catch {
        // ignore backup error
      }
    }

    this.destroy();
    const hostPeerId = `${ROOM_PREFIX}${roomId}`;

    return new Promise((resolve, reject) => {
      const peer = new Peer({ config: ICE_CONFIG });
      this.peer = peer;
      this.isHost = false;

      const connectTimeout = window.setTimeout(() => {
        this.destroy();
        reject(new Error(`Room "${roomId}" tidak ditemukan. Pastikan host sedang online.`));
      }, 15000);

      peer.on('open', () => {
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          window.clearTimeout(connectTimeout);
          this.sendGuestAction(event, payload)
            .then((res) => {
              setUrlRoom(roomId);
              resolve(res);
            })
            .catch((err) => {
              this.destroy();
              reject(err);
            });
        });

        conn.on('data', (raw) => {
          const msg = raw as { type?: string; state?: GameState; reqId?: string; res?: ActionAck };
          if (msg?.type === 'state' && msg.state) {
            this.emitLocalState(msg.state);
          } else if (msg?.type === 'ack' && msg.reqId && msg.res) {
            const pending = this.pendingRequests.get(msg.reqId);
            if (pending) {
              window.clearTimeout(pending.timer);
              this.pendingRequests.delete(msg.reqId);
              if (msg.res.ok) pending.resolve(msg.res);
              else pending.reject(new Error(msg.res.error || 'Permintaan gagal'));
            }
          }
        });

        conn.on('close', () => {
          for (const req of this.pendingRequests.values()) {
            window.clearTimeout(req.timer);
            req.reject(new Error('Terputus dari host'));
          }
          this.pendingRequests.clear();
        });

        conn.on('error', (err) => {
          window.clearTimeout(connectTimeout);
          reject(new Error(`Error koneksi: ${err.message}`));
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(connectTimeout);
        this.destroy();
        reject(new Error(`Room "${roomId}" tidak terjangkau (${err.type || err.message})`));
      });
    });
  }

  private sendGuestAction(
    event: string,
    payload: Record<string, unknown>
  ): Promise<ActionAck> {
    if (!this.hostConn || !this.hostConn.open) {
      return Promise.reject(new Error('Belum terhubung ke host'));
    }
    this.reqSeq += 1;
    const reqId = `req_${this.reqSeq}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pendingRequests.delete(reqId);
        reject(new Error('Permintaan timeout'));
      }, 12000);
      this.pendingRequests.set(reqId, { resolve, reject, timer });
      this.hostConn!.send({ type: 'action', reqId, event, payload });
    });
  }

  emitAction<T = ActionAck>(
    event: string,
    payload: Record<string, unknown>
  ): Promise<T> {
    if (event === 'room:create') {
      return this.createRoom(payload) as Promise<T>;
    }
    if (event === 'room:join' || event === 'room:rejoin') {
      return this.joinOrRejoinGuest(event, payload) as Promise<T>;
    }
    if (this.isHost) {
      return new Promise((resolve, reject) => {
        try {
          if (!this.hostPlayerId) throw new Error('Sesi host hilang');
          const res = this.executeHostAction(this.hostPlayerId, event, payload);
          resolve(res as T);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Aksi gagal'));
        }
      });
    }
    return this.sendGuestAction(event, payload) as Promise<T>;
  }
}

export const socket = new PeerTransport();

export function emitAction<T = ActionAck>(
  event: string,
  payload: Record<string, unknown>
): Promise<T> {
  return socket.emitAction<T>(event, payload);
}

export function leaveRoomSession(): void {
  socket.leaveSession();
}
