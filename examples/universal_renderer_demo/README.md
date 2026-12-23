# UniversalRenderer demo

A small Rails app that server-renders React with React Router, React Query,
styled-components and Helmet. It uses the gem and npm package from this
repository.

```bash
(cd ../.. && bun install && cd universal-renderer && bun run build)
bin/setup --skip-server
bin/dev
```

- http://localhost:3000 is server-rendered, then hydrated.
- http://localhost:3000/?ssr=off is what visitors get when a render fails.

Bun copies the npm package on install. After you rebuild it, run
`bun install --force` here.

## Production mode

Puma starts the renderer:

```bash
RAILS_ENV=production bin/rails assets:precompile
RAILS_ENV=production bundle exec puma -C config/puma.rb
```

## Where to look

- `app/controllers/home_controller.rb` seeds the data and renders.
- `app/frontend/ssr/render.tsx` is the server render.
- `app/frontend/entrypoints/application.tsx` hydrates the page.
