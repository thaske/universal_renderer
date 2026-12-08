# frozen_string_literal: true

require "active_support/parameter_filter"

module UniversalRenderer
  # Masks sensitive query parameters in a page URL before it is logged, put in
  # a notification payload, or handed to `config.on_error`. The renderer still
  # receives the real URL; only what leaves the request is filtered.
  #
  # Matches pairs the way Rails' `ActionDispatch::Request#filtered_path` does,
  # so `?invite_token=abc` logs as `?invite_token=[FILTERED]` under the default
  # `:token` filter. Secrets in path segments (`/invites/abc`) are not caught.
  module UrlFilter
    PAIR = /([^&;=]+)=([^&;=]+)/

    module_function

    # @param url [String, nil]
    # @return [String, nil]
    def call(url)
      return url if url.nil?

      string = url.to_s
      query_start = string.index("?")
      return string unless query_start

      fragment_start = string.index("#", query_start) || string.length
      query = string[(query_start + 1)...fragment_start]
      filter = ActiveSupport::ParameterFilter.new(filters)
      filtered =
        query.gsub(PAIR) do
          filter
            .filter(Regexp.last_match(1) => Regexp.last_match(2))
            .first
            .join("=")
        end

      "#{string[..query_start]}#{filtered}#{string[fragment_start..]}"
    end

    # `config.filter_parameters` when set, else the host app's, so a filter added
    # in `filter_parameter_logging.rb` covers SSR logs too.
    def filters
      configured = UniversalRenderer.config.filter_parameters
      return configured unless configured.nil?

      if defined?(Rails) && Rails.respond_to?(:application) && Rails.application
        Rails.application.config.filter_parameters
      else
        []
      end
    end
  end
end
