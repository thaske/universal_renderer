# frozen_string_literal: true

UniversalRenderer.url = ENV.fetch("SSR_URL", "http://127.0.0.1:3001")

# Shows a failed render as an error page. Turn it on in test too if your tests
# start the renderer.
UniversalRenderer.raise_on_failure = Rails.env.development?

# A failed render falls back to client rendering, which looks normal in a
# browser. Alert on this event, or an outage goes unnoticed.
ActiveSupport::Notifications.subscribe("render.universal_renderer") do |event|
  # StatsD.timing("ssr", event.duration, tags: event.payload.slice(:action, :outcome))
end
