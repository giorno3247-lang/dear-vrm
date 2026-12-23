// Settings window: edits viewer/settings.json through the main process.
const $ = (id) => document.getElementById(id);
let games = [];
let defaultSystemPrompt = '';
let pttKeys = ['ControlRight'];
let pttCapturing = false;
let pttCaptureDown = new Set();
let pttCapturePeak = [];
let pttCaptureCancelled = false;

function renderPttKey() {
  $('ptt-key').textContent = window.PttKeys.labelForKeys(pttKeys);
}

function renderGames() {
  const list = $('game-list');
  list.innerHTML = '';
  if (!games.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'まだ登録がありません';
    list.appendChild(li);
    return;
  }
  games.forEach((game, index) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = game.name || game.exe;
    const exe = document.createElement('span');
    exe.className = 'exe';
    exe.textContent = game.exe;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'danger';
    remove.textContent = '削除';
    remove.addEventListener('click', () => {
      games.splice(index, 1);
      renderGames();
    });
    li.append(name, exe, remove);
    list.appendChild(li);
  });
}

function addGame(name, exe) {
  const cleanExe = String(exe || '').trim();
  if (!cleanExe) return;
  if (games.some((g) => g.exe.toLowerCase() === cleanExe.toLowerCase())) return;
  games.push({ name: String(name || cleanExe.replace(/\.exe$/i, '')).trim(), exe: cleanExe });
  renderGames();
}

async function load() {
  const s = await window.viewerConfig.getSettings();
  defaultSystemPrompt = s.defaultSystemPrompt || '';
  document.querySelectorAll('input[name="gameMode"]').forEach((radio) => {
    radio.checked = radio.value === s.gameMode;
  });
  games = Array.isArray(s.games) ? s.games.map((g) => ({ ...g })) : [];
  renderGames();
  $('vram-on').value = s.vramThresholdOnGB;
  $('vram-off').value = s.vramThresholdOffGB;
  $('system-prompt').value = s.systemPrompt || '';
  $('vrm-path').value = s.vrmPath || '';
  $('weather-place').value = s.weatherPlace || '';
  const timerLines = s.timerLines || {};
  $('line-alarm').value = timerLines.alarm || '';
  $('line-time').value = timerLines.time || '';
  $('line-break').value = timerLines.break || '';
  $('line-work').value = timerLines.work || '';
  $('line-done').value = timerLines.done || '';
  const fureaiLines = Array.isArray(s.fureaiLines) ? s.fureaiLines : [];
  for (let i = 0; i < 4; i++) $('line-fureai-' + i).value = fureaiLines[i] || '';
  $('tts-enabled').checked = s.ttsEnabled !== false;
  $('tts-url').value = s.ttsUrl || '';
  $('tts-voice').value = s.ttsVoice || '';
  $('tts-seed').value = s.ttsSeed ?? 3;
  $('tts-server-dir').value = s.ttsServerDir || '';
  $('tts-auto-start').checked = !!s.ttsAutoStart;
  $('tts-auto-stop').checked = !!s.ttsAutoStop;
  $('whisper-model').value = s.whisperModel || 'base';
  $('ptt-enabled').checked = !!s.pttEnabled;
  pttKeys = window.PttKeys.normalizePttKeys(s.pttKeys, s.pttKey);
  renderPttKey();
  refreshWhisperStatus();
  document.querySelectorAll('input[name="ollamaStartup"]').forEach((radio) => {
    radio.checked = radio.value === (s.ollamaStartup || 'ask');
  });
  $('model').value = s.model || '';
  $('temperature').value = s.temperature;
  $('temperature-value').textContent = Number(s.temperature).toFixed(2);
  $('num-ctx').value = s.numCtx;
  $('avatar-visible').checked = !!s.avatarVisible;
  document.querySelectorAll('input[name="fps"]').forEach((r) => { r.checked = Number(r.value) === (s.fps ?? 45); });
  $('brightness').value = s.brightness ?? 1.2;
  $('brightness-value').textContent = Number($('brightness').value).toFixed(2);
  $('perch-sit').value = -(s.perchSitOffset ?? 255);
  $('perch-sit-value').textContent = $('perch-sit').value;
  $('perch-lounge').value = -(s.perchLoungeOffset ?? 110);
  $('perch-lounge-value').textContent = $('perch-lounge').value;
  $('fureai').checked = !!s.fureaiMode;
  $('click-through').checked = !!s.clickThrough;
  $('shadow').checked = s.shadow !== false;
  $('always-on-top').checked = s.alwaysOnTop !== false;
  $('muted').checked = !!s.muted;
  $('chatbar-visible').checked = s.chatbarVisible !== false;
  document.querySelectorAll('input[name="windowSize"]').forEach((r) => { r.checked = r.value === (s.windowSize || 'medium'); });
  $('font-path').value = s.fontPath || '';
  $('vroid-client-id').value = s.vroidClientId || '';
  $('vroid-client-secret').value = s.vroidClientSecret || '';
  $('vroid-status').textContent = s.vroidConnected ? 'ログイン済みです。' : '未ログインです。';
  if (s.vroidEmbedded) { $('vroid-hint').textContent = '利用にはpixiv IDが必要です。「VRoid Hubにログイン」を押すとブラウザが起動するので、pixiv IDでログインして連携を許可してください。'; document.querySelectorAll('#vroid-section label[for^="vroid-client"], #vroid-client-id, #vroid-client-secret').forEach((el)=>el.style.display='none'); }
  $('web-search').checked = s.webSearch !== false;
  document.querySelectorAll('input[name="chatPosition"]').forEach((radio) => {
    radio.checked = radio.value === (s.chatPosition || 'bottom');
  });
  document.querySelectorAll('input[name="bubblePosition"]').forEach((radio) => {
    radio.checked = radio.value === (s.bubblePosition || 'top');
  });
  $('save-status').textContent = s.gameModeActive
    ? 'いまゲームモード中です' : '';
  // Offer installed Ollama models as suggestions (free text still allowed).
  try {
    const models = await window.viewerConfig.listModels();
    $('model-list').innerHTML = models
      .map((m) => `<option value="${m.replace(/"/g, '&quot;')}">`).join('');
  } catch { /* Ollama not running; datalist stays empty. */ }
}

let liveTimer = null;
function liveSave(patch) {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => window.viewerConfig.saveSettings(patch), 120);
}
$('brightness').addEventListener('input', () => {
  $('brightness-value').textContent = Number($('brightness').value).toFixed(2);
  liveSave({ brightness: Number($('brightness').value) });
});
$('perch-sit').addEventListener('input', () => {
  $('perch-sit-value').textContent = $('perch-sit').value;
  liveSave({ perchSitOffset: -Number($('perch-sit').value) });
});
$('perch-lounge').addEventListener('input', () => {
  $('perch-lounge-value').textContent = $('perch-lounge').value;
  liveSave({ perchLoungeOffset: -Number($('perch-lounge').value) });
});
$('temperature').addEventListener('input', () => {
  $('temperature-value').textContent = Number($('temperature').value).toFixed(2);
});
$('game-add').addEventListener('click', () => {
  addGame('', $('game-exe').value);
  $('game-exe').value = '';
});
$('game-exe').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('game-add').click();
});
$('game-pick').addEventListener('click', async () => {
  const picked = await window.viewerConfig.pickGameExe();
  if (picked) addGame(picked.name, picked.exe);
});
$('font-pick').addEventListener('click', async () => { const f = await window.viewerConfig.pickFont(); if (f) $('font-path').value = f; });
$('vrm-pick').addEventListener('click', async () => { const f = await window.viewerConfig.pickVrm(); if (f) $('vrm-path').value = f; });
$('tts-server-dir-pick').addEventListener('click', async () => { const f = await window.viewerConfig.pickTtsServerDir(); if (f) $('tts-server-dir').value = f; });
$('prompt-reset').addEventListener('click', () => {
  $('system-prompt').value = defaultSystemPrompt;
});
$('open-install').addEventListener('click', () => window.viewerConfig.openFolder('install'));
$('open-motions').addEventListener('click', () => window.viewerConfig.openFolder('motions'));
$('open-timer').addEventListener('click', () => window.viewerConfig.openFolder('timer'));
$('open-fureai').addEventListener('click', () => window.viewerConfig.openFolder('fureai'));
$('save-log').addEventListener('click', async () => {
  try {
    const f = await window.viewerConfig.saveLog();
    if (f) $('save-status').textContent = 'ログを保存しました: ' + f;
  } catch (e) { $('save-status').textContent = 'ログの保存に失敗しました: ' + e.message; }
});
$('check-update').addEventListener('click', () => window.viewerConfig.checkUpdate());
$('reset-summary').addEventListener('click', () => window.viewerConfig.resetConversation('summary'));
$('reset-full').addEventListener('click', () => window.viewerConfig.resetConversation('full'));
$('reset-window-position').addEventListener('click', () => window.viewerConfig.resetWindowPosition());
$('reload').addEventListener('click', load);
$('save').addEventListener('click', async () => {
  const gameMode = document.querySelector('input[name="gameMode"]:checked')?.value || 'auto';
  await window.viewerConfig.saveSettings({
    gameMode,
    games,
    vramThresholdOnGB: Number($('vram-on').value),
    vramThresholdOffGB: Number($('vram-off').value),
    systemPrompt: $('system-prompt').value,
    vrmPath: $('vrm-path').value,
    weatherPlace: $('weather-place').value,
    timerLines: {
      alarm: $('line-alarm').value,
      time: $('line-time').value,
      break: $('line-break').value,
      work: $('line-work').value,
      done: $('line-done').value,
    },
    fureaiLines: [0, 1, 2, 3].map((i) => $('line-fureai-' + i).value),
    ttsEnabled: $('tts-enabled').checked,
    ttsUrl: $('tts-url').value,
    ttsVoice: $('tts-voice').value,
    ttsSeed: Number($('tts-seed').value),
    ttsServerDir: $('tts-server-dir').value,
    ttsAutoStart: $('tts-auto-start').checked,
    ttsAutoStop: $('tts-auto-stop').checked,
    whisperModel: $('whisper-model').value,
    pttEnabled: $('ptt-enabled').checked,
    pttKeys,
    ollamaStartup: document.querySelector('input[name="ollamaStartup"]:checked')?.value || 'ask',
    model: $('model').value,
    temperature: Number($('temperature').value),
    numCtx: Number($('num-ctx').value),
    avatarVisible: $('avatar-visible').checked,
    fps: Number(document.querySelector('input[name="fps"]:checked')?.value || 45),
    brightness: Number($('brightness').value),
    perchSitOffset: -Number($('perch-sit').value),
    perchLoungeOffset: -Number($('perch-lounge').value),
    fureaiMode: $('fureai').checked,
    clickThrough: $('click-through').checked,
    shadow: $('shadow').checked,
    alwaysOnTop: $('always-on-top').checked,
    muted: $('muted').checked,
    chatbarVisible: $('chatbar-visible').checked,
    windowSize: document.querySelector('input[name="windowSize"]:checked')?.value || 'medium',
    fontPath: $('font-path').value,
    vroidClientId: $('vroid-client-id').value,
    vroidClientSecret: $('vroid-client-secret').value,
    webSearch: $('web-search').checked,
    chatPosition: document.querySelector('input[name="chatPosition"]:checked')?.value || 'bottom',
    bubblePosition: document.querySelector('input[name="bubblePosition"]:checked')?.value || 'top',
  });
  $('save-status').textContent = '保存しました！';
  setTimeout(() => { $('save-status').textContent = ''; }, 3000);
});

// Push-to-talk key capture: click the button, then press the key (or key
// combination). The combination held at its fullest is taken once every
// key is released, so modifiers can be pressed first and the main key
// added after. Esc cancels. While capturing, the main process suspends
// the global hook so the keys being set do not start a recording.
function endPttCapture(commit) {
  if (!pttCapturing) return;
  pttCapturing = false;
  pttCaptureDown = new Set();
  window.viewerConfig.pttCapture?.(false);
  if (commit && pttCapturePeak.length) {
    pttKeys = [...pttCapturePeak];
    $('ptt-key-hint').textContent = '「保存」を押すと反映されます。';
  } else {
    $('ptt-key-hint').textContent = 'ボタンを押して、設定したいキーを入力してください。組み合わせもできます。';
  }
  pttCapturePeak = [];
  pttCaptureCancelled = false;
  renderPttKey();
}
$('ptt-key').addEventListener('click', () => {
  if (pttCapturing) return;
  pttCapturing = true;
  pttCaptureDown = new Set();
  pttCapturePeak = [];
  pttCaptureCancelled = false;
  window.viewerConfig.pttCapture?.(true);
  $('ptt-key').textContent = 'キーを入力してください';
  $('ptt-key-hint').textContent = '設定したいキーを押して、離してください。組み合わせもできます。Escでキャンセルします。';
  $('ptt-key').focus();
});
window.addEventListener('keydown', (e) => {
  if (!pttCapturing) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat) return;
  if (e.code === 'Escape' && !pttCapturePeak.length) {
    pttCaptureCancelled = true;
    pttCaptureDown.add(e.code);
    $('ptt-key').textContent = 'キャンセルしました';
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(window.PttKeys.CODE_TO_UIOHOOK, e.code)) {
    $('ptt-key-hint').textContent = 'そのキーは設定できません。別のキーを入力してください。Escでキャンセルします。';
    return;
  }
  if (pttCaptureDown.size >= window.PttKeys.MAX_KEYS && !pttCaptureDown.has(e.code)) return;
  pttCaptureDown.add(e.code);
  if (pttCaptureDown.size > pttCapturePeak.length) {
    pttCapturePeak = [...pttCaptureDown];
  }
  $('ptt-key').textContent = window.PttKeys.labelForKeys(pttCapturePeak);
}, true);
window.addEventListener('keyup', (e) => {
  if (!pttCapturing) return;
  e.preventDefault();
  e.stopPropagation();
  if (!pttCaptureDown.has(e.code)) return; // unsupported key: keep waiting
  pttCaptureDown.delete(e.code);
  if (pttCaptureDown.size === 0) {
    endPttCapture(!pttCaptureCancelled && pttCapturePeak.length > 0);
  }
}, true);
window.addEventListener('blur', () => endPttCapture(false));

load();

async function loadVroidModels() {
  const status = $('vroid-status');
  status.textContent = 'モデル一覧を読み込んでいます…';
  const r = await window.viewerConfig.vroidModels();
  if (!r.ok) { status.textContent = r.error; return; }
  status.textContent = 'ログイン済みです。';
  const conditionsEl = (m) => {
    const box = document.createElement('div');
    box.className = 'vroid-conditions';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = 'モデルデータの利用条件';
    box.appendChild(title);
    if (!m.conditions) {
      const p = document.createElement('div');
      p.textContent = '利用条件を取得できませんでした。';
      box.appendChild(p);
      return box;
    }
    const table = document.createElement('table');
    for (const [label, value] of m.conditions) {
      const tr = document.createElement('tr');
      const tdLabel = document.createElement('td');
      tdLabel.textContent = label + ':';
      const tdValue = document.createElement('td');
      tdValue.textContent = value;
      tr.append(tdLabel, tdValue);
      table.appendChild(tr);
    }
    box.appendChild(table);
    return box;
  };
  const useModel = async (m, btn) => {
    btn.disabled = true;
    status.textContent = 'ダウンロードしています…';
    const u = await window.viewerConfig.vroidUse(m.id);
    status.textContent = u.ok ? '保存しました。再起動します…' : u.error;
    btn.disabled = false;
  };
  // Hearted models: show the conditions of use in a modal before use
  // (VRoid Hub listing checklist requirement).
  const confirmUse = (m, btn) => {
    $('vroid-modal-name').textContent = m.name;
    const holder = $('vroid-modal-conditions');
    holder.innerHTML = '';
    holder.appendChild(conditionsEl(m));
    const backdrop = $('vroid-modal-backdrop');
    backdrop.style.display = 'flex';
    const close = () => { backdrop.style.display = 'none'; };
    $('vroid-modal-cancel').onclick = close;
    backdrop.onclick = (e) => { if (e.target === backdrop) close(); };
    $('vroid-modal-use').onclick = () => { close(); useModel(m, btn); };
  };
  const render = (el, list, confirmFirst) => {
    el.innerHTML = '';
    if (!list.length) { el.innerHTML = '<p class="hint">ありません</p>'; return; }
    for (const m of list) {
      const row = document.createElement('div');
      row.className = 'row';
      row.style.marginTop = '6px';
      if (m.thumb) {
        const img = document.createElement('img');
        img.src = m.thumb;
        img.style.width = '48px'; img.style.height = '48px';
        img.style.objectFit = 'cover'; img.style.borderRadius = '8px';
        row.appendChild(img);
      }
      const name = document.createElement('span');
      name.textContent = m.name;
      name.style.flex = '1';
      const condBtn = document.createElement('button');
      condBtn.type = 'button';
      condBtn.textContent = '利用条件';
      const panel = conditionsEl(m);
      panel.style.display = 'none';
      condBtn.addEventListener('click', () => {
        panel.style.display = panel.style.display === 'none' ? '' : 'none';
      });
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'このモデルを使う';
      btn.addEventListener('click', () => {
        if (confirmFirst) confirmUse(m, btn);
        else useModel(m, btn);
      });
      row.append(name, condBtn, btn);
      el.append(row, panel);
    }
  };
  render($('vroid-mine'), r.mine, false);
  render($('vroid-hearts'), r.hearts, true);
}
$('vroid-login').addEventListener('click', async () => {
  await window.viewerConfig.saveSettings({
    vroidClientId: $('vroid-client-id').value,
    vroidClientSecret: $('vroid-client-secret').value,
  });
  $('vroid-status').textContent = 'ブラウザでログインしてください…';
  const r = await window.viewerConfig.vroidLogin();
  $('vroid-status').textContent = r.ok ? 'ログインできました。' : r.error;
  if (r.ok) loadVroidModels();
});
$('vroid-logout').addEventListener('click', async () => {
  await window.viewerConfig.vroidLogout();
  $('vroid-status').textContent = 'ログアウトしました。';
  $('vroid-mine').innerHTML = '';
  $('vroid-hearts').innerHTML = '';
});
$('vroid-reload').addEventListener('click', loadVroidModels);

// Startup registration (Windows login item)
async function refreshStartup() {
  try {
    const st = await window.viewerConfig.startupGet();
    const btn = $('startup-toggle');
    if (!st.supported) {
      $('startup-status').textContent = 'インストール版でのみ使えます。';
      btn.disabled = true;
      return;
    }
    $('startup-status').textContent = st.registered ? '登録済みです。' : '登録されていません。';
    btn.textContent = st.registered ? 'スタートアップ登録を解除する' : 'スタートアップに登録する';
    btn.onclick = async () => { await window.viewerConfig.startupSet(!st.registered); refreshStartup(); };
  } catch {}
}
refreshStartup();

$('open-readme').onclick = () => window.viewerConfig.openReadme();

// Whisper model download / delete
async function refreshWhisperStatus() {
  try {
    const st = await window.viewerConfig.whisperStatus();
    const m = $('whisper-model').value;
    $('whisper-status').textContent = st.models[m]
      ? 'ダウンロード済みです。'
      : '未ダウンロードです。音声入力を使うにはダウンロードしてください。';
    $('whisper-download').disabled = !!st.models[m];
    $('whisper-delete').disabled = !st.models[m];
  } catch {}
}
$('whisper-model').addEventListener('change', refreshWhisperStatus);
$('whisper-download').addEventListener('click', async () => {
  const m = $('whisper-model').value;
  $('whisper-download').disabled = true;
  $('whisper-status').textContent = 'ダウンロード中…';
  try {
    await window.viewerConfig.whisperDownload(m);
    $('whisper-status').textContent = 'ダウンロード済みです。';
  } catch (err) {
    $('whisper-status').textContent = 'ダウンロードに失敗しました。通信環境を確かめてください。';
  }
  refreshWhisperStatus();
});
$('whisper-delete').addEventListener('click', async () => {
  await window.viewerConfig.whisperDelete($('whisper-model').value);
  refreshWhisperStatus();
});
window.viewerConfig.onWhisperProgress?.((d) => {
  if (d.total) {
    const pct = Math.floor((d.received / d.total) * 100);
    $('whisper-status').textContent = `ダウンロード中… ${pct}%`;
  }
});
