const params = new URLSearchParams(location.search);
const kind = params.get('kind') || 'timer';
const titles = { alarm: 'アラーム', timer: 'タイマー', pomodoro: 'ポモドーロ' };
document.getElementById('title').textContent = titles[kind] || 'タイマー';
document.title = titles[kind] || 'タイマー';
document.getElementById('alarm-field').style.display = kind === 'alarm' ? '' : 'none';
document.getElementById('timer-field').style.display = kind === 'timer' ? '' : 'none';
document.getElementById('pomodoro-field').style.display = kind === 'pomodoro' ? '' : 'none';
document.getElementById('cancel').addEventListener('click', () => window.close());
document.getElementById('start').addEventListener('click', async () => {
  const payload = { kind, gameMode: document.getElementById('game-mode').checked };
  if (kind === 'alarm') payload.time = document.getElementById('alarm-time').value || '00:00';
  if (kind === 'timer') payload.minutes = Math.max(1, Number(document.getElementById('timer-min').value) || 5);
  await window.viewerConfig.startTimer(payload);
  window.close();
});
