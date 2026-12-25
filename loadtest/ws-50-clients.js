import ws from 'k6/ws';
import { check } from 'k6';

export const options = {
  vus: 50,
  duration: '15s',
};

export default function () {
  const url = __ENV.WS_URL || 'ws://localhost:8081/ws?matchId=demo&since=0';
  let lastSeq = 0;
  let receivedBalls = 0;

  const res = ws.connect(url, {}, function (socket) {
    socket.on('message', function (raw) {
      const msg = JSON.parse(raw);
      if (msg.type === 'ball') {
        check(msg, {
          'seq strictly increases': (m) => m.seq > lastSeq,
        });
        lastSeq = msg.seq;
        receivedBalls += 1;
      }
    });

    socket.setTimeout(function () {
      socket.close();
    }, 10000);
  });

  check(res, {
    'WebSocket status is 101': (r) => r && r.status === 101,
    'Received live balls': () => receivedBalls > 0,
  });
}
