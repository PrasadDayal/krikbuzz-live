import { useEffect, useRef } from 'react';
import { useMatchStore } from '../store/useMatchStore';
import type { BallEvent, ChatMessage, LeaderboardEntry } from '../types';

export function useMatchSocket(matchId: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const since = useMatchStore.getState().lastSeq;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const rawWsUrl = import.meta.env.VITE_WS_URL?.trim();
      const wsBase = rawWsUrl ? rawWsUrl.replace(/\/$/, '') : `${proto}//${window.location.host}/ws`;
      const url = `${wsBase}?matchId=${encodeURIComponent(matchId)}&since=${since}`;

      useMatchStore.getState().setWsStatus(retryRef.current > 0 ? 'reconnecting' : 'connecting');
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        retryRef.current = 0;
        useMatchStore.getState().setWsStatus('live');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const store = useMatchStore.getState();

          if (msg.type === 'ball') {
            const ball = msg as BallEvent;
            store.upsertBall(ball);
            if (
              ball.isWicket &&
              store.notificationsEnabled &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              new Notification(`WICKET! ${ball.batsman} out!`, {
                body: `${ball.bowler} strikes (${ball.wicketType ?? 'OUT'})`,
              });
            }
          } else if (msg.type === 'commentary') {
            store.setCommentary(msg.seq as number, msg.text as string);
          } else if (msg.type === 'chat') {
            store.appendChatMessage(msg as ChatMessage);
          } else if (msg.type === 'leaderboard') {
            store.setLeaderboard(msg.leaderboard as LeaderboardEntry[]);
          } else if (msg.type === 'innings_summary') {
            store.setInningsSummary({
              innings: msg.innings as number,
              highlights: msg.highlights as string[],
            });
          }
        } catch {
          // ignore malformed event
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        useMatchStore.getState().setWsStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(1000 * Math.pow(1.5, retryRef.current), 6000);
        retryRef.current += 1;
        timerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    const handleOnline = () => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        retryRef.current = 0;
        connect();
      }
    };
    const handleOffline = () => {
      useMatchStore.getState().setWsStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      unmounted = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (timerRef.current) clearTimeout(timerRef.current);
      wsRef.current?.close();
    };
  }, [matchId]);
}
