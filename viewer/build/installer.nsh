!macro customInstall
  MessageBox MB_YESNO "OllamaとGemma3 4Bも一緒にインストールしますか？$\n（会話機能に必要です。後からでも入れられます）" IDNO skipOllama
    ExecWait 'powershell -NoProfile -Command "winget install -e --id Ollama.Ollama --accept-source-agreements --accept-package-agreements; ollama pull gemma3:4b"'
  skipOllama:
!macroend
