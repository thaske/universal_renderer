# frozen_string_literal: true

require "rack/test"

# A page that renders through a real controller and layout. `events` collects the
# `render.universal_renderer` payloads.
RSpec.shared_context "with an SSR page" do
  include Rack::Test::Methods

  let(:events) { [] }

  let(:app) do
    layout = <<~ERB
      <head><%= ssr_head %><%= ssr_payload %></head><div id="app"><%= ssr_body %></div><%= ssr? %>
    ERB

    Class.new(ActionController::Base) do
      def self.name = "PagesController"
      define_method(:show) do
        add_prop(:theme, "dark")
        add_query_data(["users", 1], { name: "</script><b>" })
        render_ssr
        render inline: layout
      end
    end.action(:show)
  end

  around do |example|
    defaults = [UniversalRenderer.url, UniversalRenderer.timeout, UniversalRenderer.raise_on_failure]
    ActiveSupport::Notifications.subscribed(->(event) { events << event.payload }, "render.universal_renderer") do
      example.run
    end
  ensure
    UniversalRenderer.url, UniversalRenderer.timeout, UniversalRenderer.raise_on_failure = defaults
  end
end
