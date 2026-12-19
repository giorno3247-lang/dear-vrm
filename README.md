# local-vrm-agent

デスクトップに住むローカルVRM会話エージェント。  
好きな .vrm モデルを選んで、Ollama のローカルLLMと会話できます。  
VRM Mateがいつまで経ってもリリースされないので自分で作りました。  

- VRMモデル: 設定画面で .vrm ファイルを選択（空欄なら character.vrm、再起動で反映）
- 人格・口調: 設定画面のシステムプロンプトで自由に変更
- LLM: Ollama（既定 gemma3:4b）、モデル・temperature・num_ctx 変更可
- 音声: Irodori TTS（任意）、Whisper 音声入力（任意）
- ゲームモード自動検知、トレイメニュー、ふれあい（右クリック反応）

## モーション

`motions/` フォルダ内の決まったファイル名の FBX（Mixamo形式）を読み込みます。
リポジトリの motions/ は空です。Mixamo等から入手したFBXを、以下のファイル名で置いてください。

| ファイル名 | 用途 |
|---|---|
| `Idle01.fbx` | 待機モーション（基本、常時ループ。無い場合は `Idle.fbx`） |
| `Idle02.fbx`〜`Idle10.fbx` | 待機バリエーション（置いた分だけ、時々ランダムに再生） |
| `Hanging Idle.fbx` | ドラッグで持ち上げている間 |
| `Thinking.fbx` | LLMが考えている間 |
| `Waving.fbx` | ふれあい（右クリック）反応 |
| `Bashful.fbx` | ふれあい（右クリック）反応 |

- 待機モーション以外は、ファイルが無くても起動します（その反応だけ出ません）。
- 環境変数でも上書きできます: `MOTION_PATH` / `HANGING_MOTION_PATH` / `THINKING_MOTION_PATH` / `WAVING_MOTION_PATH` / `BASHFUL_MOTION_PATH`
- 同梱モーションは Mixamo 由来です。公開・再配布する場合は、ライセンスに合うモーションへ差し替えてください。

## 声（Irodori TTS）について

- 返事の読み上げには、別途 Irodori TTS サーバーが必要です。
- 設定画面で変えられるのは、読み上げON/OFF・サーバーURL・ボイス名・seed です。
- モデルや参照音声など、サーバー側の設定はこのアプリからは変えられません。Irodori TTS のマニュアルを参照してください。
- seed は音声合成のシード値です。同じ数字だと声の出方が安定し、変えると抑揚や雰囲気が少し変わります。

## LLM（Ollama）について

- 会話には Ollama が必要です（既定モデル gemma3:4b、設定画面で変更できます）。
- Ollama が入っていない／起動していない場合でも、VRMの表示やモーションは動作します。
- その状態で話しかけると「Ollamaにつながりませんでした。起動してるか確かめてくれませんか？」と表示されます。
