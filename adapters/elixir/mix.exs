defmodule DecorumAI.MixProject do
  use Mix.Project

  def project do
    [
      app: :decorum_ai,
      version: "0.0.0",
      elixir: "~> 1.18",
      description: "Conversational AI agents that follow rules",
      elixirc_paths: if(Mix.env() == :test, do: ["lib", "test/support"], else: ["lib"]),
      deps: []
    ]
  end
end
