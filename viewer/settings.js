// Settings window: edits viewer/settings.json through the main process.
const $ = (id) => document.getElementById(id);
let games = [];
let defaultSystemPrompt = '';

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
  $('tts-enabled').checked = s.ttsEnabled !== false;
  $('tts-url').value = s.ttsUrl || '';
  $('tts-voice').value = s.ttsVoice || '';
  $('tts-seed').value = s.ttsSeed ?? 3;
  $('model').value = s.model || '';
  $('temperature').value = s.temperature;
  $('temperature-value').textContent = Number(s.temperature).toFixed(2);
  $('num-ctx').value = s.numCtx;
  $('avatar-visible').checked = !!s.avatarVisible;
  $('brightness').value = s.brightness ?? 1.2;
  $('brightness-value').textContent = Number($('brightness').value).toFixed(2);
  $('fureai').checked = !!s.fureaiMode;
  $('click-through').checked = !!s.clickThrough;
  $('shadow').checked = s.shadow !== false;
  $('always-on-top').checked = s.alwaysOnTop !== false;
  $('muted').checked = !!s.muted;
  $('font-path').value = s.fontPath || '';
  $('web-search').checked = s.webSearch !== false;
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

$('brightness').addEventListener('input', () => { $('brightness-value').textContent = Number($('brightness').value).toFixed(2); });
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
$('prompt-reset').addEventListener('click', () => {
  $('system-prompt').value = defaultSystemPrompt;
});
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
    ttsEnabled: $('tts-enabled').checked,
    ttsUrl: $('tts-url').value,
    ttsVoice: $('tts-voice').value,
    ttsSeed: Number($('tts-seed').value),
    model: $('model').value,
    temperature: Number($('temperature').value),
    numCtx: Number($('num-ctx').value),
    avatarVisible: $('avatar-visible').checked,
    brightness: Number($('brightness').value),
    fureaiMode: $('fureai').checked,
    clickThrough: $('click-through').checked,
    shadow: $('shadow').checked,
    alwaysOnTop: $('always-on-top').checked,
    muted: $('muted').checked,
    fontPath: $('font-path').value,
    webSearch: $('web-search').checked,
    bubblePosition: document.querySelector('input[name="bubblePosition"]:checked')?.value || 'top',
  });
  $('save-status').textContent = '保存しました！';
  setTimeout(() => { $('save-status').textContent = ''; }, 3000);
});

load();
