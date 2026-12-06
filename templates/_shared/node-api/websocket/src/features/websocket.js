import { WebSocketServer } from 'ws';

export const name = 'websocket';

export function attach(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (socket) => {
    socket.send('connected');
    socket.on('message', (data) => socket.send(`echo: ${data}`));
  });
}
