# local-vrm-agent

デスクトップに住むローカルVRM会話エージェント（汎用版）。
好きな .vrm モデルを選んで、Ollama のローカルLLMと会話できます。

- VRMモデル: 設定画面で .vrm ファイルを選択（空欄なら character.vrm、再起動で反映）
- 人格・口調: 設定画面のシステムプロンプトで自由に変更
- LLM: Ollama（既定 gemma3:4b）、モデル・temperature・num_ctx 変更可
- 音声: Irodori TTS（任意）、Whisper 音声入力（任意）
- ゲームモード自動検知、トレイメニュー、ふれあい（右クリック反応）
