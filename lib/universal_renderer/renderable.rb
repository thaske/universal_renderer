# frozen_string_literal: true

module UniversalRenderer
  # Server-renders the current page. Call {#render_ssr} from an action before it
  # renders, and emit the result with {Helpers} in the layout.
  module Renderable
    extend ActiveSupport::Concern

    included do
      helper UniversalRenderer::Helpers
      helper_method :ssr_response, :ssr_query_data
    end

    attr_reader :ssr_response

    def add_prop(key, value)
      ssr_props[key.to_s] = value
    end

    # Seeds a React Query cache entry for the server render and for hydration.
    # `ssr_payload` puts it in the page, so visitors can read it.
    def add_query_data(query_key, data)
      ssr_query_data << { query_key:, data: }
    end

    # Renders the page and returns the response, or nil when the render failed
    # and the page must render on the client.
    #
    # Every call emits `render.universal_renderer` with `:url`, `:action`,
    # `:outcome` (`:ok`, `:http_error`, `:timeout` or `:error`) and `:error`.
    def render_ssr
      event = { url: request.filtered_path, action: "#{controller_name}##{action_name}", outcome: :ok }

      ActiveSupport::Notifications.instrument("render.universal_renderer", event) do
        @ssr_response = Client.render(request.original_url, ssr_props.merge("react_query" => ssr_query_data))
      rescue RenderError => e
        event.merge!(outcome: e.outcome, error: e)
        nil
      end

      raise event[:error] if event[:error] && UniversalRenderer.raise_on_failure

      logger&.error("SSR failed for #{event[:url]}: #{event[:error].message}") if event[:error]
      ssr_response
    end

    private

    def ssr_props
      @ssr_props ||= {}
    end

    def ssr_query_data
      @ssr_query_data ||= []
    end
  end
end
