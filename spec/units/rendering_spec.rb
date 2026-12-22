# frozen_string_literal: true

require "rails_helper"
require "rack/test"
require "socket"

# Runs a real controller and layout against a real HTTP server.
RSpec.describe "Server rendering" do # rubocop:disable RSpec/DescribeClass
  include Rack::Test::Methods

  let(:events) { [] }
  let(:requests) { Queue.new }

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
    @server&.close
  end

  def stub_renderer(status, body)
    @server = TCPServer.new("127.0.0.1", 0)
    UniversalRenderer.url = "http://127.0.0.1:#{@server.addr[1]}"
    Thread.new do
      client = @server.accept
      length = 0
      while (line = client.gets) && line != "\r\n"
        length = line.split(":", 2).last.to_i if line.downcase.start_with?("content-length")
      end
      requests << JSON.parse(client.read(length))
      next sleep if status == :hang

      client.write("HTTP/1.1 #{status} X\r\nContent-Length: #{body.bytesize}\r\nConnection: close\r\n\r\n#{body}")
      client.close
    end
  end

  it "emits the rendered page and the query data it was rendered from" do
    stub_renderer(200, { head: "<style>a{}</style>", body: "<p>Hi</p>" }.to_json)

    get "/pages/1"

    expect(last_response.body).to include("<style>a{}</style>", '<div id="app"><p>Hi</p></div>true')
    expect(last_response.body).to include('<script id="ssr-payload" type="application/json">{"react_query":[')
    expect(last_response.body).not_to include("</script><b>")
    expect(requests.pop).to eq(
      "url" => "http://example.org/pages/1",
      "props" => {
        "theme" => "dark",
        "react_query" => [{ "query_key" => ["users", 1], "data" => { "name" => "</script><b>" } }]
      }
    )
    expect(events).to contain_exactly(include(action: "pages#show", outcome: :ok))
  end

  it "falls back to client rendering and reports the renderer's error" do
    stub_renderer(500, { error: "Error: window is not defined" }.to_json)

    get "/pages/1"

    expect(last_response).to be_ok
    expect(last_response.body.strip).to eq('<head></head><div id="app"></div>false')
    expect(events.first).to include(outcome: :http_error)
    expect(events.first[:error].message).to eq("Error: window is not defined")
  end

  it "falls back when the renderer does not answer in time" do
    stub_renderer(:hang, "")
    UniversalRenderer.timeout = 0.1

    get "/pages/1"

    expect(last_response).to be_ok
    expect(events.first).to include(outcome: :timeout)
  end

  it "falls back when the renderer is down or answers with something else" do
    UniversalRenderer.url = "http://127.0.0.1:1"
    get "/pages/1"
    stub_renderer(200, "[]")
    get "/pages/1"

    expect(events.pluck(:outcome)).to eq(%i[error error])
  end

  it "raises instead of falling back when asked to" do
    UniversalRenderer.raise_on_failure = true
    stub_renderer(500, { error: "boom" }.to_json)

    expect { get "/pages/1" }.to raise_error(UniversalRenderer::RenderError, "boom")
  end

  it "keeps query-string secrets out of the event" do
    Rails.application.config.filter_parameters += [:token]
    stub_renderer(200, { body: "" }.to_json)

    get "/pages/1?token=secret", {}, "action_dispatch.parameter_filter" => [:token]

    expect(events.first[:url]).to eq("/pages/1?token=[FILTERED]")
  end
end
