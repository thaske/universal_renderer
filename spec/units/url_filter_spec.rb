# frozen_string_literal: true

require "rails_helper"

RSpec.describe UniversalRenderer::UrlFilter do
  after { UniversalRenderer.config = UniversalRenderer::Configuration.new }

  before { UniversalRenderer.config.filter_parameters = %i[token] }

  it "masks filtered query parameters and keeps the rest" do
    expect(
      described_class.call("https://x.test/r/1?invite_token=abc&tab=qa")
    ).to eq("https://x.test/r/1?invite_token=[FILTERED]&tab=qa")
  end

  it "leaves the fragment alone" do
    expect(described_class.call("https://x.test/r?token=abc#token=def")).to eq(
      "https://x.test/r?token=[FILTERED]#token=def"
    )
  end

  it "returns URLs without a query string unchanged" do
    expect(described_class.call("https://x.test/r/1")).to eq(
      "https://x.test/r/1"
    )
  end

  it "passes nil through" do
    expect(described_class.call(nil)).to be_nil
  end

  it "falls back to the host app's filter_parameters" do
    UniversalRenderer.config.filter_parameters = nil
    allow(Rails.application.config).to receive(:filter_parameters).and_return(
      [:secret]
    )

    expect(
      described_class.call("https://x.test/?client_secret=s&token=t")
    ).to eq("https://x.test/?client_secret=[FILTERED]&token=t")
  end
end
