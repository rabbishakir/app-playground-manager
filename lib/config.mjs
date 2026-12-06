import path from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;
export const cfg = {
  port: Number(env.PORT || 3000),
  baseDomain: env.BASE_DOMAIN || 'queryskill.com',
  projectsDir: env.PROJECTS_DIR || '/srv/projects',
  proxyNetwork: env.PROXY_NETWORK || 'graphical-dev_proxy',
  certResolver: env.CERT_RESOLVER || 'letsencrypt',
  codeUrl: env.CODE_URL || 'https://code.queryskill.com',
  codeFolderBase: env.CODE_FOLDER_BASE || '/home/coder/project',
  protectUsers: env.PROTECT_USERS || '', // htpasswd line, used for "require login" projects
  pg: {
    container: env.PG_CONTAINER || 'platform-data-postgres-1',
    network: env.PG_NETWORK || 'platform-data_platform_db',
    admin: env.PG_ADMIN || 'platform_admin',
    adminDb: env.PG_ADMIN_DB || 'platform',
  },
  mysql: {
    container: env.MYSQL_CONTAINER || 'mysql-data-mysql-1',
    network: env.MYSQL_NETWORK || 'mysql-data_mysql_private',
  },
  templatesDir: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates'),
  publicDir: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public'),
};
