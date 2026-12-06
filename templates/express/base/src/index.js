import http from 'node:http';
import { createApp, features } from './app.js';

const app = createApp();
const server = http.createServer(app);
for (const f of features) f.attach?.(server);

const port = Number(process.env.PORT || @@PORT@@);
server.listen(port, '0.0.0.0', () => console.log(`@@APP_NAME@@ listening on ${port}`));

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
