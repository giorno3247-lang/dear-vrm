# VRMビューワ（最小版）

Phase 3 の第一歩。背景透過・枠なし・最前面の Electron ウィンドウに
VRM を表示し、Mixamo FBX の待機モーションをループ再生する。
クリック透過は既定OFF（トレイメニューでONにできる）。
背景が黒くなる環境向けに、WindowsではGPU合成だけ無効化している
（`disable-gpu-compositing`、WebGL描画自体はGPUのまま。electron#40515対策）。
戻すときは環境変数 `IKA_GPU_COMPOSITING=1`、それでも黒いときの強い
フォールバックは `IKA_DISABLE_HW_ACCEL=1`（全ソフトウェア描画）。

## 起動

```powershell
cd viewer
npm install
npm start
```

- VRMパス既定: `E:\Other\ika_work\re_ikamusume_shape.vrm`（環境変数 `VRM_PATH` で変更可）
- モーション既定: `../motions/Happy_Idle_half_speed.fbx`（環境変数 `MOTION_PATH` で変更可）
- 操作はタスクトレイアイコンの右クリックメニュー（`docs/samples/menu-sample.webp` 準拠）:
  状態表示、チャットを開く、会話リセット（要約だけ残す／完全初期化、確認ダイアログ付き）、
  ゲームモード（自動検知／強制ON／強制OFF）、アバター表示（表示・非表示、
  ふれあいモード、クリック透過、カメラリセット）、設定画面、終了
- 設定画面: ゲーム登録（EXE選択／手入力）、キャラ設定（システムプロンプト編集）、
  VRAMしきい値、モデル、Temperature、num_ctx、アバター表示まわり。
  保存先は `viewer/settings.json`（git管理外）で、保存すると即反映される
- ゲームモード: 登録EXEの起動を5秒間隔で監視し、検知でON（クリック透過＋
  描画20fps制限＋OllamaモデルアンロードでVRAM解放）、終了30秒でOFF。
  VRAM使用量による検知は未接続（しきい値の保存と検知フックのみ用意）
- ふれあいモード: ONのときアバターを右クリックすると（左ドラッグの
  ウィンドウ移動と競合しないよう右クリック）Waving／Bashfulモーションと
  セリフで反応する。セリフ音声は文節に分けず全文を事前合成した
  `assets/fureai/fureai-*.wav`（Irodori、seed 3）を再生する（口パク付き）。
  ゲームモード中は無効
- 吹き出しの表示位置（上／下）は設定画面のアバター表示で選べる
- カメラ操作: 左ドラッグで回転、ホイールでズーム、右ドラッグで移動（パン）。
  クリック透過がONの間はマウス操作がウィンドウを素通りするので、
  カメラを動かすときはトレイメニューでクリック透過をOFFにすること
- テキスト会話: 下部の入力欄から送信すると、Ollama（既定 `http://127.0.0.1:11434`、`gemma3:4b`）の返事が吹き出しに出る。環境変数 `OLLAMA_URL` / `OLLAMA_MODEL` で変更可
- ウェブ検索要約: ニュース・価格など最新情報が要る質問（「調べて」等も）は、
  Bing RSS（失敗時はDuckDuckGo HTML、APIキー不要）で検索し、結果だけを根拠に
  LLMが要約して答える（出典は表示しない）。検索に失敗したら推測せず
  分からないと答える。設定画面の「ウェブ検索」でON/OFF可（既定ON）
- 天気: 一般検索では観光ページ等を引いてしまうため、天気・気温・降水の質問は
  Open-Meteo API（APIキー不要）から予報データを直接取得して答える。
  場所指定が無いときは伊豆市、「○○市の天気」のように地名があればその場所
- 音声入力: 🎤ボタンで録音開始、⏹でもう一度押すと停止して、ローカルWhisper
  （faster-whisper small、常駐プロセス `stt.py`）で文字起こししてそのまま送信する。
  venv既定 `E:\Other\ika_work\whisper-venv`、モデル既定 `E:\Other\ika_work\whisper-models\small`
  （環境変数 `WHISPER_PYTHON` / `WHISPER_MODEL` で変更可）。
  マイクが使えない場合はWindowsの設定→プライバシーとセキュリティ→マイクで
  「デスクトップアプリがマイクにアクセスできるようにする」をONにすること。
  セットアップ: `python -m venv E:\Other\ika_work\whisper-venv` →
  `pip install faster-whisper "av==16.1.0"`（av 17以降はfaster-whisper 1.2.1と非互換）→
  smallモデルを `E:\Other\ika_work\whisper-models\small` へダウンロード
- カメラ初期位置は固定（2026-12-19に調整して保存した位置）。操作しても保存されない。
  トレイメニューの「カメラ位置をリセット」で初期位置に戻る

## 未実装（次以降）

- WebSocket連携（表情・モーション・口パク）
- VRAM使用量によるゲーム検知（しきい値は設定画面で保存済み）
- Steam/Epic/GOGライブラリの自動スキャン
