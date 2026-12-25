export interface User {
  id: number;
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
}

export interface BowlerStat {
  name: string;
  overs: string;
  runsConceded: number;
  wickets: number;
}

export interface Scorecard {
  matchId: string;
  innings: number;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  legalBalls: number;
  lastSeq: number;
  target?: number | null;
  result?: string | null;
  battingStats?: BatterStat[];
  bowlingStats?: BowlerStat[];
}

export interface MatchInfo {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  status: string;
  currentInnings: number;
  scorecard?: Scorecard;
}

export interface BallEvent {
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: string | null;
  isWicket: boolean;
  wicketType: string | null;
  batsman: string;
  bowler: string;
  commentary: string | null;
  createdAt: string;
  scorecard?: Scorecard;
}

export interface LeaderboardEntry {
  userId: number;
  name: string;
  totalPoints: number;
  predictionsCount: number;
}

export interface PredictionRecord {
  id: number;
  matchId: string;
  innings: number;
  overNum: number;
  bucket: '0-5' | '6-10' | '11+';
  points: number | null;
  scored: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  matchId: string;
  userId: number;
  userName: string;
  text: string;
  createdAt: string;
}

export interface MatchHistoryItem {
  id: number;
  matchId: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAScore: string;
  teamBScore: string;
  result: string;
  finishedAt: string;
}
