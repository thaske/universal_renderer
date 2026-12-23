# frozen_string_literal: true

module UniversalRenderer
  # Layout helpers. Each one emits nothing when the page renders on the client.
  #
  # The renderer's HTML is emitted as is: React escapes what it renders. HTML
  # that skips React's escaping must be sanitized where it enters the tree,
  # because pages that render on the client do not pass through here.
  module Helpers
    def ssr?
      ssr_response.present?
    end

    def ssr_head
      ssr_response&.head&.html_safe # rubocop:disable Rails/OutputSafety -- see the module comment
    end

    def ssr_body
      ssr_response&.body&.html_safe # rubocop:disable Rails/OutputSafety -- see the module comment
    end

    # The query data as inert JSON. Hydrate the browser's cache from it with
    # `hydrateReactQuery(JSON.parse(element.textContent), queryClient)`.
    def ssr_payload
      return unless ssr?

      json = ERB::Util.json_escape({ react_query: ssr_query_data }.to_json)
      content_tag(:script, json, { id: "ssr-payload", type: "application/json" }, false)
    end
  end
end
