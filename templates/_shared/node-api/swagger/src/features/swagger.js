import swaggerUi from 'swagger-ui-express';

export const name = 'swagger';

export const spec = {
  openapi: '3.0.3',
  info: { title: '@@APP_NAME@@', version: '0.1.0' },
  paths: {
    '/health': { get: { summary: 'Health check', responses: { 200: { description: 'ok' } } } },
  },
};

export function register(app) {
  app.get('/openapi.json', (_req, res) => res.json(spec));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));
}
