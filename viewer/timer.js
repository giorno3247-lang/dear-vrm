const params = new URLSearchParams(location.search);
const kind = params.get('kind') || 'timer';
const titles = { alarm: 'アラーム', timer: 'タイマー', pomodoro: 'ポモドーロ' };
document.getElementById('title').textContent = titles[kind] || 'タイマー';
document.title = titles[kind] || 'タイマー';
document.getElementById('alarm-field').style.display = kind === 'alarm' ? '' : 'none';
document.getElementById('timer-field').style.display = kind === 'timer' ? '' : 'none';
document.getElementById('pomodoro-field').style.display = kind === 'pomodoro' ? '' : 'none';
for (let i = 0; i < 24; i++) {
  const o = document.createElement('option');
  o.value = o.textContent = String(i).padStart(2, '0');
  document.getElementById('alarm-hour').appendChild(o);
}
for (let i = 0; i < 60; i++) {
  const o = document.createElement('option');
  o.value = o.textContent = String(i).padStart(2, '0');
  document.getElementById('alarm-minute').appendChild(o);
}
document.getElementById('cancel').addEventListener('click', () => window.close());
document.getElementById('start').addEventListener('click', async () => {
  const payload = { kind, gameMode: document.getElementById('game-mode').checked };
  if (kind === 'alarm') payload.time = document.getElementById('alarm-hour').value + ':' + document.getElementById('alarm-minute').value;
  if (kind === 'pomodoro') {
    payload.work = Math.max(1, Number(document.getElementById('pomo-work').value) || 25);
    payload.breakMin = Math.max(1, Number(document.getElementById('pomo-break').value) || 5);
    payload.sets = Math.max(1, Number(document.getElementById('pomo-sets').value) || 4);
  }
  if (kind === 'timer') payload.minutes = Math.max(1, Number(document.getElementById('timer-min').value) || 5);
  await window.viewerConfig.startTimer(payload);
  window.close();
});
