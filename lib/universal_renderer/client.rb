# frozen_string_literal: true

require "json"
require "net/http"

module UniversalRenderer
  Response = Data.define(:head, :body)

  class RenderError < StandardError
    attr_reader :outcome

    def initialize(message, outcome:)
      @outcome = outcome
      super(message)
    end
  end

  module Client
    # @return [Response]
    # @raise [RenderError]
    def self.render(url, props)
      uri = URI.join(UniversalRenderer.url, "/")
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = uri.scheme == "https"
      http.open_timeout = http.read_timeout = UniversalRenderer.timeout

      response = http.post(uri.path, { url:, props: }.to_json, "Content-Type" => "application/json")
      result = JSON.parse(response.body)
      raise RenderError.new(result["error"], outcome: :http_error) unless response.is_a?(Net::HTTPOK)

      Response.new(head: result["head"].to_s, body: result.fetch("body"))
    rescue RenderError
      raise
    rescue Timeout::Error => e
      raise RenderError.new(e.message, outcome: :timeout)
    rescue StandardError => e # Whatever went wrong, the page can still render on the client.
      raise RenderError.new("#{e.class}: #{e.message}", outcome: :error)
    end
  end
end
