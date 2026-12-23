class HomeController < ApplicationController
  # `?ssr=off` shows the client-rendered page a failed render falls back to.
  def index
    return if params[:ssr] == "off"

    add_query_data(["message"], message)
    render_ssr
  end

  def show_message
    render json: message
  end

  private

  def message
    { text: "Hello from Rails", rendered_at: Time.current.iso8601 }
  end
end
