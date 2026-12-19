!macro customInstall
  ; User-supplied motions folder. CreateDirectory is a no-op when the
  ; folder already exists, so existing FBX files are never overwritten.
  CreateDirectory "$INSTDIR\resources\motions"
  CreateDirectory "$INSTDIR\resources\timer"
  ; Skip the prompt entirely when Ollama is already installed
  ; (otherwise it nags on every update).
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\Ollama\ollama.exe"
  ${OrIf} ${FileExists} "$PROGRAMFILES64\Ollama\ollama.exe"
  ${OrIf} ${FileExists} "$PROGRAMFILES\Ollama\ollama.exe"
    Goto skipOllama
  ${EndIf}
  MessageBox MB_YESNO "OllamaとGemma3 4Bも一緒にインストールしますか？$\n（会話機能に必要です。後からでも入れられます）" IDNO skipOllama
    ExecWait 'powershell -NoProfile -Command "winget install -e --id Ollama.Ollama --accept-source-agreements --accept-package-agreements; ollama pull gemma3:4b"'
  skipOllama:
!macroend

!macro customRemoveFiles
  ${If} ${isUpdated}
    ; Update: delete the app files but keep resources\motions and resources\timer (user files).
    Delete "$INSTDIR\*.exe"
    Delete "$INSTDIR\*.dll"
    Delete "$INSTDIR\*.pak"
    Delete "$INSTDIR\*.dat"
    Delete "$INSTDIR\*.bin"
    Delete "$INSTDIR\*.json"
    RMDir /r "$INSTDIR\locales"
    Delete "$INSTDIR\resources\app.asar"
    Delete "$INSTDIR\resources\elevate.exe"
    Delete "$INSTDIR\resources\vroid-credentials.json"
  ${Else}
    RMDir /r $INSTDIR
  ${EndIf}
!macroend
