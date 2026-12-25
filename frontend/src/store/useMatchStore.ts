import { create } from 'zustand';
import type { BallEvent, ChatMessage, LeaderboardEntry, MatchInfo, Scorecard, User } from '../types';

const OFFLINE_CACHE_KEY = 'krikbuzz_offline_match_v1';
const AUTH_CACHE_KEY = 'krikbuzz_auth_v1';

interface AuthSnapshot {
  token: string | null;
  user: User | null;
}

function loadAuth(): AuthSnapshot {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY);
    if (raw) return JSON.parse(raw) as AuthSnapshot;
  } catch {
    // ignore
  }
  return { token: null, user: null };
}

function loadOfflineScorecard(): { scorecard: Scorecard | null; balls: BallEvent[] } {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { scorecard: null, balls: [] };
}

interface MatchState {
  token: string | null;
  user: User | null;
  match: MatchInfo | null;
  scorecard: Scorecard | null;
  balls: BallEvent[];
  lastSeq: number;
  leaderboard: LeaderboardEntry[];
  chatMessages: ChatMessage[];
  inningsSummary: { innings: number; highlights: string[] } | null;
  wsStatus: 'connecting' | 'live' | 'reconnecting' | 'offline';
  notificationsEnabled: boolean;

  setAuth: (token: string, user: User) => void;
  logout: () => void;
  setMatchData: (match: MatchInfo, scorecard: Scorecard, balls: BallEvent[]) => void;
  upsertBall: (ball: BallEvent) => void;
  setCommentary: (seq: number, text: string) => void;
  setLeaderboard: (entries: LeaderboardEntry[]) => void;
  setChatMessages: (messages: ChatMessage[]) => void;
  appendChatMessage: (msg: ChatMessage) => void;
  setInningsSummary: (summary: { innings: number; highlights: string[] } | null) => void;
  setWsStatus: (status: 'connecting' | 'live' | 'reconnecting' | 'offline') => void;
  setNotificationsEnabled: (enabled: boolean) => void;
}

const initialAuth = loadAuth();
const initialOffline = loadOfflineScorecard();

export const useMatchStore = create<MatchState>((set, get) => ({
  token: initialAuth.token,
  user: initialAuth.user,
  match: null,
  scorecard: initialOffline.scorecard,
  balls: initialOffline.balls,
  lastSeq: initialOffline.balls.length > 0 ? initialOffline.balls[initialOffline.balls.length - 1].seq : 0,
  leaderboard: [],
  chatMessages: [],
  inningsSummary: null,
  wsStatus: 'connecting',
  notificationsEnabled: typeof Notification !== 'undefined' && Notification.permission === 'granted',

  setAuth: (token, user) => {
    localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify({ token, user }));
    set({ token, user });
  },

  logout: () => {
    localStorage.removeItem(AUTH_CACHE_KEY);
    set({ token: null, user: null });
  },

  setMatchData: (match, scorecard, balls) => {
    const maxSeq = balls.reduce((acc, b) => Math.max(acc, b.seq), 0);
    localStorage.setItem(
      OFFLINE_CACHE_KEY,
      JSON.stringify({ scorecard, balls: balls.slice(-30) })
    );
    set({ match, scorecard, balls, lastSeq: Math.max(maxSeq, scorecard.lastSeq || 0) });
  },

  upsertBall: (ball) => {
    const state = get();
    const isNewMatchReset = ball.seq === 1 && state.lastSeq > 1;
    const baseBalls = isNewMatchReset ? [] : state.balls;
    const exists = baseBalls.some((b) => b.seq === ball.seq);
    const updatedBalls = exists
      ? baseBalls.map((b) => (b.seq === ball.seq ? { ...b, ...ball } : b))
      : [...baseBalls, ball].sort((a, b) => a.seq - b.seq);

    const nextScorecard = ball.scorecard ?? state.scorecard;
    const nextSeq = isNewMatchReset ? 1 : Math.max(state.lastSeq, ball.seq);

    localStorage.setItem(
      OFFLINE_CACHE_KEY,
      JSON.stringify({ scorecard: nextScorecard, balls: updatedBalls.slice(-30) })
    );

    set({
      balls: updatedBalls,
      scorecard: nextScorecard,
      lastSeq: nextSeq,
    });
  },

  setCommentary: (seq, text) => {
    set((state) => ({
      balls: state.balls.map((b) => (b.seq === seq ? { ...b, commentary: text } : b)),
    }));
  },

  setLeaderboard: (leaderboard) => set({ leaderboard }),

  setChatMessages: (chatMessages) => set({ chatMessages }),

  appendChatMessage: (msg) =>
    set((state) => {
      if (state.chatMessages.some((m) => m.id === msg.id)) return state;
      return { chatMessages: [...state.chatMessages.slice(-49), msg] };
    }),

  setInningsSummary: (inningsSummary) => set({ inningsSummary }),

  setWsStatus: (wsStatus) => set({ wsStatus }),

  setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
}));
