import { useEffect, useMemo, useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  BellOff,
  Check,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Crown,
  Eye,
  EyeOff,
  History,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Send,
  Shield,
  Sparkles,
  Sun,
  Target,
  Trophy,
  User as UserIcon,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  askMatch,
  clearChatAdmin,
  clearHistoryAdmin,
  fetchAdminStats,
  fetchBalls,
  fetchChat,
  fetchHealth,
  fetchLeaderboard,
  fetchMatchDetail,
  fetchMatchHistory,
  fetchMatches,
  fetchMyPredictions,
  login,
  postChat,
  resetMatchAdmin,
  signup,
  simulateBallAdmin,
  submitPrediction,
} from './api/client';
import { useMatchSocket } from './hooks/useMatchSocket';
import { useMatchStore } from './store/useMatchStore';
import {
  TeamBadgeWithCaptain,
  TeamFlagBackground,
  getTeamCaptainLabel,
} from './components/TeamBadgeWithCaptain';
import type { BallEvent, MatchHistoryItem, MatchInfo, PredictionRecord } from './types';

type NavSection =
  | 'home'
  | 'live'
  | 'predictions'
  | 'leaderboard'
  | 'chat'
  | 'ai'
  | 'analytics'
  | 'history'
  | 'profile'
  | 'admin';

type CenterTab = 'live' | 'scorecard' | 'analytics' | 'chat' | 'ai';

const DEFAULT_MATCH_ID = 'demo';

const MATCH_VENUES: Record<string, string> = {
  'IND-AUS': 'Wankhede Stadium, Mumbai',
  'ENG-SA': "Lord's, London",
  'IND-NZ': 'Eden Gardens, Kolkata',
  'PAK-AUS': 'MCG, Melbourne',
  'SA-IND': 'Newlands, Cape Town',
  'NZ-ENG': 'Eden Park, Auckland',
};

function getVenueForMatch(teamA?: string, teamB?: string) {
  if (!teamA || !teamB) return 'Wankhede Stadium, Mumbai';
  return MATCH_VENUES[`${teamA}-${teamB}`] ?? 'International Cricket Stadium';
}

export default function App() {
  const {
    user,
    match,
    scorecard,
    balls,
    leaderboard,
    chatMessages,
    inningsSummary,
    wsStatus,
    notificationsEnabled,
    setAuth,
    logout,
    setMatchData,
    setLeaderboard,
    setChatMessages,
    setInningsSummary,
    setNotificationsEnabled,
  } = useMatchStore();

  const [nav, setNav] = useState<NavSection>('home');
  const [centerTab, setCenterTab] = useState<CenterTab>('live');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [matchId, setMatchId] = useState<string>(DEFAULT_MATCH_ID);
  const [matches, setMatches] = useState<MatchInfo[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adminStats, setAdminStats] = useState<{
    connectedClients: number;
    totalConnectedClients: number;
  } | null>(null);
  const [adminConfirm, setAdminConfirm] = useState<'chat' | 'match' | 'history' | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'emerald' | 'rose' } | null>(null);

  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('krikbuzz_theme');
    return saved ? saved === 'dark' : false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('krikbuzz_theme', dark ? 'dark' : 'light');
  }, [dark]);

  const showToast = (text: string, tone: 'emerald' | 'rose' = 'emerald') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast(null), 3500);
  };

  // Auth modal
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [name, setName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Prediction
  const [selectedBucket, setSelectedBucket] = useState<'0-5' | '6-10' | '11+'>('6-10');
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [analyticsInnings, setAnalyticsInnings] = useState<1 | 2>(1);

  // Chat
  const [chatText, setChatText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  // Ask AI thread
  const [question, setQuestion] = useState('');
  const [qaThread, setQaThread] = useState<Array<{ q: string; a: string }>>([]);
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);

  // Admin & Notifications Popover
  const [healthStatus, setHealthStatus] = useState('unknown');
  const [notifOpen, setNotifOpen] = useState(false);

  useMatchSocket(matchId);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [allMatches, detail, initialBalls, lb, msgs, hist] = await Promise.all([
          fetchMatches(),
          fetchMatchDetail(matchId),
          fetchBalls(matchId, 0),
          fetchLeaderboard(matchId),
          fetchChat(matchId),
          fetchMatchHistory().catch(() => []),
        ]);
        if (!active) return;
        setMatches(allMatches);
        setMatchHistory(hist);
        setMatchData(detail.match, detail.scorecard, initialBalls);
        setLeaderboard(lb);
        setChatMessages(msgs);
        setLoadError(null);
      } catch {
        if (!active) return;
        setLoadError('Server offline — showing cached scorecard.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    const showRightRail =
    nav === 'home' ||
    nav === 'chat' ||
    nav === 'ai' ||
    nav === 'analytics';

  return () => {
      active = false;
    };
  }, [matchId, setChatMessages, setLeaderboard, setMatchData]);

  useEffect(() => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    fetchMyPredictions(matchId).then(setMyPredictions).catch(() => {});
  }, [user, matchId, balls.length]);

  const latestSeq = balls[balls.length - 1]?.seq ?? 0;
  useEffect(() => {
    if (latestSeq !== 1) return;
    let active = true;
    void Promise.all([fetchMatchDetail(matchId), fetchMatches(), fetchMatchHistory()])
      .then(([detail, allMatches, hist]) => {
        if (!active) return;
        setMatches(allMatches);
        setMatchHistory(hist);
        setMatchData(detail.match, detail.scorecard, useMatchStore.getState().balls);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [latestSeq, matchId, setMatchData]);

  const currentInnings = scorecard?.innings ?? 1;
  const currentOver = scorecard ? Math.floor(scorecard.legalBalls / 6) : 0;
  const nextOver = currentOver + 1;

  const inningsBalls = useMemo(
    () => balls.filter((b) => b.innings === currentInnings),
    [balls, currentInnings]
  );

  const lastOverBalls = useMemo(() => {
    if (inningsBalls.length === 0) return [];
    const latestOver = inningsBalls[inningsBalls.length - 1].over;
    return inningsBalls.filter((b) => b.over === latestOver).slice(-6);
  }, [inningsBalls]);

  const last5OversStats = useMemo(() => {
    const minOver = Math.max(0, currentOver - 4);
    const slice = inningsBalls.filter((b) => b.over >= minOver);
    const r = slice.reduce((acc, b) => acc + b.runs + b.extras, 0);
    const w = slice.filter((b) => b.isWicket).length;
    return `${r}/${w}`;
  }, [inningsBalls, currentOver]);

  const innings1Summary = useMemo(() => computeInningsBreakdown(balls, 1), [balls]);
  const innings2Summary = useMemo(() => computeInningsBreakdown(balls, 2), [balls]);
  const activeAnalytics = analyticsInnings === 1 ? innings1Summary : innings2Summary;
  const maxOverRuns = useMemo(
    () => Math.max(...activeAnalytics.overs.map((d) => d.runs), 1),
    [activeAnalytics]
  );

  const filteredBalls = useMemo(
    () => [...balls].reverse().slice(0, 40),
    [balls]
  );

  const rrrDisplay = useMemo(() => {
    if (currentInnings !== 2 || !scorecard?.target) return '—';
    const remRuns = Math.max(0, scorecard.target - scorecard.runs);
    const remBalls = Math.max(1, 120 - scorecard.legalBalls);
    const showRightRail =
    nav === 'home' ||
    nav === 'chat' ||
    nav === 'ai' ||
    nav === 'analytics';

  return ((remRuns * 6) / remBalls).toFixed(2);
  }, [currentInnings, scorecard]);

  const heroStatusText = useMemo(() => {
    if (scorecard?.result) return scorecard.result;
    if (currentInnings === 2 && scorecard?.target) {
      const need = Math.max(0, scorecard.target - scorecard.runs);
      const remBalls = Math.max(0, 120 - scorecard.legalBalls);
      return `${match?.teamB ?? 'AUS'} need ${need} runs from ${remBalls} balls`;
    }
    return `${match?.teamA ?? 'IND'} batting • Over ${scorecard?.overs ?? '0.0'} • ${
      inningsBalls[inningsBalls.length - 1]?.batsman ?? 'Live'
    } on strike`;
  }, [scorecard, currentInnings, match, inningsBalls]);

  const handleNavClick = (section: NavSection) => {
    setNav(section);
    setSidebarOpen(false);
    if (section === 'home' || section === 'live') setCenterTab('live');
    if (section === 'analytics') setCenterTab('analytics');
    if (section === 'chat') setCenterTab('chat');
    if (section === 'ai') setCenterTab('ai');
  };

  useEffect(() => {
    if (nav !== 'admin' || user?.role !== 'ADMIN') return;
    let active = true;
    const loadStats = () => {
      void fetchAdminStats(matchId)
        .then((res) => {
          if (active) setAdminStats(res);
        })
        .catch(() => {});
    };
    loadStats();
    const timer = window.setInterval(loadStats, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [nav, user?.role, matchId]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (authMode === 'signup' && password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    try {
      const res =
        authMode === 'login'
          ? await login(email, password)
          : await signup(email, password, name);
      setAuth(res.token, res.user);
      setAuthOpen(false);
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setName('');
      showToast(`Welcome, ${res.user.name}!`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Authentication failed.';
      setAuthError(msg);
    }
  };

  const handleSubmitPrediction = async () => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    try {
      await submitPrediction(matchId, currentInnings, nextOver, selectedBucket);
      showToast(`Prediction "${selectedBucket}" locked for Over ${nextOver + 1}!`);
      const [lb, mine] = await Promise.all([
        fetchLeaderboard(matchId),
        fetchMyPredictions(matchId),
      ]);
      setLeaderboard(lb);
      setMyPredictions(mine);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not submit prediction.';
      showToast(msg, 'rose');
    }
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthOpen(true);
      return;
    }
    if (!chatText.trim()) return;
    setChatError(null);
    try {
      await postChat(matchId, chatText);
      setChatText('');
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 422) {
        setChatError('Blocked by AI moderation: keep chat respectful.');
        showToast('Blocked by AI moderation (422)', 'rose');
      } else if (status === 429) {
        setChatError('Rate limit: max 5 messages per 10 seconds.');
        showToast('Rate limit exceeded (429)', 'rose');
      } else {
        setChatError('Could not send message.');
      }
    }
  };

  const handleAsk = async (qOverride?: string) => {
    const q = (qOverride ?? question).trim();
    if (!q) return;
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setAsking(true);
    try {
      const ans = await askMatch(matchId, q);
      setQaThread((prev) => [...prev.slice(-5), { q, a: ans }]);
      setQuestion('');
    } catch {
      showToast('Unable to reach Ask the Match.', 'rose');
    } finally {
      setAsking(false);
    }
  };

  const handleVoiceAsk = () => {
    interface SpeechRec {
      lang: string;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    }
    const Ctor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (!Ctor) {
      showToast('Voice input not supported in this browser.', 'rose');
      return;
    }
    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results[0][0].transcript;
      setListening(false);
      void handleAsk(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const toggleNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications not supported here.', 'rose');
      return;
    }
    if (Notification.permission === 'denied') {
      showToast('Notifications blocked in browser settings.', 'rose');
      return;
    }
    if (Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      const granted = perm === 'granted';
      setNotificationsEnabled(granted);
      showToast(granted ? 'Wicket notifications enabled!' : 'Permission not granted.', granted ? 'emerald' : 'rose');
    } else {
      const next = !notificationsEnabled;
      setNotificationsEnabled(next);
      showToast(next ? 'Wicket notifications enabled!' : 'Wicket notifications muted.');
    }
  };

  const sidebarItems: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'live', label: 'Live Matches', icon: Activity },
    { id: 'predictions', label: 'Predictions', icon: Target },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'ai', label: 'AI Assistant', icon: Sparkles },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'history', label: 'Match History', icon: History },
    { id: 'profile', label: 'Profile', icon: UserIcon },
    ...(user?.role === 'ADMIN' ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }] : []),
  ];

  const showRightRail =
    nav === 'home' ||
    nav === 'chat' ||
    nav === 'ai' ||
    nav === 'analytics';

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 dark:bg-[#0B0C0F] dark:text-[#F3F4F6] transition-colors">
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            role="status"
            className={`fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs font-bold shadow-xl ${
              toast.tone === 'rose' ? 'bg-rose-600 text-white' : 'bg-[#F97316] text-[#0B0C0F]'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-[#2C303D] bg-white/95 dark:bg-[#0B0C0F]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((s) => !s)}
              aria-label="Toggle menu"
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#14161C] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="flex items-center gap-2 text-left focus:outline-none"
            >
              <img
                src="/Krikkbuzz.png"
                alt="Krikkbuzz Live"
                className="h-6 sm:h-7 w-auto object-contain dark:hidden"
              />
              <img
                src="/Krikkbuzz-dark.png"
                alt="Krikkbuzz Live"
                className="hidden dark:block h-6 sm:h-7 w-auto object-contain"
              />
              <span className="rounded bg-[#EA580C] px-1.5 py-0.5 text-xs font-bold text-white">
                Live
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#14161C] px-2.5 py-1 text-[11px] font-semibold ${
                wsStatus === 'live'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : wsStatus === 'offline'
                  ? 'text-rose-500'
                  : 'text-amber-500'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-current" />
              {wsStatus === 'live' ? 'Live Data' : wsStatus.toUpperCase()}
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative rounded-lg border border-slate-200 dark:border-[#2C303D] p-1.5 hover:border-[#F97316]"
              >
                {notificationsEnabled ? (
                  <Bell className="h-4 w-4 text-[#F97316]" />
                ) : (
                  <BellOff className="h-4 w-4 text-slate-400" />
                )}
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-rose-500" />
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-3 shadow-xl z-50 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2C303D] pb-2">
                    <span className="font-bold">Wicket Alerts</span>
                    <button
                      type="button"
                      onClick={() => void toggleNotifications()}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        notificationsEnabled
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-slate-200 dark:bg-[#0B0C0F] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {notificationsEnabled ? 'ON' : 'Turn ON'}
                    </button>
                  </div>
                  <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
                    {balls.filter((b) => b.isWicket).length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-slate-400">
                        No wickets fallen yet in this match.
                      </p>
                    ) : (
                      balls
                        .filter((b) => b.isWicket)
                        .reverse()
                        .slice(0, 6)
                        .map((w) => (
                          <div
                            key={w.seq}
                            className="rounded-lg bg-slate-50 dark:bg-[#0B0C0F] p-2 text-[11px]"
                          >
                            <span className="font-bold text-rose-500">WICKET</span> • {w.over}.{w.ballInOver}{' '}
                            — <strong>{w.batsman}</strong> ({w.wicketType ?? 'OUT'})
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle theme"
              className="rounded-lg border border-slate-200 dark:border-[#2C303D] p-1.5 hover:border-[#F97316]"
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setNav('profile')}
                className="flex items-center gap-2 rounded-full border border-slate-200 dark:border-[#2C303D] bg-slate-100 dark:bg-[#14161C] py-1 pl-1.5 pr-3 text-xs font-semibold hover:border-[#F97316]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F97316] text-[11px] font-bold text-[#0B0C0F]">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-bold text-[#0B0C0F] hover:bg-orange-400"
              >
                <LogIn className="h-3.5 w-3.5" /> Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 3-Column Workspace (2-Column on dedicated subpages) */}
      <div
        className={`mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-4 py-4 transition-all duration-200 ${
          showRightRail
            ? sidebarCollapsed
              ? 'lg:grid-cols-[68px_1fr_340px]'
              : 'lg:grid-cols-[220px_1fr_340px]'
            : sidebarCollapsed
              ? 'lg:grid-cols-[68px_1fr]'
              : 'lg:grid-cols-[220px_1fr]'
        }`}
      >
        {/* LEFT SIDEBAR */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } lg:flex lg:flex-col lg:justify-between rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-3 shadow-sm lg:sticky lg:top-[72px] lg:h-fit lg:max-h-[calc(100vh-88px)]`}
        >
          <nav aria-label="Sidebar navigation" className="space-y-1.5">
            {sidebarItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => handleNavClick(id)}
                className={`flex w-full items-center rounded-lg py-2.5 text-[13px] font-semibold transition ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-3' : 'gap-3 px-3'
                } ${
                  nav === id
                    ? 'bg-[#F97316]/12 text-[#F97316] border-l-2 border-[#F97316]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1D2029]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>{label}</span>
              </button>
            ))}
          </nav>
          <div className="hidden lg:block mt-3 pt-3 border-t border-slate-200 dark:border-[#2C303D]">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Show Menu' : 'Hide Menu'}
              className={`flex w-full items-center rounded-lg py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1D2029] hover:text-slate-800 dark:hover:text-slate-200 transition ${
                sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
              }`}
            >
              {sidebarCollapsed ? (
                <ChevronsRight className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <ChevronsLeft className="h-4 w-4 shrink-0" />
                  <span>Hide Menu</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* CENTER COLUMN */}
        <main className="min-w-0 space-y-4">
          {loadError && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
              {loadError}
            </div>
          )}

          {nav === 'predictions' && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold">Predict Next Over (Over {nextOver + 1})</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      10 pts exact bucket • 3 pts adjacent bucket • Locks at first ball of Over {nextOver + 1}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EA580C]/15 px-3 py-1 text-xs font-bold text-[#EA580C]">
                    Innings {currentInnings} • Open
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  {(['0-5', '6-10', '11+'] as const).map((bucket) => {
                    const active = selectedBucket === bucket;
                    return (
                      <button
                        key={bucket}
                        type="button"
                        onClick={() => setSelectedBucket(bucket)}
                        className={`relative rounded-xl border py-4 text-center transition ${
                          active
                            ? 'border-[#EA580C] bg-[#EA580C]/12 text-[#EA580C]'
                            : 'border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F]'
                        }`}
                      >
                        {active && (
                          <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#EA580C] text-white">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        <div className="text-base font-extrabold">{bucket}</div>
                        <div className="text-[11px] text-slate-400">Runs</div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => void handleSubmitPrediction()}
                  className="mt-4 w-full rounded-lg bg-[#EA580C] py-2.5 text-xs font-bold text-white hover:bg-orange-500"
                >
                  Lock Prediction for Over {nextOver + 1}
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 shadow-sm">
                <h3 className="mb-3 text-sm font-bold">Your Prediction History</h3>
                {myPredictions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    No predictions placed yet. Select a bucket above and click Lock Prediction!
                  </p>
                ) : (
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-400">
                      <tr>
                        <th className="py-2">Innings</th>
                        <th className="py-2">Over</th>
                        <th className="py-2">Bucket</th>
                        <th className="py-2">Status</th>
                        <th className="py-2 text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                      {myPredictions.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2">Innings {p.innings}</td>
                          <td className="py-2 font-semibold">Over {p.overNum + 1}</td>
                          <td className="py-2 font-bold">{p.bucket} runs</td>
                          <td className="py-2">
                            {p.scored ? (
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Scored</span>
                            ) : (
                              <span className="font-semibold text-amber-500">Pending</span>
                            )}
                          </td>
                          <td className="py-2 text-right font-extrabold text-[#EA580C]">
                            {p.scored ? `+${p.points ?? 0}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}

          {nav === 'leaderboard' && (
            <section className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 dark:border-[#2C303D] pb-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <Trophy className="h-5 w-5 text-amber-400" /> Live Match Leaderboard
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Updates automatically in real time as each over completes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchLeaderboard(matchId).then(setLeaderboard).catch(() => {})}
                  className="text-xs font-semibold text-[#EA580C] hover:underline"
                >
                  Refresh
                </button>
              </div>

              {leaderboard.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No predictions recorded yet. Head to Predictions to place your first pick!
                </p>
              ) : (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-400">
                    <tr>
                      <th className="py-2 w-12">Rank</th>
                      <th className="py-2">Fan</th>
                      <th className="py-2 text-right">Predictions</th>
                      <th className="py-2 text-right">Total Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                    {leaderboard.map((entry, idx) => (
                      <tr
                        key={entry.userId}
                        className={user?.id === entry.userId ? 'bg-[#EA580C]/10' : ''}
                      >
                        <td className="py-2.5 font-extrabold">#{idx + 1}</td>
                        <td className="py-2.5 font-semibold">
                          {entry.name} {user?.id === entry.userId && <span className="text-[10px] text-[#EA580C]">(You)</span>}
                        </td>
                        <td className="py-2.5 text-right">{entry.predictionsCount}</td>
                        <td className="py-2.5 text-right font-extrabold text-[#EA580C]">{entry.totalPoints} pts</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {nav === 'history' && (
            <section className="space-y-4">
              {/* Current Live Match on Top */}
              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2C303D] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      ● LIVE
                    </span>
                    <h2 className="text-sm font-bold">
                      Current Match — {match?.title ?? 'IND vs AUS'}
                    </h2>
                  </div>
                  <span className="text-sm font-extrabold tabular-nums text-[#F97316]">
                    {scorecard ? `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs} ov)` : 'LIVE'}
                  </span>
                </div>

                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Key Moments (Wickets &amp; Boundaries)
                </h3>
                {balls.filter((b) => b.isWicket || b.runs === 4 || b.runs === 6).length === 0 ? (
                  <p className="py-3 text-xs text-slate-400">No wickets or boundaries yet in this match.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#2C303D]/70 max-h-72 overflow-y-auto">
                    {balls
                      .filter((b) => b.isWicket || b.runs === 4 || b.runs === 6)
                      .reverse()
                      .slice(0, 25)
                      .map((b) => (
                        <CommentaryRow key={b.seq} ball={b} />
                      ))}
                  </div>
                )}
              </div>

              {/* Past Matches History Below */}
              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Completed Matches History</h2>
                  <button
                    type="button"
                    onClick={() => {
                      fetchMatchHistory().then(setMatchHistory).catch(() => {});
                    }}
                    className="text-xs font-semibold text-[#F97316] hover:underline"
                  >
                    Refresh
                  </button>
                </div>

                {matchHistory.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    No completed match cycles recorded yet. Once Innings 2 finishes, the result appears here automatically.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {matchHistory.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold">{item.title}</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(item.finishedAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                          <span>
                            <strong>{item.teamA}:</strong> {item.teamAScore}
                          </span>
                          <span>
                            <strong>{item.teamB}:</strong> {item.teamBScore}
                          </span>
                        </div>
                        <div className="mt-1.5 font-bold text-[#F97316]">{item.result}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {nav === 'live' && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Live Matches</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-500">
                    ● {matches.length || 1} LIVE NOW
                  </span>
                </div>
                {(matches.length > 0 ? matches : match ? [{ ...match, scorecard: scorecard ?? undefined }] : []).map(
                  (m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMatchId(m.id);
                        setNav('home');
                      }}
                      className="flex w-full flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] p-4 text-left transition hover:border-[#EA580C]"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-rose-600 px-2 py-0.5 text-[9px] font-bold text-white">
                            LIVE
                          </span>
                          <span className="text-sm font-bold">{m.title}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#E5E7EB]/60">
                          {m.teamA} vs {m.teamB} • Innings {m.currentInnings} • {getVenueForMatch(m.teamA, m.teamB)}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-lg font-extrabold tabular-nums text-[#EA580C]">
                            {m.scorecard ? `${m.scorecard.runs}/${m.scorecard.wickets} (${m.scorecard.overs})` : 'LIVE'}
                          </div>
                          {m.scorecard && (
                            <div className="text-[11px] text-slate-400">
                              CRR {m.scorecard.runRate.toFixed(2)}
                            </div>
                          )}
                        </div>
                        <span className="rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white">
                          Watch →
                        </span>
                      </div>
                    </button>
                  )
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold">Upcoming Fixtures</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { title: 'ENG vs SA — 2nd T20I', venue: "Lord's, London", time: 'Tomorrow • 7:00 PM' },
                    { title: 'IND vs NZ — T20 Series', venue: 'Eden Gardens, Kolkata', time: 'Sat • 7:30 PM' },
                    { title: 'PAK vs AUS — Night T20', venue: 'MCG, Melbourne', time: 'Sun • 1:30 PM' },
                  ].map((fx) => (
                    <div
                      key={fx.title}
                      className="rounded-lg border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] p-3.5 text-xs space-y-1.5"
                    >
                      <span className="inline-block rounded bg-slate-200 dark:bg-[#1D2029] px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        UPCOMING
                      </span>
                      <div className="font-bold">{fx.title}</div>
                      <div className="text-[11px] text-slate-500">{fx.venue}</div>
                      <div className="text-[11px] font-semibold text-[#EA580C]">{fx.time}</div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {nav === 'profile' && (
            <section className="space-y-4">
              {user ? (
                <>
                  {/* Profile Header Card */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EA580C] text-xl font-black text-white shadow">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-bold">{user.name}</h2>
                          <span className="rounded bg-[#EA580C]/15 px-2 py-0.5 text-[10px] font-bold text-[#EA580C]">
                            {user.role}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#E5E7EB]/70">{user.email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setNav('home');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>

                  {/* 3 Stat Cards */}
                  {(() => {
                    const totalPts = myPredictions.reduce((acc, p) => acc + (p.points ?? 0), 0);
                    const exactHits = myPredictions.filter((p) => p.points === 10).length;
                    const rankIdx = leaderboard.findIndex((e) => e.userId === user.id);
                    return (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Total Points
                          </div>
                          <div className="mt-1 text-2xl font-black tabular-nums text-[#EA580C]">
                            {totalPts} pts
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {rankIdx >= 0 ? `Rank #${rankIdx + 1} on Leaderboard` : 'Unranked so far'}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Predictions Placed
                          </div>
                          <div className="mt-1 text-2xl font-black tabular-nums">
                            {myPredictions.length}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Current Match ({match?.teamA ?? 'IND'} vs {match?.teamB ?? 'AUS'})
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Exact Predictions (10 pts)
                          </div>
                          <div className="mt-1 text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                            {exactHits}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            10 pts exact • 3 pts adjacent
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Full Prediction History Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
                    <h3 className="mb-3 text-sm font-bold">Your Prediction History</h3>
                    {myPredictions.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        You haven&apos;t placed any over predictions in this match yet. Go to Home to predict the next over!
                      </p>
                    ) : (
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-400">
                          <tr>
                            <th className="py-2">Innings</th>
                            <th className="py-2">Over</th>
                            <th className="py-2">Predicted Bucket</th>
                            <th className="py-2">Status</th>
                            <th className="py-2 text-right">Points</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                          {myPredictions.map((p) => (
                            <tr key={p.id}>
                              <td className="py-2">Innings {p.innings}</td>
                              <td className="py-2 font-semibold">Over {p.overNum + 1}</td>
                              <td className="py-2">
                                <span className="rounded bg-slate-100 dark:bg-[#0B0C0F] px-2 py-0.5 font-bold">
                                  {p.bucket} runs
                                </span>
                              </td>
                              <td className="py-2">
                                {p.scored ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Scored</span>
                                ) : (
                                  <span className="text-amber-500 font-semibold">Pending</span>
                                )}
                              </td>
                              <td className="py-2 text-right font-extrabold text-[#EA580C]">
                                {p.scored ? `+${p.points ?? 0}` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Preferences */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold">Preferences</h3>
                      <p className="text-xs text-slate-500">Manage alerts and appearance for this device.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleNotifications}
                        className="rounded-lg border border-slate-200 dark:border-[#2C303D] px-3 py-1.5 text-xs font-semibold hover:border-[#EA580C]"
                      >
                        Wicket Alerts: {notificationsEnabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDark((d) => !d)}
                        className="rounded-lg border border-slate-200 dark:border-[#2C303D] px-3 py-1.5 text-xs font-semibold hover:border-[#EA580C]"
                      >
                        Theme: {dark ? 'Dark' : 'Light'}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-8 text-center shadow-sm">
                  <p className="text-sm font-semibold">Sign in to view your profile &amp; prediction stats</p>
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="mt-3 rounded-lg bg-[#EA580C] px-5 py-2 text-xs font-bold text-white hover:bg-orange-500"
                  >
                    Sign In / Create Account
                  </button>
                </div>
              )}
            </section>
          )}

          {nav === 'admin' && user?.role === 'ADMIN' && (
            <section className="rounded-2xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Shield className="h-4 w-4 text-[#F97316]" /> Admin Control Panel
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Telemetry (2s)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Connected WS Clients ({matchId})
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#F97316]">
                    {adminStats ? adminStats.connectedClients : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Total Active WS Sessions
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                    {adminStats ? adminStats.totalConnectedClients : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Latest Ball Seq
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-500">
                    #{balls[balls.length - 1]?.seq ?? 0}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await simulateBallAdmin(matchId);
                    showToast('Simulated 1 delivery!');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-4 py-2 text-xs font-bold text-[#0B0C0F]"
                >
                  <Zap className="h-4 w-4" /> Simulate Ball
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const h = await fetchHealth();
                    setHealthStatus(h.status);
                    showToast(`Health: ${h.status}`);
                  }}
                  className="rounded-xl border border-slate-300 dark:border-[#2C303D] px-4 py-2 text-xs font-semibold"
                >
                  API Health ({healthStatus})
                </button>
              </div>

              <div className="border-t border-slate-200 dark:border-[#2C303D] pt-4 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                    Data Management
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Clear chat messages, reset the live match, or wipe completed match history.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/25 bg-slate-50 dark:bg-[#0B0C0F] p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Fan Chat</div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Delete all chat messages in current match.
                    </p>
                    {adminConfirm === 'chat' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await clearChatAdmin(matchId);
                            useMatchStore.getState().setChatMessages([]);
                            setAdminConfirm(null);
                            showToast('Fan chat cleared!');
                          }}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminConfirm(null)}
                          className="flex-1 rounded-lg border border-slate-300 dark:border-[#2C303D] py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAdminConfirm('chat')}
                        className="w-full rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition"
                      >
                        Clear Fan Chat
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/25 bg-slate-50 dark:bg-[#0B0C0F] p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Live Match Data</div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Clear balls &amp; predictions and restart at 0/0.
                    </p>
                    {adminConfirm === 'match' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await resetMatchAdmin(matchId);
                            const [detail, ballsRes] = await Promise.all([
                              fetchMatchDetail(matchId),
                              fetchBalls(matchId, 0),
                            ]);
                            useMatchStore.getState().setMatchData(detail.match, detail.scorecard, ballsRes);
                            setAdminConfirm(null);
                            showToast('Match reset to 0/0!');
                          }}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminConfirm(null)}
                          className="flex-1 rounded-lg border border-slate-300 dark:border-[#2C303D] py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAdminConfirm('match')}
                        className="w-full rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition"
                      >
                        Reset Match
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/25 bg-slate-50 dark:bg-[#0B0C0F] p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Match History</div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Delete all completed matches history.
                    </p>
                    {adminConfirm === 'history' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await clearHistoryAdmin();
                            setMatchHistory([]);
                            setAdminConfirm(null);
                            showToast('Match history cleared!');
                          }}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminConfirm(null)}
                          className="flex-1 rounded-lg border border-slate-300 dark:border-[#2C303D] py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAdminConfirm('history')}
                        className="w-full rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition"
                      >
                        Clear History
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* STADIUM HERO MATCH CARD (Only on Home / Chat / AI / Analytics views) */}
          {(nav === 'home' || nav === 'chat' || nav === 'ai' || nav === 'analytics') && (
          <>
          <section
            aria-live="polite"
            className="overflow-hidden rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] shadow-sm"
          >
            <div className="relative overflow-hidden bg-[#14161C] p-4 sm:p-5 text-white">
              <TeamFlagBackground
                teamA={currentInnings === 1 ? match?.teamA ?? 'IND' : match?.teamB ?? 'AUS'}
                teamB={currentInnings === 1 ? match?.teamB ?? 'AUS' : match?.teamA ?? 'IND'}
              />
              <div className="relative z-10 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
                  </span>
                  <span className="font-semibold text-orange-100">
                    {match?.title ?? 'T20 Internationals • IND vs AUS'}
                  </span>
                </div>
                <span className="hidden sm:inline text-[11px] text-slate-300">
                  Venue: {getVenueForMatch(match?.teamA, match?.teamB)}
                </span>
              </div>

              {loading && !scorecard ? (
                <div className="relative z-10 my-6 h-16 animate-pulse rounded-xl bg-white/10" />
              ) : (
                <div className="relative z-10 my-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                    <div className="flex items-center gap-3.5">
                      <TeamBadgeWithCaptain
                        teamCode={currentInnings === 1 ? match?.teamA ?? 'IND' : match?.teamB ?? 'AUS'}
                        flagSide="right"
                      />
                      <div>
                        <div className="text-xs font-bold text-white/90">
                          {currentInnings === 1 ? match?.teamA ?? 'IND' : match?.teamB ?? 'AUS'}
                        </div>
                        <motion.div
                          key={`${scorecard?.runs}-${scorecard?.wickets}`}
                          initial={{ scale: 1.06 }}
                          animate={{ scale: 1 }}
                          className="text-3xl font-black tracking-tight tabular-nums"
                        >
                          {scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0}
                        </motion.div>
                        <div className="text-[11px] text-slate-200">
                          ({scorecard?.overs ?? '0.0'} Overs)
                        </div>
                      </div>
                    </div>

                    <div className="rounded-full border border-white/25 bg-black/50 px-2.5 py-1 text-[11px] font-bold">
                      VS
                    </div>

                    <div className="flex items-center justify-end gap-3.5 text-right">
                      <div>
                        <div className="text-xs font-bold text-white/90">
                          {currentInnings === 1 ? match?.teamB ?? 'AUS' : match?.teamA ?? 'IND'}
                        </div>
                        <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums">
                          {scorecard?.target ? `${scorecard.target - 1}` : 'Yet to bat'}
                        </div>
                        <div className="text-[11px] text-slate-200">
                          {scorecard?.target ? '1st Innings' : 'Innings 2'}
                        </div>
                      </div>
                      <TeamBadgeWithCaptain
                        teamCode={currentInnings === 1 ? match?.teamB ?? 'AUS' : match?.teamA ?? 'IND'}
                        flagSide="left"
                      />
                    </div>
                </div>
              )}

              <div className="relative z-10 mx-auto max-w-md rounded-full border border-[#F97316]/60 bg-[#0B0C0F]/80 px-4 py-1.5 text-center text-xs font-bold text-orange-200">
                {heroStatusText}
              </div>
            </div>

            {/* 5-Metric Strip */}
            <div className="relative z-10 grid grid-cols-5 divide-x divide-slate-200 dark:divide-[#2C303D] border-t border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#1D2029] px-2 py-2.5 text-center">
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">CRR</div>
                <div className="text-sm font-extrabold">{(scorecard?.runRate ?? 0).toFixed(2)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">RRR</div>
                <div className="text-sm font-extrabold">{rrrDisplay}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Target</div>
                <div className="text-sm font-extrabold">{scorecard?.target ?? '—'}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Last 5 Ov</div>
                <div className="text-sm font-extrabold">{last5OversStats}</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Last Over</div>
                <div className="mt-0.5 flex items-center justify-center gap-1 overflow-hidden">
                  {lastOverBalls.length === 0 ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    lastOverBalls.map((b) => <MiniBallDot key={b.seq} ball={b} />)
                  )}
                </div>
              </div>
            </div>
          </section>

          {inningsSummary && (
            <div className="rounded-xl border border-[#F97316]/40 bg-orange-50 dark:bg-[#14161C] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F97316]">
                  Innings {inningsSummary.innings} AI Summary
                </span>
                <button
                  type="button"
                  onClick={() => setInningsSummary(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Dismiss
                </button>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs">
                {inningsSummary.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Center Pill Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: 'live', label: 'Live', icon: Activity },
                { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
                { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                { id: 'chat', label: 'Chat', icon: MessageSquare },
                { id: 'ai', label: 'AI Assistant', icon: Sparkles },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setCenterTab(id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  centerTab === id
                    ? 'bg-[#F97316] text-[#0B0C0F] shadow'
                    : 'border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] text-slate-600 dark:text-[#E5E7EB]/80 hover:border-[#F97316]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {centerTab === 'live' && (
            <section
              aria-label="Live Commentary"
              aria-live="polite"
              className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm"
            >
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 dark:border-[#2C303D] pb-2">
                <h2 className="text-sm font-bold tracking-tight">Ball-by-Ball Commentary</h2>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {scorecard ? `Over ${scorecard.overs}` : 'Live'}
                </span>
              </div>

              {filteredBalls.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Waiting for the next delivery...
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#2C303D]/70">
                  {filteredBalls.map((b, idx) => {
                    const showOverBreak = b.isLegal && b.ballInOver === 6 && idx !== 0;
                    const ovBalls = showOverBreak
                      ? inningsBalls.filter((x) => x.over === b.over)
                      : [];
                    const ovRuns = ovBalls.reduce((s, x) => s + x.runs + x.extras, 0);
                    const showRightRail =
    nav === 'home' ||
    nav === 'chat' ||
    nav === 'ai' ||
    nav === 'analytics';

  return (
                      <div key={b.seq}>
                        {showOverBreak && (
                          <div className="my-2 flex items-center justify-between rounded-md border border-orange-200 dark:border-[#2C303D] bg-[#FFF7ED] dark:bg-[#1D2029] px-3 py-1.5 text-[11px]">
                            <span>
                              <strong>END OF OVER {b.over + 1}</strong> • {ovRuns} runs
                            </span>
                            <span className="font-bold tabular-nums">
                              {currentInnings === 1 ? match?.teamA ?? 'IND' : match?.teamB ?? 'AUS'}{' '}
                              {scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0}
                            </span>
                          </div>
                        )}
                        <CommentaryRow ball={b} />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {centerTab === 'scorecard' && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4">
                <h2 className="mb-3 text-sm font-bold">Batting — Innings {currentInnings}</h2>
                {!scorecard?.battingStats?.length ? (
                  <p className="text-xs text-slate-400">No batting stats yet.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-500 dark:text-[#E5E7EB]/60">
                      <tr>
                        <th className="py-2">Batter</th>
                        <th className="py-2 text-right">R</th>
                        <th className="py-2 text-right">B</th>
                        <th className="py-2 text-right">4s</th>
                        <th className="py-2 text-right">6s</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                      {scorecard.battingStats.map((bat) => (
                        <tr key={bat.name}>
                          <td className="py-2 font-semibold">
                            {bat.name}{' '}
                            {bat.out ? (
                              <span className="text-rose-400">(out)</span>
                            ) : (
                              <span className="text-[#F97316]">*</span>
                            )}
                          </td>
                          <td className="py-2 text-right font-bold">{bat.runs}</td>
                          <td className="py-2 text-right">{bat.balls}</td>
                          <td className="py-2 text-right">{bat.fours}</td>
                          <td className="py-2 text-right">{bat.sixes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4">
                <h2 className="mb-3 text-sm font-bold">Bowling — Innings {currentInnings}</h2>
                {!scorecard?.bowlingStats?.length ? (
                  <p className="text-xs text-slate-400">No bowling stats yet.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-500 dark:text-[#E5E7EB]/60">
                      <tr>
                        <th className="py-2">Bowler</th>
                        <th className="py-2 text-right">O</th>
                        <th className="py-2 text-right">R</th>
                        <th className="py-2 text-right">W</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                      {scorecard.bowlingStats.map((bowl) => (
                        <tr key={bowl.name}>
                          <td className="py-2 font-semibold">{bowl.name}</td>
                          <td className="py-2 text-right">{bowl.overs}</td>
                          <td className="py-2 text-right">{bowl.runsConceded}</td>
                          <td className="py-2 text-right font-bold text-[#F97316]">{bowl.wickets}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}

          {centerTab === 'analytics' && (
            <section className="space-y-4">
              {/* Over-by-Over Runs & Wickets Chart with Innings 1/2 Toggle */}
              <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold">
                      Over-by-Over Runs &amp; Wickets ({analyticsInnings === 1 ? match?.teamA ?? 'IND' : match?.teamB ?? 'AUS'} — {activeAnalytics.overs.length} Overs)
                    </h2>
                    {activeAnalytics.overs.length > 0 && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Highest Over: {maxOverRuns} runs
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAnalyticsInnings(1)}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                        analyticsInnings === 1
                          ? 'bg-[#F97316] text-white'
                          : 'border border-slate-200 dark:border-[#2C303D] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Inn 1 ({match?.teamA ?? 'IND'})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyticsInnings(2)}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                        analyticsInnings === 2
                          ? 'bg-[#2563EB] text-white'
                          : 'border border-slate-200 dark:border-[#2C303D] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Inn 2 ({match?.teamB ?? 'AUS'})
                    </button>
                  </div>
                </div>

                <div className="mb-2 flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F97316]/85" /> Runs
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2563EB]" /> Highest Over
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-600" /> Wicket
                  </span>
                </div>

                {activeAnalytics.overs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Innings {analyticsInnings} has not started yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto pb-2">
                    <div
                      className="flex h-52 items-end gap-2 border-b border-slate-200 dark:border-[#2C303D] pb-2 pt-6"
                      style={{ minWidth: `${Math.max(360, activeAnalytics.overs.length * 36)}px` }}
                    >
                      {activeAnalytics.overs.map((d) => {
                        const isPeak = d.runs === maxOverRuns && maxOverRuns > 0;
                        const barHeight = Math.max(12, Math.round((d.runs / maxOverRuns) * 130));
                        const showRightRail =
    nav === 'home' ||
    nav === 'chat' ||
    nav === 'ai' ||
    nav === 'analytics';

  return (
                          <div
                            key={d.over}
                            className="flex flex-1 min-w-[24px] flex-col items-center gap-1"
                          >
                            <div className="flex h-2.5 items-center justify-center gap-0.5">
                              {Array.from({ length: d.wickets }).map((_, idx) => (
                                <span
                                  key={idx}
                                  title={`${d.wickets} wicket(s)`}
                                  className="h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white dark:ring-[#14161C]"
                                />
                              ))}
                            </div>
                            <span
                              className={`text-[10px] font-bold tabular-nums ${
                                isPeak ? 'text-[#2563EB] dark:text-blue-400' : 'text-[#F97316]'
                              }`}
                            >
                              {d.runs}
                            </span>
                            <div
                              style={{ height: `${barHeight}px` }}
                              className={`w-full max-w-[24px] rounded-t-md transition-all ${
                                isPeak ? 'bg-[#2563EB]' : 'bg-[#F97316]/85'
                              }`}
                            />
                            <span className="whitespace-nowrap text-[10px] text-slate-400">
                              Ov {d.over}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Both Teams Full Batting & Bowling Tables */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TeamInningsAnalyticsCard
                  title={`${match?.teamA ?? 'IND'} Batting & ${match?.teamB ?? 'AUS'} Bowling`}
                  badge="Innings 1"
                  accentColor="text-[#F97316]"
                  data={innings1Summary}
                />
                <TeamInningsAnalyticsCard
                  title={`${match?.teamB ?? 'AUS'} Batting & ${match?.teamA ?? 'IND'} Bowling`}
                  badge="Innings 2"
                  accentColor="text-[#2563EB] dark:text-blue-400"
                  data={innings2Summary}
                />
              </div>
            </section>
          )}

          {centerTab === 'chat' && (
            <section className="rounded-2xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold">Live Fan Chat</h2>
                <span className="text-[11px] text-slate-400">AI Moderated • 5 msgs / 10s</span>
              </div>

              <div className="h-72 space-y-2 overflow-y-auto pr-1">
                {chatMessages.length === 0 ? (
                  <p className="pt-10 text-center text-xs text-slate-400">
                    No messages yet. Start cheering!
                  </p>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-baseline justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#F97316]">{m.userName}: </span>
                        <span>{m.text}</span>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {chatError && <p className="mt-2 text-xs font-semibold text-rose-400">{chatError}</p>}

              <form onSubmit={(e) => void handleChatSubmit(e)} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={user ? 'Cheer for your team...' : 'Sign in to join chat'}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-[#2C303D]/60 bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 text-xs focus:border-[#F97316] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#F97316] px-3.5 py-2 text-[#0B0C0F] hover:bg-orange-400"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </section>
          )}

          {centerTab === 'ai' && (
            <section className="rounded-2xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 space-y-3">
              <h2 className="text-sm font-bold">Ask the Match (AI)</h2>
              <div className="flex flex-wrap gap-1.5">
                {['Who is the top scorer?', 'Current run rate?', 'Who has the most wickets?'].map(
                  (chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void handleAsk(chip)}
                      className="rounded-full border border-slate-300 dark:border-[#2C303D]/60 bg-slate-50 dark:bg-[#0B0C0F] px-2.5 py-1 text-[11px] hover:border-[#F97316]"
                    >
                      {chip}
                    </button>
                  )
                )}
              </div>
              {qaThread.map((item, idx) => (
                <div key={idx} className="space-y-1.5 text-xs">
                  <div className="ml-auto max-w-[85%] rounded-xl bg-[#7C2D12] px-3 py-2 text-white">
                    {item.q}
                  </div>
                  <div className="max-w-[90%] rounded-xl border border-[#2C303D]/60 bg-slate-100 dark:bg-[#0B0C0F] px-3 py-2">
                    <span className="font-bold text-[#F97316]">AI: </span>
                    {item.a}
                  </div>
                </div>
              ))}
            </section>
          )}
          </>
          )}
        </main>

        {/* RIGHT SIDEBAR (Only on Match Centre / Home views) */}
        {showRightRail && (
        <aside className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-tight">Predict Next Over</h2>
              <span className="rounded bg-[#F97316]/15 px-2 py-0.5 text-[10px] font-bold text-[#F97316]">
                Over {nextOver + 1} Open
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#E5E7EB]/70">
              How many runs will {currentInnings === 1 ? match?.teamA ?? 'IND' : match?.teamB ?? 'AUS'} score in Over {nextOver + 1}?
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {(['0-5', '6-10', '11+'] as const).map((bucket) => {
                const active = selectedBucket === bucket;
                const showRightRail =
    nav === 'home' ||
    nav === 'chat' ||
    nav === 'ai' ||
    nav === 'analytics';

  return (
                  <button
                    key={bucket}
                    type="button"
                    onClick={() => setSelectedBucket(bucket)}
                    className={`relative rounded-lg border py-2.5 text-center transition ${
                      active
                        ? 'border-[#F97316] bg-[#F97316]/12 text-[#F97316]'
                        : 'border-slate-200 dark:border-[#2C303D]/60 bg-slate-50 dark:bg-[#0B0C0F] text-slate-700 dark:text-[#E5E7EB]/80'
                    }`}
                  >
                    {active && (
                      <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F97316] text-[#0B0C0F]">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                    <div className="text-sm font-extrabold tabular-nums">{bucket}</div>
                    <div className="text-[10px] text-slate-400">Runs</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleSubmitPrediction()}
              className="mt-3 w-full rounded-lg bg-[#F97316] py-2 text-xs font-bold text-[#0B0C0F] hover:bg-orange-400"
            >
              Lock Prediction
            </button>

            {myPredictions.length > 0 && (
              <div className="mt-3 border-t border-slate-200 dark:border-[#2C303D] pt-2 text-[11px] text-slate-400">
                Latest: Ov {myPredictions[0].overNum + 1} ({myPredictions[0].bucket}) •{' '}
                <span className="text-[#F97316] font-semibold">
                  {myPredictions[0].scored ? `${myPredictions[0].points ?? 0} pts` : 'Pending'}
                </span>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-tight">Leaderboard</h2>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Match Points</span>
            </div>

            {leaderboard.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-400">
                No scored predictions yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                <div className="grid grid-cols-[28px_1fr_auto] px-2 text-[10px] font-semibold text-slate-400">
                  <span>#</span>
                  <span>User</span>
                  <span>Points</span>
                </div>
                {leaderboard.slice(0, 5).map((entry, idx) => (
                  <div
                    key={entry.userId}
                    className="grid grid-cols-[28px_1fr_auto] items-center rounded-lg bg-slate-50 dark:bg-[#0B0C0F]/70 px-2 py-2 text-xs"
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold ${
                        idx === 0
                          ? 'bg-amber-400 text-slate-950'
                          : idx === 1
                          ? 'bg-slate-300 text-slate-950'
                          : idx === 2
                          ? 'bg-amber-700 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="truncate font-semibold">{entry.name}</span>
                    <span className="font-extrabold tabular-nums text-[#F97316]">{entry.totalPoints}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-tight">Ask the Match</h2>
              <span className="text-[10px] font-medium text-slate-400">Grounded Stats</span>
            </div>

            <div className="mb-3 max-h-48 space-y-2 overflow-y-auto text-xs">
              {qaThread.length === 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {['Top scorer?', 'Current run rate?', 'Most wickets?'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void handleAsk(chip)}
                      className="rounded-md border border-slate-200 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#F97316] hover:text-[#F97316]"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              ) : (
                qaThread.slice(-2).map((item, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="ml-auto max-w-[85%] rounded-lg bg-[#7C2D12] px-3 py-2 text-white">
                      {item.q}
                    </div>
                    <div className="rounded-lg border border-[#2C303D]/50 bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2">
                      {item.a}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAsk();
                }}
                placeholder="Ask from match data..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-[#2C303D]/60 bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 text-xs focus:border-[#F97316] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleVoiceAsk}
                aria-label="Voice input"
                className={`rounded-lg border px-2.5 py-2 ${
                  listening
                    ? 'border-rose-500 bg-rose-500/20 text-rose-400'
                    : 'border-slate-300 dark:border-[#2C303D]/60 bg-slate-50 dark:bg-[#0B0C0F]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="button"
                disabled={asking}
                onClick={() => void handleAsk()}
                aria-label="Send question"
                className="rounded-lg bg-[#F97316] px-3 py-2 text-[#0B0C0F] hover:bg-orange-400 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </section>
        </aside>
        )}
      </div>

      {/* Combined Split Auth Modal */}
      {authOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] shadow-2xl grid grid-cols-1 sm:grid-cols-5">
            {/* Left: Split Stadium Banner */}
            <div className="sm:col-span-2 bg-gradient-to-b from-[#2B1810] via-[#14161C] to-[#0B0C0F] p-5 text-white flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm tracking-tight">
                    Krikbuzz{' '}
                    <span className="rounded bg-[#EA580C] px-1.5 py-0.5 text-[11px] text-white">
                      Live
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[9px] font-bold">
                    ● LIVE
                  </span>
                </div>
                <h2 className="mt-5 text-base font-extrabold leading-snug">
                  Join the Live Match Centre
                </h2>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  Predict next-over runs, climb the leaderboard, chat live &amp; ask AI from real match stats.
                </p>
              </div>
              <div className="mt-6 border-t border-white/10 pt-3 space-y-1 text-[11px]">
                <div className="font-bold text-orange-300">
                  {match?.teamA ?? 'IND'} vs {match?.teamB ?? 'AUS'} • {getVenueForMatch(match?.teamA, match?.teamB).split(',')[0]}
                </div>
                <div className="text-slate-400">JWT + BCrypt • Server-enforced roles</div>
              </div>
            </div>

            {/* Right: Segmented Sign In / Create Account Form */}
            <div className="sm:col-span-3 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  {authMode === 'login' ? 'Sign In to Match Centre' : 'Create Fan Account'}
                </h3>
                <button
                  type="button"
                  onClick={() => setAuthOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  Close
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-[#0B0C0F] p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className={`rounded-md py-1.5 transition ${
                    authMode === 'login'
                      ? 'bg-white dark:bg-[#1D2029] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                  }}
                  className={`rounded-md py-1.5 transition ${
                    authMode === 'signup'
                      ? 'bg-white dark:bg-[#1D2029] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-4 space-y-3 text-xs">
                {authMode === 'signup' && (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-lg border border-slate-300 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 text-xs focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 text-xs focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full rounded-lg border border-slate-300 dark:border-[#2C303D] bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 pr-9 text-xs focus:border-[#EA580C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {authMode === 'signup' && (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className={`w-full rounded-lg border bg-slate-50 dark:bg-[#0B0C0F] px-3 py-2 pr-9 text-xs focus:outline-none ${
                          confirmPassword && confirmPassword !== password
                            ? 'border-rose-500 focus:border-rose-500'
                            : 'border-slate-300 dark:border-[#2C303D] focus:border-[#EA580C]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((s) => !s)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {confirmPassword && confirmPassword !== password && (
                      <p className="mt-1 text-[11px] text-rose-500">Passwords do not match</p>
                    )}
                  </div>
                )}
                {authError && <p className="text-xs text-rose-500">{authError}</p>}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#EA580C] py-2.5 text-xs font-bold text-white hover:bg-orange-500"
                >
                  {authMode === 'login' ? 'Sign In to Match Centre' : 'Create Fan Account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MiniBallDot({ ball }: { ball: BallEvent }) {
  const label = ball.isWicket ? 'W' : ball.extraType ? ball.extraType : String(ball.runs);
  const cls = ball.isWicket
    ? 'bg-red-600 text-white'
    : ball.runs === 6
    ? 'bg-[#EA580C] text-white'
    : ball.runs === 4
    ? 'bg-emerald-600 text-white'
    : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200';

  return (
    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${cls}`}>
      {label}
    </span>
  );
}

function CommentaryRow({ ball }: { ball: BallEvent }) {
  const label = ball.isWicket ? 'W' : ball.extraType ? ball.extraType : String(ball.runs);
  const cls = ball.isWicket
    ? 'bg-rose-600 text-white'
    : ball.runs === 4 || ball.runs === 6
    ? 'bg-[#F97316] text-[#0B0C0F]'
    : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200';

  return (
    <div className="flex items-center gap-3 py-2.5 text-xs">
      <span className="w-9 shrink-0 font-mono text-[11px] text-slate-400">
        {ball.over}.{ball.ballInOver}
      </span>
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${cls}`}>
        {label}
      </span>
      <p className="min-w-0 flex-1 text-slate-700 dark:text-[#E5E7EB]/90">
        <span className="font-semibold text-slate-900 dark:text-white">
          {ball.bowler} to {ball.batsman}:{' '}
        </span>
        {ball.commentary ?? 'Updating ball details...'}
      </p>
      <span className="hidden sm:inline shrink-0 text-[10px] text-slate-400">
        {new Date(ball.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </span>
    </div>
  );
}

interface InningsBreakdown {
  runs: number;
  wickets: number;
  oversText: string;
  runRate: string;
  fours: number;
  sixes: number;
  extras: number;
  overs: Array<{ over: number; runs: number; wickets: number }>;
  batting: Array<{ name: string; runs: number; balls: number; fours: number; sixes: number; out: boolean }>;
  bowling: Array<{ name: string; overs: string; runsConceded: number; wickets: number }>;
}

function computeInningsBreakdown(balls: BallEvent[], innings: number): InningsBreakdown {
  const innBalls = balls.filter((b) => b.innings === innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  let extras = 0;

  const overMap = new Map<number, { runs: number; wickets: number }>();
  const batMap = new Map<string, { runs: number; balls: number; fours: number; sixes: number; out: boolean }>();
  const bowlMap = new Map<string, { legal: number; runs: number; wickets: number }>();

  for (const b of innBalls) {
    runs += b.runs + b.extras;
    extras += b.extras;
    if (b.isWicket) wickets += 1;
    if (b.isLegal) legalBalls += 1;
    if (b.runs === 4) fours += 1;
    if (b.runs === 6) sixes += 1;

    const ov = overMap.get(b.over) ?? { runs: 0, wickets: 0 };
    overMap.set(b.over, {
      runs: ov.runs + b.runs + b.extras,
      wickets: ov.wickets + (b.isWicket ? 1 : 0),
    });

    const bat = batMap.get(b.batsman) ?? { runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
    bat.runs += b.runs;
    if (b.isLegal) bat.balls += 1;
    if (b.runs === 4) bat.fours += 1;
    if (b.runs === 6) bat.sixes += 1;
    if (b.isWicket) bat.out = true;
    batMap.set(b.batsman, bat);

    const bowl = bowlMap.get(b.bowler) ?? { legal: 0, runs: 0, wickets: 0 };
    if (b.isLegal) bowl.legal += 1;
    bowl.runs += b.runs + b.extras;
    if (b.isWicket) bowl.wickets += 1;
    bowlMap.set(b.bowler, bowl);
  }

  return {
    runs,
    wickets,
    oversText: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    runRate: legalBalls === 0 ? '0.00' : ((runs * 6) / legalBalls).toFixed(2),
    fours,
    sixes,
    extras,
    overs: Array.from(overMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([ov, v]) => ({ over: ov + 1, runs: v.runs, wickets: v.wickets })),
    batting: Array.from(batMap.entries()).map(([name, s]) => ({ name, ...s })),
    bowling: Array.from(bowlMap.entries()).map(([name, s]) => ({
      name,
      overs: `${Math.floor(s.legal / 6)}.${s.legal % 6}`,
      runsConceded: s.runs,
      wickets: s.wickets,
    })),
  };
}

function TeamInningsAnalyticsCard({
  title,
  badge,
  accentColor,
  data,
}: {
  title: string;
  badge: string;
  accentColor: string;
  data: InningsBreakdown;
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#2C303D] bg-white dark:bg-[#14161C] p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2C303D] pb-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{badge}</span>
          <h3 className="text-xs font-bold">{title}</h3>
        </div>
        <span className={`text-sm font-extrabold tabular-nums ${accentColor}`}>
          {data.runs}/{data.wickets} ({data.oversText})
        </span>
      </div>

      {data.batting.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">Innings not started yet.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-slate-50 dark:bg-[#0B0C0F] p-2">
              <div className="text-[10px] text-slate-400">4s / 6s</div>
              <strong>{data.fours} / {data.sixes}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#0B0C0F] p-2">
              <div className="text-[10px] text-slate-400">CRR</div>
              <strong>{data.runRate}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-[#0B0C0F] p-2">
              <div className="text-[10px] text-slate-400">Extras</div>
              <strong>{data.extras}</strong>
            </div>
          </div>

          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Full Batting
            </div>
            <table className="w-full text-left text-[11px] tabular-nums">
              <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-400">
                <tr>
                  <th className="py-1">Batter</th>
                  <th className="py-1 text-right">R</th>
                  <th className="py-1 text-right">B</th>
                  <th className="py-1 text-right">4s</th>
                  <th className="py-1 text-right">6s</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                {data.batting.map((bat) => (
                  <tr key={bat.name}>
                    <td className="py-1.5 font-semibold">
                      {bat.name}{' '}
                      {bat.out ? (
                        <span className="text-rose-400">(out)</span>
                      ) : (
                        <span className={accentColor}>*</span>
                      )}
                    </td>
                    <td className="py-1.5 text-right font-bold">{bat.runs}</td>
                    <td className="py-1.5 text-right">{bat.balls}</td>
                    <td className="py-1.5 text-right">{bat.fours}</td>
                    <td className="py-1.5 text-right">{bat.sixes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-[#2C303D]">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Full Bowling
            </div>
            <table className="w-full text-left text-[11px] tabular-nums">
              <thead className="border-b border-slate-200 dark:border-[#2C303D] text-slate-400">
                <tr>
                  <th className="py-1">Bowler</th>
                  <th className="py-1 text-right">O</th>
                  <th className="py-1 text-right">R</th>
                  <th className="py-1 text-right">W</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2C303D]/60">
                {data.bowling.map((bowl) => (
                  <tr key={bowl.name}>
                    <td className="py-1.5 font-semibold">{bowl.name}</td>
                    <td className="py-1.5 text-right">{bowl.overs}</td>
                    <td className="py-1.5 text-right">{bowl.runsConceded}</td>
                    <td className={`py-1.5 text-right font-bold ${accentColor}`}>{bowl.wickets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
