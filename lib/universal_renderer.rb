# frozen_string_literal: true

require "active_support"
require "active_support/core_ext/module/attribute_accessors"
require "active_support/notifications"
require "universal_renderer/version"
require "universal_renderer/client"
require "universal_renderer/helpers"
require "universal_renderer/renderable"
require "universal_renderer/engine"

module UniversalRenderer
  # Origin of the renderer.
  mattr_accessor :url, default: "http://127.0.0.1:3001"

  # Seconds to wait for a render before the page falls back to client rendering.
  mattr_accessor :timeout, default: 3

  # Raise on a failed render instead of falling back. A fallback page looks
  # normal in a browser, so turn this on in development and test.
  mattr_accessor :raise_on_failure, default: false
end
