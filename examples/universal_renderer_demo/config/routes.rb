Rails.application.routes.draw do
  get "up" => "rails/health#show", :as => :rails_health_check
  get "api/message" => "home#show_message"
  root "home#index"
  get "about" => "home#index"
end
