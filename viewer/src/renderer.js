import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadMixamoAnimation, mirrorAnimationClip } from './mixamo.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const params = new URLSearchParams(location.search);
const vrmUrl = params.get('vrm');
const motionUrl = params.get('motion');
const idleUrls = (params.get('idles') || '').split('|').filter(Boolean);
const hangingUrl = params.get('hanging');
const thinkingUrl = params.get('thinking');
const wavingUrl = params.get('waving');
const bashfulUrl = params.get('bashful');
const reactionUrls = (params.get('reactions') || '').split('|').filter(Boolean);
const sittingUrl = params.get('sitting');
const lyingUrl = params.get('lying');
const hideUrl = params.get('hide');
const gameModeUrl = params.get('gamemode');
const statusEl = document.getElementById('status');
const setStatus = (text) => { statusEl.textContent = text; };

const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true,
  // premultipliedAlpha stays at the default (true): that is what the
  // Chromium compositor expects when blending the canvas over the
  // desktop; false was tried for the black background and did not help.
});
// Fully transparent clear so the desktop shows through the frameless
// Electron window instead of an opaque black rectangle.
renderer.setClearColor(0x000000, 0);
renderer.setClearAlpha(0);
renderer.domElement.style.background = 'transparent';
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = null;
const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 20);
// Default framing: the position the user dialled in by dragging/zooming
// and saved on 2026-12-22, baked in as the fixed initial framing.
// Camera moves are no longer auto-saved; tray reset returns here.
const DEFAULT_CAMERA = {
  position: { x: 0.01773398073961025, y: 0.6387959299698687, z: 3.5097466856895787 },
  target: { x: 0.04615661697615202, y: 1.0747475181767723, z: -0.10906134591618864 },
};
camera.position.set(
  DEFAULT_CAMERA.position.x, DEFAULT_CAMERA.position.y, DEFAULT_CAMERA.position.z,
);

// Camera controls: left-drag rotates, wheel zooms, right-drag pans.
// Note: while the tray "click-through" toggle is ON, mouse events pass
// through the window, so turn click-through OFF in the tray menu first.
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(DEFAULT_CAMERA.target.x, DEFAULT_CAMERA.target.y, DEFAULT_CAMERA.target.z);
controls.enableDamping = true;
controls.enabled = false; // camera locked unless adjustment mode is on
controls.dampingFactor = 0.08;
controls.minDistance = 0.5;
controls.maxDistance = 8;
controls.update();

let statusTimer = null;

function applyCamera(cam) {
  camera.position.set(cam.px, cam.py, cam.pz);
  controls.target.set(cam.tx, cam.ty, cam.tz);
  controls.update();
}
const defaultCam = () => ({ px: DEFAULT_CAMERA.position.x, py: DEFAULT_CAMERA.position.y, pz: DEFAULT_CAMERA.position.z, tx: DEFAULT_CAMERA.target.x, ty: DEFAULT_CAMERA.target.y, tz: DEFAULT_CAMERA.target.z });
window.viewerConfig?.getSettings?.().then((s) => { if (s?.camera) applyCamera(s.camera); }).catch(() => {});
window.viewerConfig?.onSaveCamera?.(async () => {
  const cam = { px: camera.position.x, py: camera.position.y, pz: camera.position.z, tx: controls.target.x, ty: controls.target.y, tz: controls.target.z };
  await window.viewerConfig.saveSettings({ camera: cam });
  showBubble('カメラ位置を保存しました。');
});
// Reset returns to the initial framing (not the saved position):
// restoring the saved position looks like a no-op right after saving,
// which is when users reach for reset.
window.viewerConfig?.onResetCamera(() => {
  applyCamera(defaultCam());
  showBubble('カメラ位置をリセットしました。');
});
window.viewerConfig?.onInitCamera?.(() => applyCamera(defaultCam()));
renderer.domElement.style.cursor = 'grab';
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', () => {
  renderer.domElement.style.cursor = 'grabbing';
});
window.addEventListener('pointerup', () => {
  renderer.domElement.style.cursor = 'grab';
});


// Dragging the avatar herself moves the window and plays Hanging Idle;
// dragging empty space still orbits the camera.
const raycaster = new THREE.Raycaster();
let lastScreen = null;
let leftClickCandidate = null;
let dragTimer = null;
let pendingDrag = null;
// Motion state machine: dragging (hanging) wins over thinking,
// which wins over idle. Cross-fade whenever the desired action changes.
function updateMotion() {
  const desired = (draggingAvatar && hangingAction) ? hangingAction
    : (reactionAction && performance.now() < reactionUntil) ? reactionAction
    : (thinking && thinkingAction) ? thinkingAction
    : (appSettings.gameModeActive && gameModeAction) ? gameModeAction
    : (perchMode === 'sit' && sittingAction) ? sittingAction
    : (perchMode === 'lounge' && lyingAction) ? lyingAction
    : (perchMode === 'hide-left' && hideActionMirrored) ? hideActionMirrored
    : ((perchMode === 'hide-right' || perchMode === 'hide') && hideAction) ? hideAction
    : (idleVariantAction && performance.now() < idleVariantUntil) ? idleVariantAction : idleAction;
  if (!desired || desired === currentAction) return;
  desired.reset().setEffectiveWeight(1).play();
  if (currentAction) currentAction.crossFadeTo(desired, 0.25, false);
  currentAction = desired;
}
function setDragging(on) {
  if (draggingAvatar === on) return;
  draggingAvatar = on;
  if (on) {
    // Picking her up ends the perch locally; the main process will
    // re-send a perch state on drop if she lands on a window again.
    perchMode = null;
    perchBaseMode = null;
    clearTimeout(perchSwapTimer);
  } else {
    // Standing again after a drag: bring the chat bar back (it was
    // hidden while perched). If the drop snapped to a perch, the
    // perch:state message that follows hides it again.
    applyChatbar();
  }
  controls.enabled = !on && !!appSettings.cameraAdjust;
  updateMotion();
}
function setThinking(on) {
  if (thinking === on) return;
  thinking = on;
  updateMotion();
}
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !currentVrm) return;
  const ndc = new THREE.Vector2(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.intersectObject(currentVrm.scene, true).length > 0) {
    controls.enabled = false;
    leftClickCandidate = { x: e.screenX, y: e.screenY, time: performance.now() };
    pendingDrag = { x: e.screenX, y: e.screenY, pointerId: e.pointerId };
    clearTimeout(dragTimer);
    dragTimer = setTimeout(() => {
      if (!pendingDrag) return;
      lastScreen = { x: pendingDrag.x, y: pendingDrag.y };
      setDragging(true);
      try { renderer.domElement.setPointerCapture(pendingDrag.pointerId); } catch {}
      pendingDrag = null;
    }, 200);
  }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (pendingDrag) { pendingDrag.x = e.screenX; pendingDrag.y = e.screenY; }
  if (!draggingAvatar || !lastScreen) return;
  const dx = e.screenX - lastScreen.x;
  const dy = e.screenY - lastScreen.y;
  lastScreen = { x: e.screenX, y: e.screenY };
  if (dx || dy) window.viewerConfig?.moveWindow(dx, dy);
});
const FUREAI_LINES = [
  'な、なんですか？くすぐったいです！',
  '呼びましたか？',
  'えへへ、もっと撫でてくれてもいいですよ。',
  'あなた、暇なんですか？',
];
let fureaiIndex = 0;
// No idle motion: lower the arms from T-pose so an empty motions
// folder still looks like a person standing there.
function applyFallbackPose(vrm) {
  try {
    const l = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
    const r = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
    const le = vrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
    const re = vrm.humanoid?.getNormalizedBoneNode('rightLowerArm');
    // VRM0 models face the other way after rotateVRM0, so the
    // arm-lowering rotation flips sign.
    const sign = vrm.meta?.metaVersion === '0' ? -1 : 1;
    if (l) l.rotation.z = -1.25 * sign;
    if (r) r.rotation.z = 1.25 * sign;
    if (le) le.rotation.z = -0.15 * sign;
    if (re) re.rotation.z = 0.15 * sign;
  } catch {}
}
function playReaction() {
  const actions = reactionActions.length ? reactionActions : [wavingAction, bashfulAction].filter(Boolean);
  if (actions.length) {
    reactionAction = actions[fureaiIndex % actions.length];
    reactionUntil = performance.now() + 2500;
    updateMotion();
    setTimeout(updateMotion, 2600);
  }
  const index = fureaiIndex % FUREAI_LINES.length;
  const customLine = Array.isArray(appSettings.fureaiLines) && typeof appSettings.fureaiLines[index] === 'string'
    ? appSettings.fureaiLines[index].trim() : '';
  showBubble(customLine || FUREAI_LINES[index]);
  setExpression('happy', 2500);
  fureaiIndex++;
  // Pre-synthesized whole-sentence audio (assets/fureai/), played with
  // the same loudness normalization + lip sync as chat TTS.
  speakFureai(index).catch((err) => console.warn('Fureai TTS failed', err));
}
// Right-click on her opens the quick menu; fureai is a short
// left-click. Dragging starts after a 0.2s hold so clicks don't move her.
// Capture phase on window runs before OrbitControls' own pointerdown
// on the canvas, so a right-click starting on her does not also pan
// the camera; right-drag on empty space (or with fureai off) still pans.
// Disabled in game mode so gaming clicks are never eaten.
window.addEventListener('pointerdown', (e) => {
  if (e.button !== 2 || e.target !== renderer.domElement || !currentVrm) return;
  if (appSettings.gameModeActive) return;
  const ndc = new THREE.Vector2(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.intersectObject(currentVrm.scene, true).length > 0) {
    e.preventDefault();
    e.stopPropagation();
    window.viewerConfig?.quickMenu?.();
  }
}, true);
const endAvatarDrag = (e) => {
  clearTimeout(dragTimer);
  const wasDragging = draggingAvatar;
  if (!wasDragging && leftClickCandidate && e && e.button === 0 && Number.isFinite(e.screenX)
      && appSettings.fureaiMode && !appSettings.gameModeActive) {
    const moved = Math.hypot(e.screenX - leftClickCandidate.x, e.screenY - leftClickCandidate.y);
    if (moved < 6 && performance.now() - leftClickCandidate.time < 200) playReaction();
  }
  leftClickCandidate = null;
  pendingDrag = null;
  lastScreen = null;
  setDragging(false);
  if (wasDragging) window.viewerConfig?.dragEnd?.();
  controls.enabled = !!appSettings.cameraAdjust;
};
window.addEventListener('pointerup', endAvatarDrag);
// Hit-test only the model (plus chat/bubble UI): empty transparent
// areas pass clicks through to the window below. Camera adjustment
// mode keeps the whole window interactive.
let lastHitSent = null;
let lastHitAt = 0;
window.addEventListener('pointermove', (e) => {
  const now = performance.now();
  if (now - lastHitAt < 80) return;
  lastHitAt = now;
  let hit = !!e.target.closest?.('#chatbar, #bubble');
  if (!hit && currentVrm && !appSettings.cameraAdjust) {
    const ndc = new THREE.Vector2(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    hit = raycaster.intersectObject(currentVrm.scene, true).length > 0;
  } else if (appSettings.cameraAdjust) {
    hit = true;
  }
  if (hit !== lastHitSent) {
    lastHitSent = hit;
    window.viewerConfig?.hitTest?.(hit);
  }
});
window.addEventListener('pointercancel', endAvatarDrag);

const light = new THREE.DirectionalLight(0xffffff, 2.2);
light.position.set(0.6, 1.6, 3);
light.castShadow = true;
light.shadow.mapSize.set(1024, 1024);
light.shadow.camera.left = -1.5; light.shadow.camera.right = 1.5;
light.shadow.camera.top = 2.5; light.shadow.camera.bottom = -0.5;
light.shadow.camera.near = 0.1; light.shadow.camera.far = 10;
light.shadow.bias = -0.0005;
scene.add(light);
const ambient = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambient);
function applyBrightness() { const b = Number.isFinite(appSettings.brightness) ? appSettings.brightness : 1.2; light.intensity = 2.2 * b; ambient.intensity = 0.55 * b; }
// Ground shadow catcher: transparent plane that only shows the shadow.
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 4),
  new THREE.ShadowMaterial({ opacity: 0.22 }),
);
ground.position.set(0, 1, -0.55);
ground.receiveShadow = true;
scene.add(ground);
let customFontFace = null;
async function applyFont() {
  try {
    if (customFontFace) { document.fonts.delete(customFontFace); customFontFace = null; }
    const fp = appSettings.fontPath;
    if (fp) {
      const url = 'file:///' + String(fp).replace(/\\/g, '/');
      customFontFace = new FontFace('CustomFont', `url("${url}")`);
      await customFontFace.load();
      document.fonts.add(customFontFace);
      document.body.style.fontFamily = "'CustomFont', 'Zen Maru Gothic', sans-serif";
    } else {
      document.body.style.fontFamily = "'Zen Maru Gothic', sans-serif";
    }
  } catch (e) { console.warn('Font load failed', e); }
}
function applyShadow() { ground.visible = appSettings.shadow !== false; light.castShadow = appSettings.shadow !== false; }

let mixer = null;
let currentVrm = null;
let idleAction = null;
let idleActions = [];
let idleVariantAction = null;
let idleVariantUntil = 0;
let idleVariantTimer = null;
let hangingAction = null;
let thinkingAction = null;
let currentAction = null;
let draggingAvatar = false;
let thinking = false;
let wavingAction = null;
let bashfulAction = null;
let reactionAction = null;
let reactionActions = [];
let reactionUntil = 0;
let sittingAction = null;
let lyingAction = null;
let hideAction = null;
let hideActionMirrored = null;
let gameModeAction = null;
let yawnAction = null;
let perchMode = null;
let perchBaseMode = null;
let perchSwapTimer = null;
// Motions that move the head/neck a lot (e.g. a yawn) fight the mouse
// gaze tracking, so gaze eases off while they play. Detected from the
// clip itself: max head/neck rotation change over the clip. Existing
// motions keep head/neck still (variation ~0), a yawn moves ~7-10deg.
let gazeFactor = 1;
function tagAction(action, clip, url, vrm) {
  if (!action || !clip) return action;
  let base = '';
  try { base = decodeURIComponent(new URL(url).pathname).split('/').pop() || ''; }
  catch { base = String(url || '').split(/[\/]/).pop() || ''; }
  const name = base.replace(/\.[^.]*$/, '').toLowerCase();
  action._isYawn = name === 'yawn'
    || /(^|\|)yawn$/i.test(clip.name || '');
  action._isGameMode = name === 'gamemode'
    || /(^|\|)gamemode$/i.test(clip.name || '');
  let maxAngle = 0;
  for (const boneName of ['head', 'neck']) {
    const node = vrm?.humanoid?.getNormalizedBoneNode(boneName);
    if (!node) continue;
    const track = clip.tracks.find((t) => t.name === node.name + '.quaternion');
    if (!track) continue;
    const q0 = new THREE.Quaternion().fromArray(track.values, 0);
    const q = new THREE.Quaternion();
    for (let i = 0; i < track.values.length; i += 4) {
      q.fromArray(track.values, i);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(q0.dot(q))));
      if (angle > maxAngle) maxAngle = angle;
    }
  }
  action._headNeckMaxAngle = maxAngle;
  return action;
}
// Yawn expression from clip progress: eyes close and the mouth
// opens (aa) through the middle of Yawn, then release. Binary
// 0/1 only (no in-between shape-key values): on from 1/6 to 5/6
// of the clip, matching the motion's rise and settle keyframes.
function yawnAmount() {
  const a = currentAction;
  if (!a?._isYawn) return 0;
  const duration = a.getClip?.().duration;
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const t = (a.time % duration) / duration;
  return t >= 1 / 6 && t < 5 / 6 ? 1 : 0;
}
window.viewerConfig?.onPerch?.((mode) => {
  perchMode = mode;
  const bar = document.getElementById('chatbar');
  if (bar) bar.style.display = mode ? 'none' : (appSettings.chatbarVisible === false ? 'none' : 'flex');
  perchBaseMode = mode;
  clearTimeout(perchSwapTimer);
  updateMotion();
  // While sitting, occasionally lounge for a while, then sit again.
  const scheduleSwap = () => {
    // Sit for a while, lounge briefly, then sit again. Exactly one
    // timer is pending at a time; scheduling extra timers here made
    // them multiply until sit/lounge toggled rapidly.
    const delay = perchMode === 'lounge' ? 12000 : 25000 + Math.random() * 20000;
    perchSwapTimer = setTimeout(() => {
      if (perchBaseMode !== 'sit' || draggingAvatar) return;
      perchMode = perchMode === 'sit' ? 'lounge' : 'sit';
      window.viewerConfig?.perchMode?.(perchMode);
      updateMotion();
      scheduleSwap();
    }, delay);
  };
  // Without a lounge motion, swapping would fall back to standing
  // idle while perched, so only swap when the motion exists.
  if (mode === 'sit' && lyingAction) scheduleSwap();
});
// Live settings pushed from the main process (tray / settings window).
let appSettings = { fureaiMode: false, gameModeActive: false, bubblePosition: 'top' };
function applyChatbar() {
  const bar = document.getElementById('chatbar');
  if (!bar) return;
  bar.style.display = (perchMode || appSettings.chatbarVisible === false) ? 'none' : 'flex';
  bar.classList.toggle('chat-top', false);
}
function applyBubblePosition() {
  const bubble = document.getElementById('bubble');
  if (!bubble) return;
  const chatTop = false;
  const bubbleBottom = appSettings.bubblePosition === 'bottom';
  bubble.classList.toggle('bubble-bottom', bubbleBottom && !chatTop);
  bubble.classList.toggle('bubble-bottom-alone', bubbleBottom && chatTop);
  bubble.classList.toggle('bubble-below-chat', !bubbleBottom && chatTop);
}
window.viewerConfig?.getSettings?.().then((s) => {
  if (s) { appSettings = s; applyBubblePosition(); applyChatbar(); applyBrightness(); applyShadow(); applyFont(); controls.enabled = !!s.cameraAdjust; }
}).catch(() => {});
window.viewerConfig?.onSettingsChanged?.((s) => {
  const wasGame = appSettings.gameModeActive;
  appSettings = s;
  applyBubblePosition();
  applyChatbar();
  applyBrightness();
  applyShadow();
  applyFont();
  controls.enabled = !!s.cameraAdjust && !draggingAvatar;
  if (s.gameModeActive && !wasGame) {
    idleVariantAction = null;
    idleVariantUntil = 0;
    showBubble('ゲームモードです。静かにしていますね。');
    updateMotion();
  }
  if (!s.gameModeActive && wasGame) {
    showBubble('通常モードに戻りました！');
    // Wake up with a yawn when game mode ends, if Yawn is available.
    if (yawnAction) {
      const d = yawnAction.getClip?.().duration;
      idleVariantAction = yawnAction;
      idleVariantUntil = performance.now() + ((Number.isFinite(d) && d > 0) ? d * 1000 : 4000);
      clearTimeout(idleVariantTimer);
      idleVariantTimer = setTimeout(() => { idleVariantAction = null; updateMotion(); }, Math.max(0, idleVariantUntil - performance.now()));
    }
    updateMotion();
  }
});
const clock = new THREE.Clock();

async function init() {
  window.viewerConfig?.logError?.('init start vrm=' + vrmUrl);
  if (!vrmUrl) throw new Error('VRMパスが指定されていない');
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(vrmUrl);
  const vrm = gltf.userData.vrm;
  if (!vrm) throw new Error('VRMとして読み込めなかった');
  currentVrm = vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(vrm.scene);
  window.viewerConfig?.logError?.('vrm loaded metaVersion=' + (vrm.meta?.metaVersion) + ' scene children=' + vrm.scene.children.length);

  if (motionUrl) {
    mixer = new THREE.AnimationMixer(vrm.scene);
    let clip; try { clip = await loadMixamoAnimation(motionUrl, vrm); } catch (e) { console.warn('Idle motion failed', e); }
    idleAction = clip ? tagAction(mixer.clipAction(clip), clip, motionUrl, vrm) : null;
    if (idleAction) { idleAction.setLoop(THREE.LoopRepeat, Infinity); idleAction.play(); }
    currentAction = idleAction;
    idleActions = [idleAction];
    // Only the idle motion blocks startup. The rest load in parallel in
    // the background: Blender "All Actions" FBX files can be 10MB+ each
    // and parsing them one by one kept the status screen up for seconds.
    // Each action simply becomes available when its file finishes.
    const loadAction = async (url, label, assign, onClip) => {
      if (!url) return;
      try {
        const c = await loadMixamoAnimation(url, vrm);
        const a = tagAction(mixer.clipAction(c), c, url, vrm);
        a.setLoop(THREE.LoopRepeat, Infinity);
        assign(a);
        onClip?.(c);
        updateMotion();
      } catch (e) {
        console.warn(label + ' motion failed', e);
        window.viewerConfig?.logError?.(label + ' motion failed url=' + url + ' err=' + (e && e.message));
      }
    };
    const perchLog = (url) => (c) => {
      // Max value change across tracks: ~0 means the FBX exported
      // without any actual motion (e.g. keyframes lost on export).
      let maxVar = 0;
      for (const t of c.tracks) {
        const stride = t.getValueSize();
        for (let i = stride; i < t.values.length; i++) {
          maxVar = Math.max(maxVar, Math.abs(t.values[i] - t.values[i % stride]));
        }
      }
      window.viewerConfig?.logError?.('perch motion loaded url=' + url + ' duration=' + c.duration.toFixed(2) + ' tracks=' + c.tracks.length + ' maxVar=' + maxVar.toFixed(4));
    };
    Promise.all([
      ...idleUrls.slice(1).map((url) => loadAction(url, 'Idle variant',
        (a) => { idleActions.push(a); if (a._isYawn) yawnAction = a; })),
      loadAction(hangingUrl, 'Hanging', (a) => { hangingAction = a; }),
      loadAction(thinkingUrl, 'Thinking', (a) => { thinkingAction = a; }),
      loadAction(gameModeUrl, 'GameMode', (a) => { gameModeAction = a; }),
      loadAction(wavingUrl, 'Reaction', (a) => { wavingAction = a; }),
      loadAction(bashfulUrl, 'Reaction', (a) => { bashfulAction = a; }),
      loadAction(sittingUrl, 'Perch', (a) => { sittingAction = a; }, perchLog(sittingUrl)),
      loadAction(lyingUrl, 'Perch', (a) => { lyingAction = a; }, perchLog(lyingUrl)),
      loadAction(hideUrl, 'Perch', (a) => { hideAction = a; }, (c) => {
        // Peeking is authored leaning out of the right edge; the
        // left edge plays a mirrored copy instead of a second file.
        hideActionMirrored = tagAction(mixer.clipAction(mirrorAnimationClip(c, vrm)), c, hideUrl, vrm);
        hideActionMirrored.setLoop(THREE.LoopRepeat, Infinity);
        perchLog(hideUrl)(c);
      }),
      ...reactionUrls.map((url) => loadAction(url, 'Reaction variant',
        (a) => reactionActions.push(a))),
    ]).then(() => {
      if (idleActions.length > 1) {
        // Idle01 plays 1-3 loops (random), then a variant
        // (Idle02 onward and Yawn) plays exactly 1 loop, and so on. Loop
        // counts are based on each clip's own length, so a long
        // motion is not cut off mid-pose.
        const clipMs = (action) => {
          const d = action?.getClip?.().duration;
          return (Number.isFinite(d) && d > 0) ? d * 1000 : 4000;
        };
        const scheduleVariant = () => {
          const loops = 1 + Math.floor(Math.random() * 3);
          clearTimeout(idleVariantTimer);
          idleVariantTimer = setTimeout(startVariant, clipMs(idleAction) * loops);
        };
        const startVariant = () => {
          if (draggingAvatar || thinking || perchMode || appSettings.gameModeActive || (reactionAction && performance.now() < reactionUntil)) {
            clearTimeout(idleVariantTimer);
            idleVariantTimer = setTimeout(startVariant, 1000);
            return;
          }
          // A wake-up Yawn set on game-mode exit owns the variant slot
          // until it finishes; do not replace it mid-loop.
          if (idleVariantAction && performance.now() < idleVariantUntil) {
            clearTimeout(idleVariantTimer);
            idleVariantTimer = setTimeout(startVariant, Math.max(1000, idleVariantUntil - performance.now()));
            return;
          }
          const variants = idleActions.slice(1);
          // Yawn is picked half as often as each other variant
          // (weight 0.5 against 1), so it stays an occasional gesture.
          const weights = variants.map((a) => (a._isYawn ? 0.5 : 1));
          let pick = Math.random() * weights.reduce((sum, w) => sum + w, 0);
          idleVariantAction = variants[variants.length - 1];
          for (let i = 0; i < variants.length; i++) {
            pick -= weights[i];
            if (pick < 0) { idleVariantAction = variants[i]; break; }
          }
          const durationMs = clipMs(idleVariantAction);
          idleVariantUntil = performance.now() + durationMs;
          updateMotion();
          clearTimeout(idleVariantTimer);
          idleVariantTimer = setTimeout(() => {
            idleVariantAction = null;
            updateMotion();
            scheduleVariant();
          }, durationMs);
        };
        scheduleVariant();
      }
      window.viewerConfig?.logError?.('all motions loaded');
    });
    updateMotion();
    statusEl.style.display = 'none';
    if (!idleAction) applyFallbackPose(vrm);
    window.viewerConfig?.logError?.('init done idle=' + !!idleAction);
  }
}

init().catch((err) => {
  console.error(err);
  window.viewerConfig?.logError?.('init failed vrm=' + vrmUrl + ' err=' + (err && err.message));
  statusEl.style.display = 'block';
  setStatus('エラー: ' + err.message + '（モデルファイルを確認してください）');
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});


// Expressions: idle random changes + emotion from reply text.
// Uses standard VRM preset names; missing presets are ignored.
const EXPRESSIONS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'];
let currentExpression = null;
let expressionUntil = 0;
let nextExpressionAt = performance.now() + 6000;
function setExpression(name, ms = 2000) {
  currentExpression = name;
  expressionUntil = performance.now() + ms;
}
function expressionForText(text) {
  const s = String(text || '');
  if (/ごめん|すみません|申し訳|残念|悲し|つら|疲れ|困っ/.test(s)) return 'sad';
  if (/怒|むかつ|許せ|だめ|ダメ|やめて/.test(s)) return 'angry';
  if (/びっくり|驚|えっ|まさか|本当[？?]|！？|!?/.test(s)) return 'surprised';
  if (/ありがとう|嬉し|楽しい|やった|すごい|いいね|おめでとう|！/.test(s)) return 'happy';
  if (/ゆっくり|のんびり|落ち着|大丈夫/.test(s)) return 'relaxed';
  return null;
}

let mouthLevel = 0;
// Gaze: follow the mouse pointer with eyes/head while it is in the window.
let pointerInWindow = false;
let pointerNdc = { x: 0, y: 0 };
window.viewerConfig?.onCursor?.((p) => { pointerInWindow = true; pointerNdc = p; });
const lookTarget = new THREE.Object3D();
let nextBlinkAt = performance.now() + 2000;
let blinkUntil = 0;
scene.add(lookTarget);
let lastFrameAt = 0;
renderer.setAnimationLoop(() => {
  // Cap rendering: 60fps normally, ~20fps in game mode to leave
  // the GPU to the game. Uncapped follows the display refresh rate,
  // which wastes GPU on high-refresh monitors.
  {
    const now = performance.now();
    const minInterval = appSettings.gameModeActive ? 50 : 1000 / (appSettings.fps || 45);
    if (now - lastFrameAt < minInterval) return;
    lastFrameAt = now;
  }
  const delta = clock.getDelta();
  // Remove last frame's gaze offset before the mixer runs: motions with
  // head/neck tracks overwrite the rotation every frame, motions without
  // keep it. Subtracting first, then adding the full new offset after
  // the mixer, works for both. (Delta-only addition vanished on motions
  // that reset the head each frame, e.g. standing idle.)
  try {
    for (const name of ['head', 'neck']) {
      const bone = currentVrm?.humanoid?.getNormalizedBoneNode(name);
      if (!bone) continue;
      bone.rotation.y -= bone.userData.gazeAppliedYaw || 0;
      bone.rotation.x -= bone.userData.gazeAppliedPitch || 0;
      bone.userData.gazeAppliedYaw = 0;
      bone.userData.gazeAppliedPitch = 0;
    }
  } catch {}
  if (mixer) mixer.update(delta);
  // Ease gaze tracking off while a head/neck-moving motion plays.
  {
    const suppress = (currentAction?._headNeckMaxAngle || 0) > 0.09; // ~5deg
    gazeFactor += ((suppress ? 0 : 1) - gazeFactor) * 0.08;
  }
  // Head turn toward cursor (on top of animation).
  try {
    const head = currentVrm?.humanoid?.getNormalizedBoneNode('head');
    const neck = currentVrm?.humanoid?.getNormalizedBoneNode('neck');
    if (head && pointerInWindow) {
      const isVrm0 = currentVrm.meta?.metaVersion === '0';
      // Same gains standing and perched: with the offset actually
      // applied, standing now moves as much as lounging does.
      // Cursor NDC is scaled in main.js, so at the window edge
      // |x| is about 0.33 and |y| about 0.42.
      const yawGain = 0.45, pitchGain = 0.3;
      const yaw = pointerNdc.x * yawGain * gazeFactor, pitch = (isVrm0 ? 1 : -1) * pointerNdc.y * pitchGain * gazeFactor;
      head.userData.gazeYaw = (head.userData.gazeYaw || 0) + (yaw - (head.userData.gazeYaw || 0)) * 0.15;
      head.userData.gazePitch = (head.userData.gazePitch || 0) + (pitch - (head.userData.gazePitch || 0)) * 0.15;
      head.rotation.y += head.userData.gazeYaw;
      head.rotation.x += head.userData.gazePitch;
      head.userData.gazeAppliedYaw = head.userData.gazeYaw;
      head.userData.gazeAppliedPitch = head.userData.gazePitch;
      if (neck) {
        neck.userData.gazeYaw = (neck.userData.gazeYaw || 0) + (head.userData.gazeYaw * 0.35 - (neck.userData.gazeYaw || 0)) * 0.15;
        neck.userData.gazePitch = (neck.userData.gazePitch || 0) + (head.userData.gazePitch * 0.35 - (neck.userData.gazePitch || 0)) * 0.15;
        neck.rotation.y += neck.userData.gazeYaw;
        neck.rotation.x += neck.userData.gazePitch;
        neck.userData.gazeAppliedYaw = neck.userData.gazeYaw;
        neck.userData.gazeAppliedPitch = neck.userData.gazePitch;
      }
    }
  } catch {}
  if (currentVrm) {
    // Gaze tracking: point lookAt at the pointer, ease back to front when out.
    try {
      if (currentVrm.lookAt) {
        if (!currentVrm.lookAt.target) currentVrm.lookAt.target = lookTarget;
        const head = currentVrm.humanoid?.getNormalizedBoneNode('head');
        const hp = new THREE.Vector3();
        if (head) head.getWorldPosition(hp); else hp.set(0, 1.4, 0);
        const desired = pointerInWindow
          ? new THREE.Vector3(hp.x + pointerNdc.x * 2.2 * gazeFactor, hp.y + pointerNdc.y * 1.4 * gazeFactor, hp.z + 2)
          : new THREE.Vector3(hp.x, hp.y, hp.z + 2);
        lookTarget.position.lerp(desired, 0.12);
      }
    } catch {}
    // Lip sync: drive the 'aa' mouth shape from playback volume.
    // During Yawn the mouth opens with the motion instead.
    const yawn = yawnAmount();
    try { currentVrm.expressionManager?.setValue('aa', Math.max(mouthLevel, yawn)); } catch {}
    // Blinking: brief blink every 2-5s.
    try {
      const nowMs = performance.now();
      if (nowMs > nextBlinkAt) { blinkUntil = nowMs + 140; nextBlinkAt = nowMs + 2000 + Math.random() * 3000; }
      currentVrm.expressionManager?.setValue('blink', Math.max(nowMs < blinkUntil ? 1 : 0, yawn, currentAction?._isGameMode ? 1 : 0));
      // Idle random expression every 6-12s, back to neutral after 2s.
      if (!thinking && !draggingAvatar && yawn < 0.3 && !currentAction?._isGameMode && nowMs > nextExpressionAt && nowMs >= expressionUntil) {
        const pool = ['happy', 'relaxed', 'surprised'];
        setExpression(pool[Math.floor(Math.random() * pool.length)], 2000);
        nextExpressionAt = nowMs + 6000 + Math.random() * 6000;
      }
      for (const name of EXPRESSIONS) {
        const target = (yawn < 0.3 && !currentAction?._isGameMode && name === currentExpression && nowMs < expressionUntil) ? 0.8 : 0;
        const cur = currentVrm.expressionManager?.getValue?.(name) ?? 0;
        currentVrm.expressionManager?.setValue(name, cur + (target - cur) * 0.15);
      }
    } catch {}
    // Perched: spring-bone gravity points straight down. (An earlier
    // version tilted it toward the viewer to drape hair over the
    // window edge, but that read as gravity pulling forward.)
    // Standing restores the model's own gravity direction.
    try {
      const joints = currentVrm.springBoneManager?.joints;
      if (joints) {
        for (const j of joints) {
          const g = j.settings?.gravityDir;
          if (!g) continue;
          if (!j._origGravityDir) j._origGravityDir = g.clone();
          const want = perchMode ? DOWN : j._origGravityDir;
          g.lerp(want, 0.05);
          if (g.lengthSq() > 0) g.normalize();
        }
      }
    } catch {}
    // Lounge motions sit low in frame; lift the model while lounging.
    try {
      const wantY = perchMode === 'lounge' ? 0.55 : 0;
      currentVrm.scene.position.y += (wantY - currentVrm.scene.position.y) * 0.08;
    } catch {}
    currentVrm.update(delta);
  }
  controls.update();
  renderer.render(scene, camera);
});


// Text chat via Ollama (main process IPC, avoids CORS from file:// origin).
const bubbleEl = document.getElementById('bubble');
const chatForm = document.getElementById('chatbar');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');
const chatHistory = [];
let bubbleTimer = null;
function scheduleBubbleFade(ms = 10000) {
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => {
    bubbleEl.style.opacity = '0';
    setTimeout(() => { if (bubbleEl.style.opacity === '0') bubbleEl.style.display = 'none'; }, 1000);
  }, ms);
}
function showBubble(text) {
  bubbleEl.textContent = text;
  bubbleEl.style.display = 'block';
  bubbleEl.style.opacity = '1';
  bubbleEl.scrollTop = bubbleEl.scrollHeight;
  scheduleBubbleFade(Math.max(10000, text.length * 250));
}
// Irodori TTS: split reply into short sentences, synthesize and play
// sequentially sentence by sentence (next sentence is synthesized while
// the current one plays, so gaps stay small).
function splitSentences(text) {
  // Split by sentence: 。 ！ ？ and line breaks (not 、).
  const parts = String(text).match(/[^。！？!?\n]+[。！？!?]?/g) || [];
  const clauses = parts.map((s) => s.trim()).filter(Boolean);
  // Merge very short fragments into the previous clause so TTS
  // does not stutter on 1-2 character pieces.
  const merged = [];
  for (const c of clauses) {
    if (merged.length && c.replace(/[、，。！？!?]/g, '').length <= 2) {
      merged[merged.length - 1] += c;
    } else merged.push(c);
  }
  return merged;
}
let audioCtx = null;
let currentAudioSource = null;
function stopCurrentAudio() {
  if (currentAudioSource) {
    try { currentAudioSource.stop(); } catch {}
    currentAudioSource = null;
  }
  mouthLevel = 0;
}
async function playWavBase64(b64) {
  audioCtx = audioCtx || new AudioContext();
  if (audioCtx.state === 'suspended') await audioCtx.resume();
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const buffer = await audioCtx.decodeAudioData(bytes.buffer.slice(0));
  // Clause-by-clause synthesis makes loudness jump between clauses.
  // Plain sample RMS under-corrects short clauses (their energy is
  // concentrated in a few loud frames), so measure gated loudness
  // instead, in the spirit of BS.1770: 100ms frames, drop frames
  // below an absolute gate, then drop frames more than 12dB below
  // the ungated mean (silence and quiet tails). Tested against the
  // Irodori API: old method left gated levels spanning 0.102-0.178
  // across sample clauses; this lands every clause on the target.
  const mono = new Float32Array(buffer.length);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch);
    for (let i = 0; i < samples.length; i++) mono[i] += samples[i] / buffer.numberOfChannels;
  }
  const frameLen = Math.max(1, Math.floor(buffer.sampleRate * 0.1));
  const hop = Math.max(1, Math.floor(buffer.sampleRate * 0.05));
  const energies = [];
  for (let start = 0; start + frameLen <= mono.length; start += hop) {
    let sumSq = 0;
    for (let i = start; i < start + frameLen; i++) sumSq += mono[i] * mono[i];
    const energy = sumSq / frameLen;
    if (energy > 1e-6) energies.push(energy); // absolute gate, -60dB
  }
  let loudness = 0;
  if (energies.length) {
    const ungated = energies.reduce((a, b) => a + b, 0) / energies.length;
    const gate = ungated * Math.pow(10, -12 / 10); // relative gate, -12dB
    const gated = energies.filter((e) => e > gate);
    if (gated.length) loudness = Math.sqrt(gated.reduce((a, b) => a + b, 0) / gated.length);
  }
  const TARGET_LOUDNESS = 0.13;
  let gainValue = loudness > 0 ? TARGET_LOUDNESS / loudness : 1;
  gainValue = Math.min(5, Math.max(0.2, gainValue));
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  const gain = audioCtx.createGain();
  gain.gain.value = gainValue;
  // Gentle limiter only: boosted quiet clauses can peak past 1.0,
  // but heavy compression would re-introduce level differences
  // between clauses, so squash just the top few dB.
  const limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.12;
  const makeup = audioCtx.createGain();
  makeup.gain.value = 1.15;
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(gain).connect(limiter).connect(makeup).connect(analyser).connect(audioCtx.destination);
  const data = new Uint8Array(analyser.fftSize);
  let raf;
  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) { const d = (v - 128) / 128; sum += d * d; }
    mouthLevel = Math.min(1, Math.sqrt(sum / data.length) * 4);
    raf = requestAnimationFrame(tick);
  };
  tick();
  currentAudioSource = source;
  await new Promise((resolve) => { source.onended = resolve; source.start(); });
  if (currentAudioSource === source) currentAudioSource = null;
  cancelAnimationFrame(raf);
  mouthLevel = 0;
}
let speakToken = 0;
async function speakFureai(index) {
  const token = ++speakToken;
  stopCurrentAudio();
  const b64 = await window.viewerConfig.fureaiAudio(index);
  if (token !== speakToken || !b64) return;
  await playWavBase64(b64);
}
async function speakReply(reply) {
  clearTimeout(bubbleTimer);
  const token = ++speakToken;
  stopCurrentAudio();
  const sentences = splitSentences(reply);
  let pending = sentences.length ? window.viewerConfig.speak(sentences[0]) : null;
  for (let i = 0; i < sentences.length; i++) {
    const b64 = await pending;
    if (token !== speakToken) return;
    pending = i + 1 < sentences.length
      ? window.viewerConfig.speak(sentences[i + 1]) : null;
    if (b64) await playWavBase64(b64);
    if (token !== speakToken) return;
  }
  scheduleBubbleFade(5000);
}
for (const el of [bubbleEl, chatForm]) {
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
}
async function sendText(text) {
  if (!text || chatSend.disabled) return;
  chatHistory.push({ role: 'user', content: text });
  chatSend.disabled = true;
  showBubble('考え中…');
  setThinking(true);
  try {
    const result = await window.viewerConfig.chat(chatHistory);
    // chat returns { text }; tolerate a plain string from older main processes.
    const reply = typeof result === 'string' ? result : result.text;
    chatHistory.push({ role: 'assistant', content: reply });
    setThinking(false);
    showBubble(reply);
    { const em = expressionForText(reply); if (em) setExpression(em, 4000); }
    if (/おはよう|こんにちは|こんばんは|やっほー|ただいま|おかえり|バイバイ|さようなら|またね|おやすみ/.test(text) && wavingAction) {
      reactionAction = wavingAction;
      reactionUntil = performance.now() + 2500;
      updateMotion();
      setTimeout(updateMotion, 2600);
    }
    speakReply(reply).catch((err) => console.warn('TTS failed', err));
  } catch (err) {
    console.error(err);
    chatHistory.pop();
    showBubble('Ollamaにつながりませんでした。起動してるか確かめてくれませんか？');
  } finally {
    setThinking(false);
    chatSend.disabled = false;
    chatInput.focus();
  }
}
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = '';
  sendText(text);
});

// Tray integration: chat open focuses the input; conversation reset
// either keeps an LLM summary as context or clears everything.
window.viewerConfig?.onChatFocus?.(() => chatInput.focus());
window.viewerConfig?.onResetFull?.(() => {
  chatHistory.length = 0;
  speakToken++;
  showBubble('会話を完全初期化しました。はじめまして、ですね。');
});
window.viewerConfig?.onResetSummary?.(async () => {
  if (!chatHistory.length) {
    showBubble('まだ会話がありません。');
    return;
  }
  showBubble('要約しています…');
  setThinking(true);
  try {
    const summary = await window.viewerConfig.summarize(chatHistory);
    chatHistory.length = 0;
    if (summary) {
      chatHistory.push({ role: 'system', content: 'これまでの会話の要約：' + summary });
    }
    showBubble('要約だけ残してリセットしました。' + (summary ? '\n' + summary : ''));
  } catch (err) {
    console.error(err);
    showBubble('要約に失敗しました。履歴はそのまま残してあります。');
  } finally {
    setThinking(false);
  }
});

// Voice input: mic button toggles recording; on stop the audio goes to
// the resident faster-whisper process and the transcript is sent as chat.
const micBtn = document.getElementById('mic-btn');
let recorder = null;
// Decode the recording and re-encode as 16kHz mono WAV for whisper.cpp.
async function blobToWav16k(blob) {
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const frames = Math.max(1, Math.floor(audio.duration * 16000));
    const offline = new OfflineAudioContext(1, frames, 16000);
    const src = offline.createBufferSource();
    src.buffer = audio;
    src.connect(offline.destination);
    src.start();
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    writeStr(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, 'WAVEfmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    writeStr(36, 'data'); view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const v = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return buffer;
  } finally {
    ctx.close();
  }
}
let recordChunks = [];
let recordTimer = null;
function stopRecording() {
  if (recorder && recorder.state === 'recording') recorder.stop();
}
async function startRecording() {
  if (recorder) return;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    console.error(err);
    showBubble('マイクが使えませんでした。Windowsの設定→プライバシー→マイクで、デスクトップアプリの許可を確かめてくれませんか？');
    return;
  }
  speakToken++; // stop TTS so the mic does not pick up her own voice
  recordChunks = [];
  recorder = new MediaRecorder(stream);
  recorder.addEventListener('dataavailable', (e) => {
    if (e.data.size) recordChunks.push(e.data);
  });
  recorder.addEventListener('stop', async () => {
    clearTimeout(recordTimer);
    stream.getTracks().forEach((t) => t.stop());
    micBtn.classList.remove('recording');
    micBtn.innerHTML = '<img src="assets/mic.png" alt="マイク" style="width:22px;height:22px;display:block">';
    const blob = new Blob(recordChunks, { type: recorder.mimeType });
    recorder = null;
    if (!blob.size) return;
    micBtn.disabled = true;
    showBubble('聞き取り中…');
    try {
      const wav = await blobToWav16k(blob);
      const bytes = new Uint8Array(wav);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const text = (await window.viewerConfig.transcribe(btoa(binary))).trim();
      if (text) {
        await sendText(text);
      } else {
        showBubble('聞き取れませんでした。もう一度試してくれませんか？');
      }
    } catch (err) {
      console.error(err);
      showBubble('音声認識に失敗しました。設定画面でWhisperモデルをダウンロード済みか確かめてくれませんか？');
    } finally {
      micBtn.disabled = false;
    }
  });
  recorder.start();
  micBtn.classList.add('recording');
  micBtn.textContent = '⏹';
  showBubble('聞いています。話し終わったら⏹を押してくれませんか？');
  recordTimer = setTimeout(stopRecording, 30000);
}
micBtn.addEventListener('click', () => {
  if (recorder && recorder.state === 'recording') stopRecording();
  else startRecording();
});
// Push-to-talk: hold the configured key to record, release to send.
window.viewerConfig?.onPtt?.((down) => {
  if (down) startRecording();
  else stopRecording();
});

// Alarm / timer / pomodoro display + notifications.
const timerDisplayEl = document.getElementById('timer-display');
window.viewerConfig?.onTimerDisplay?.((d) => {
  if (!d) { timerDisplayEl.style.display = 'none'; return; }
  timerDisplayEl.textContent = d.label;
  timerDisplayEl.style.display = 'block';
});
window.viewerConfig?.onTimerNotify?.(async (d) => {
  if (!d) return;
  showBubble(d.text);
  setExpression('happy', 3000);
  if (d.voice) {
    try {
      const b64 = await window.viewerConfig.timerVoice(d.voice);
      if (b64) await playWavBase64(b64);
    } catch (e) { console.warn('Timer voice failed', e); }
  }
});
