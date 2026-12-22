# frozen_string_literal: true

module UniversalRenderer
  class Engine < ::Rails::Engine
    initializer "universal_renderer.renderable" do
      ActiveSupport.on_load(:action_controller_base) { include UniversalRenderer::Renderable }
    end
  end
end
