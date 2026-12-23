# frozen_string_literal: true

require "rails_helper"
require "socket"
require "support/ssr_page"
require "universal_renderer/supervisor"

# Rails, the supervisor and the built npm package together. Production runs the
# renderer on Bun by default, whose `node:http` is not Node's.
RSpec.describe "Rendering with the npm package" do
  include_context "with an SSR page"

  let(:fixture) { File.expand_path("../fixtures/renderer.mjs", __dir__) }

  before(:all) do
    unless File.exist?(File.expand_path("../../universal-renderer/dist/index.mjs", __dir__))
      raise "Build the npm package first: cd universal-renderer && bun run build"
    end
  end

  %w[bun node].each do |runtime|
    context "with #{runtime}" do
      let(:port) { Addrinfo.tcp("127.0.0.1", 0).bind { |socket| socket.local_address.ip_port } }
      let(:logs) { Queue.new }
      let(:supervisor) do
        UniversalRenderer::Supervisor.new(
          command: [runtime, fixture],
          port:,
          health_interval: nil,
          logger: ->(message) { logs << message }
        )
      end

      before do
        UniversalRenderer.url = "http://127.0.0.1:#{port}"
        supervisor.start
        wait_until_listening
      end

      after { supervisor.stop }

      def wait_until_listening
        deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 10
        begin
          TCPSocket.new("127.0.0.1", port).close
        rescue Errno::ECONNREFUSED
          raise "renderer did not start" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline

          sleep(0.05)
          retry
        end
      end

      it "renders pages, reports failures and recovers from a render Rails gave up on" do
        get "/pages/1"
        expect(last_response.body).to include("<style>/* dark */</style>")
        expect(last_response.body).to include('<div id="app"><p>/pages/1 users,1 é</p></div>true')

        get "/broken"
        expect(last_response.body).to include('<div id="app"></div>false')
        expect(events.last[:error].message).to eq("Error: window is not defined")

        UniversalRenderer.timeout = 0.1
        get "/slow"
        UniversalRenderer.timeout = 3
        get "/pages/2"

        expect(events.pluck(:outcome)).to eq(%i[ok http_error timeout ok])
        expect(last_response.body).to include("/pages/2")
      end
    end
  end
end
