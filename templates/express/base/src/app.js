import express from 'express';
@@IMPORTS@@

export const features = [
@@USES@@
];

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/', (_req, res) =>
    res.json({ app: '@@APP_NAME@@', template: '@@TEMPLATE@@', features: features.map((f) => f.name) }),
  );

  for (const f of features) f.register?.(app);
  return app;
}
