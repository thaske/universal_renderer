# UniversalRenderer

[![CI](https://img.shields.io/github/actions/workflow/status/thaske/universal_renderer/ci.yml)](https://github.com/thaske/universal_renderer/actions/workflows/ci.yml) [![Gem Version](https://img.shields.io/gem/v/universal_renderer)](https://rubygems.org/gems/universal_renderer) [![NPM Version](https://img.shields.io/npm/v/universal-renderer)](https://www.npmjs.com/package/universal-renderer)

Server-side rendering for Rails apps with a React front end.

A controller sends the page's URL and data to a small Bun or Node process, which
runs your React app and returns HTML for your Rails layout. When that fails for
any reason, the page renders in the browser as it did before.

It has two halves, the `universal_renderer` gem and the `universal-renderer` npm
package. Keep both on the same version.

[Upgrading from 0.9](#upgrading-from-09) · [Demo app](examples/universal_renderer_demo)

## Install

```bash
bundle add universal_renderer
bun add universal-renderer # or npm / yarn
bin/rails generate universal_renderer:install
```

The generator writes the files below, and adds the Puma plugin that runs the
renderer in production. Pass `--frontend-dir=app/client` if your JavaScript is
not in `app/frontend`.

Then add the renderer to `Procfile.dev`, a build script to `package.json`, and
`/ssr-build` to `.gitignore`:

```procfile
ssr: bun app/frontend/ssr/dev.ts
```

```json
"build:ssr": "vite -c vite.config.ssr.mts build"
```

## Render a page

### 1. The controller

```ruby
def show
  article = Article.published.find(params[:id])

  add_query_data(["articles", article.id], article.as_json)
  render_ssr unless current_user
end
```

- `add_query_data(query_key, data)` seeds a React Query entry, for the server
  render and for the browser. Visitors can read it in the page source.
- `add_prop(key, value)` sends anything else the render needs. It stays on the
  server.
- `render_ssr` renders the page. Skip the call to render in the browser.

### 2. The layout

```erb
<head>
  <%= ssr_head %>
  <%= ssr_payload %>
  <%= vite_typescript_tag "application.tsx" %>
</head>
<body>
  <div id="root"><%= ssr_body %></div>
</body>
```

The helpers emit nothing on a page that renders in the browser. `ssr?` tells you
which kind of page it is.

### 3. The render function

`app/frontend/ssr/render.tsx` takes the URL and props and returns HTML:

```tsx
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import type { Render } from "universal-renderer";
import { hydrateReactQuery } from "universal-renderer/react-query";

import { App, queryClient } from "@/App";

const render: Render = async (url, props) => {
  const { pathname, search } = new URL(url);

  try {
    hydrateReactQuery(props, queryClient);
    return {
      body: renderToString(
        <StaticRouter location={pathname + search}>
          <App />
        </StaticRouter>,
      ),
    };
  } finally {
    queryClient.clear();
  }
};

export default render;
```

Return `head` as well for styles, a title or meta tags.

**Renders run one at a time**, so a render may set module state such as a store
or a query client. Reset it in `finally`, because the next render is another
visitor's.

### 4. The browser

```tsx
const root = document.getElementById("root")!;
const payload = document.getElementById("ssr-payload");

if (payload) {
  hydrateReactQuery(JSON.parse(payload.textContent!), queryClient);
  hydrateRoot(root, <Root />);
} else {
  createRoot(root).render(<Root />);
}
```

## Escape HTML inside the render

`ssr_head` and `ssr_body` emit the renderer's HTML as is. React escapes text, but
two things pass through it unchanged:

- `dangerouslySetInnerHTML`. Sanitize that HTML before it reaches React.
- `href` and `src` values. React keeps a `javascript:` URL, so check that links
  from users start with `http://` or `https://`.

Both also apply to pages that render in the browser.

## Configuration

```ruby
# config/initializers/universal_renderer.rb
UniversalRenderer.url = ENV.fetch("SSR_URL", "http://127.0.0.1:3001")
UniversalRenderer.timeout = 3 # seconds before the page falls back
UniversalRenderer.raise_on_failure = Rails.env.development?
```

`raise_on_failure` shows a failed render as an error page with the renderer's
message, instead of a fallback that looks normal.

### Monitor failed renders

A fallback looks normal in a browser, but a crawler may see an empty page. Alert
on this event:

```ruby
ActiveSupport::Notifications.subscribe("render.universal_renderer") do |event|
  StatsD.timing(
    "ssr",
    event.duration,
    tags: event.payload.slice(:action, :outcome),
  )
  Sentry.capture_exception(event.payload[:error]) if event.payload[:error]
end
```

| Key        | Value                                                                               |
| ---------- | ----------------------------------------------------------------------------------- |
| `:action`  | Such as `"articles#show"`                                                           |
| `:url`     | The path and query, filtered by `config.filter_parameters`                          |
| `:outcome` | `:ok`, `:timeout`, `:http_error` (the render threw or is stuck) or `:error` (other) |
| `:error`   | The `UniversalRenderer::RenderError`, when the render failed                        |

### Find data you forgot to seed

A query without seeded data renders its loading state, which is what crawlers
see. List those queries after the render:

```ts
import { queriesWithoutData } from "universal-renderer/react-query";

const missing = queriesWithoutData(queryClient);
if (missing.length) console.warn("Rendered without data:", url, missing);
```

## The renderer

### Browser globals

React does not run effects on the server, but it does run your modules and
component bodies. Code there that reads `window` or `localStorage` fails.

Fix that code where you can. For the rest, the generator writes
`ssr/globals.ts`, a set of stubs that you own. Delete it if you need none.
`server.ts` and `dev.ts` import the app after the stubs, because static imports
run first.

Defining `window` makes `typeof window === "undefined"` false for every library.
One that checks it at import time loses its server API, so import it before the
stubs.

### Styled components

Use `babel-plugin-styled-components` in both Vite configs. Without it, class
names depend on the order modules load, and pages fail to hydrate cleanly after
an edit in development.

### The production build

`vite.config.ssr.mts` builds `ssr-build/server.mjs`, and `assets:precompile` runs
that build. The bundle contains its dependencies, so it runs without
`node_modules`. Keep packages that cannot be bundled, such as native modules, out
with `ssr: { external: ["react-pdf"] }`.

`defineSsrConfig` sets six options that are wrong by default for Rails. Its doc
comment explains them. List only the plugins the render needs, and leave out
`vite-plugin-rails`.

### Running it with Puma

```ruby
# config/puma.rb
if ENV.fetch("RAILS_ENV", "development") == "production"
  plugin :universal_renderer
  universal_renderer inherit_env: %w[SENTRY_DSN] # optional
end
```

Puma starts one renderer per server, not per worker. It restarts the renderer
when it exits, and when `/health` fails three checks in a row, 10 seconds apart.
Once a render has run for more than 10 seconds, `/health` and new renders answer
503, so pages fall back without waiting. The renderer stops with Puma, and a
phased restart picks up a new bundle.

The renderer runs every front-end dependency in your bundle, so it does not get
the app's environment variables. It gets `PATH`, `HOME`, `USER`, `LANG`,
`LC_ALL`, `TZ`, `TMPDIR`, `NODE_ENV`, `NODE_OPTIONS` and `SSR_PORT`. Name any
others in `inherit_env`.

| Option        | Variable      | Default                |
| ------------- | ------------- | ---------------------- |
| `runtime`     | `SSR_RUNTIME` | `bun`                  |
| `bundle`      | `SSR_BUNDLE`  | `ssr-build/server.mjs` |
| `port`        | `SSR_PORT`    | `3001`                 |
| `inherit_env` | (none)        | `[]`                   |

With another app server, run `bun ssr-build/server.mjs` beside it, and restart it
when it exits or `GET /health` stops answering 200.

### Sorbet

```ruby
# sorbet/rbi/shims/universal_renderer.rbi
# typed: true

class ActionController::Base
  include UniversalRenderer::Renderable
end
```

## Upgrading from 0.9

Upgrade the gem and the npm package in the same deploy.

**Before you start**, check whether you need something 1.0 removes:

- **The sanitizer.** If you relied on it, read
  [Escape HTML inside the render](#escape-html-inside-the-render) first. If you
  set `config.sanitize = false`, nothing changes.
- **Streaming.** Pages render in one piece.
- **Parallel renders.** `concurrency` is gone and renders always run one at a
  time. To scale, add servers.
- **CommonJS.** The npm package is ESM only.

**Ruby**

| 0.9                                         | 1.0                                                               |
| ------------------------------------------- | ----------------------------------------------------------------- |
| `UniversalRenderer.configure { \|c\| ... }` | `UniversalRenderer.url =`, `.timeout =`                           |
| `url = nil` to turn SSR off                 | Do not call `render_ssr`                                          |
| `enable_ssr only: :show`                    | Call `render_ssr` in the action                                   |
| `add_prop(a: 1, b: 2)`                      | One `add_prop` call per prop                                      |
| `push_prop(:items, item)`                   | `add_prop(:items, items)`                                         |
| `config.on_error`                           | `event.payload[:error]` in the notification                       |
| Outcome `:not_configured`                   | Removed                                                           |
| `:url` in the notification was a full URL   | It is the path and query                                          |
| `:mode` and `:status` in the notification   | Removed                                                           |
| `config.filter_parameters`                  | `Rails.application.config.filter_parameters`                      |
| `config.render_path`, `.http`, `.scrubber`  | Removed                                                           |
| `ssr_body_attributes`                       | Set the attributes in the layout                                  |
| `UniversalRenderer::Client::Base.call`      | `UniversalRenderer::Client.render`, which raises instead of `nil` |

**JavaScript**

Move the four hooks into one function. `setup` and `prepare` go before the
render, and `cleanup` goes in `finally`:

```text
// 0.9: ssr/config.tsx              // 1.0: ssr/render.tsx
export default {                    const render: Render = async (url, props) => {
  setup: async (url, props) => A,     A;
  prepare: (context) => B,            B;
                                      try {
  render: (context) => C,               return C;
  cleanup: (context) => D,            } finally {
};                                      D;
                                      }
                                    };
```

| 0.9                         | 1.0                                                |
| --------------------------- | -------------------------------------------------- |
| `startServer(config)`       | `startServer(render)`                              |
| `startDevServer({ entry })` | `startDevServer(entry)`                            |
| `createServer(config)`      | `createRenderServer(render)`, a `node:http` server |
| `payload` from `render`     | Removed. `ssr_payload` emits the seeded query data |
| `port` and `paths` options  | `SSR_PORT`. The path is always `/`                 |
| `renderTimeout`             | Removed. Rails stops waiting after its own timeout |

In the browser, the payload was whatever your render returned. It is now
`{ react_query: [...] }`. Pass it to `hydrateReactQuery` instead of `hydrate`.

The Puma plugin and `defineSsrConfig` did not change, except that the renderer no
longer reads `SSR_VERBOSE_ERRORS`. It always sends Rails the error message, and
logs the stack.

## Development

```bash
bundle install && bun install
cd universal-renderer && bun run build && bun run test && bunx tsc --noEmit
cd .. && bundle exec rspec && bundle exec rubocop
```

The specs in `spec/integration` run Rails against the built npm package, on both
Bun and Node.

## License

MIT
