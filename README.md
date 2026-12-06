# App Playground manager

Self-hosted app template manager: pick a template and add-ons in the browser, and it generates a Docker Compose
project (with per-project databases) under `/srv/projects`, then builds and routes it through Traefik.

* `server.mjs`, `lib/` - zero-dependency Node 22 API + project lifecycle (create, deploy, start, stop, logs, delete)
* `public/` - the web UI
* `templates/` - templates (`<id>/template.json`, `base/`, `addons/<id>/addon.json`) and shared add-ons (`_shared/`)
* `test/engine.test.mjs` - generates every template/add-on combination and checks for unresolved tokens

Run the generator tests with `node test/engine.test.mjs`.
The manager needs the Docker socket and the projects directory mounted; see its compose file on the server.
It has no authentication of its own: put it behind a login (Traefik basic auth or similar).
