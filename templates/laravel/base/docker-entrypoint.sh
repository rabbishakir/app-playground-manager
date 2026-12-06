#!/bin/sh
set -e
cd /var/www/html
if [ "$DB_CONNECTION" = "sqlite" ]; then
  mkdir -p "$(dirname "$DB_DATABASE")"
  touch "$DB_DATABASE"
  chown www-data:www-data "$(dirname "$DB_DATABASE")" "$DB_DATABASE"
fi
php artisan migrate --force || echo "WARNING: migrations failed (is the database reachable?)"
exec docker-php-entrypoint "$@"
