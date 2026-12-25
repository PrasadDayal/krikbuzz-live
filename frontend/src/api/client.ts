import axios from 'axios';
import { useMatchStore } from '../store/useMatchStore';
import type {
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchHistoryItem,
  MatchInfo,
  PredictionRecord,
  Scorecard,
  User,
} from '../types';

const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
const API_BASE = rawApiUrl ? `${rawApiUrl.replace(/\/$/, '')}/api` : '/api';

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = useMatchStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function signup(email: string, password: string, name: string) {
  const { data } = await api.post<{ token: string; user: User }>('/auth/signup', {
    email,
    password,
    name,
  });
  return data;
}

export async function login(email: string, password: string) {
  const { data } = await api.post<{ token: string; user: User }>('/auth/login', {
    email,
    password,
  });
  return data;
}

export async function fetchMatches() {
  const { data } = await api.get<MatchInfo[]>('/matches');
  return data;
}

export async function fetchMatchHistory() {
  const { data } = await api.get<{ history: MatchHistoryItem[] }>('/matches/history');
  return data.history;
}

export async function fetchMatchDetail(matchId: string) {
  const { data } = await api.get<{ match: MatchInfo; scorecard: Scorecard }>(`/matches/${matchId}`);
  return data;
}

export async function fetchBalls(matchId: string, since = 0) {
  const { data } = await api.get<{ balls: BallEvent[] }>(`/matches/${matchId}/balls`, {
    params: { since },
  });
  return data.balls;
}

export async function submitPrediction(
  matchId: string,
  innings: number,
  over: number,
  bucket: '0-5' | '6-10' | '11+'
) {
  const { data } = await api.post(`/matches/${matchId}/predictions`, {
    innings,
    over,
    bucket,
  });
  return data;
}

export async function fetchHealth() {
  const { data } = await api.get<{ status: string }>('/health');
  return data;
}

export async function fetchMyPredictions(matchId: string) {
  const { data } = await api.get<{ predictions: PredictionRecord[] }>(
    `/matches/${matchId}/predictions/me`
  );
  return data.predictions;
}

export async function fetchLeaderboard(matchId: string) {
  const { data } = await api.get<{ leaderboard: LeaderboardEntry[] }>(
    `/matches/${matchId}/leaderboard`
  );
  return data.leaderboard;
}

export async function fetchChat(matchId: string) {
  const { data } = await api.get<{ messages: ChatMessage[] }>(`/matches/${matchId}/chat`);
  return data.messages;
}

export async function postChat(matchId: string, text: string) {
  const { data } = await api.post<ChatMessage>(`/matches/${matchId}/chat`, { text });
  return data;
}

export async function askMatch(matchId: string, question: string) {
  const { data } = await api.post<{ answer: string }>(`/matches/${matchId}/ask`, { question });
  return data.answer;
}

export async function simulateBallAdmin(matchId: string) {
  const { data } = await api.post(`/matches/${matchId}/simulate`);
  return data;
}

export async function fetchAdminStats(matchId: string) {
  const { data } = await api.get<{
    matchId: string;
    connectedClients: number;
    totalConnectedClients: number;
  }>(`/matches/${matchId}/admin/stats`);
  return data;
}

export async function clearChatAdmin(matchId: string) {
  const { data } = await api.delete<{ status: string }>(`/matches/${matchId}/chat`);
  return data;
}

export async function resetMatchAdmin(matchId: string) {
  const { data } = await api.post<{ status: string }>(`/matches/${matchId}/reset`);
  return data;
}

export async function clearHistoryAdmin() {
  const { data } = await api.delete<{ status: string }>('/matches/history');
  return data;
}
