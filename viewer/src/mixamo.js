// Retarget an FBX animation onto a VRM humanoid rig.
// Based on the approach in @pixiv/three-vrm examples (loadMixamoAnimation).
// Source rigs: Mixamo (mixamorig*) and VRM standard bones (J_Bip_*),
// e.g. motions made in Blender on a VRM model's armature.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const mixamoVRMRigMap = {
  mixamorigHips: 'hips',
  mixamorigSpine: 'spine',
  mixamorigSpine1: 'chest',
  mixamorigSpine2: 'upperChest',
  mixamorigNeck: 'neck',
  mixamorigHead: 'head',
  mixamorigLeftShoulder: 'leftShoulder',
  mixamorigLeftArm: 'leftUpperArm',
  mixamorigLeftForeArm: 'leftLowerArm',
  mixamorigLeftHand: 'leftHand',
  mixamorigLeftHandThumb1: 'leftThumbMetacarpal',
  mixamorigLeftHandThumb2: 'leftThumbProximal',
  mixamorigLeftHandThumb3: 'leftThumbDistal',
  mixamorigLeftHandIndex1: 'leftIndexProximal',
  mixamorigLeftHandIndex2: 'leftIndexIntermediate',
  mixamorigLeftHandIndex3: 'leftIndexDistal',
  mixamorigLeftHandMiddle1: 'leftMiddleProximal',
  mixamorigLeftHandMiddle2: 'leftMiddleIntermediate',
  mixamorigLeftHandMiddle3: 'leftMiddleDistal',
  mixamorigLeftHandRing1: 'leftRingProximal',
  mixamorigLeftHandRing2: 'leftRingIntermediate',
  mixamorigLeftHandRing3: 'leftRingDistal',
  mixamorigLeftHandPinky1: 'leftLittleProximal',
  mixamorigLeftHandPinky2: 'leftLittleIntermediate',
  mixamorigLeftHandPinky3: 'leftLittleDistal',
  mixamorigRightShoulder: 'rightShoulder',
  mixamorigRightArm: 'rightUpperArm',
  mixamorigRightForeArm: 'rightLowerArm',
  mixamorigRightHand: 'rightHand',
  mixamorigRightHandThumb1: 'rightThumbMetacarpal',
  mixamorigRightHandThumb2: 'rightThumbProximal',
  mixamorigRightHandThumb3: 'rightThumbDistal',
  mixamorigRightHandIndex1: 'rightIndexProximal',
  mixamorigRightHandIndex2: 'rightIndexIntermediate',
  mixamorigRightHandIndex3: 'rightIndexDistal',
  mixamorigRightHandMiddle1: 'rightMiddleProximal',
  mixamorigRightHandMiddle2: 'rightMiddleIntermediate',
  mixamorigRightHandMiddle3: 'rightMiddleDistal',
  mixamorigRightHandRing1: 'rightRingProximal',
  mixamorigRightHandRing2: 'rightRingIntermediate',
  mixamorigRightHandRing3: 'rightRingDistal',
  mixamorigRightHandPinky1: 'rightLittleProximal',
  mixamorigRightHandPinky2: 'rightLittleIntermediate',
  mixamorigRightHandPinky3: 'rightLittleDistal',
  mixamorigLeftUpLeg: 'leftUpperLeg',
  mixamorigLeftLeg: 'leftLowerLeg',
  mixamorigLeftFoot: 'leftFoot',
  mixamorigLeftToeBase: 'leftToes',
  mixamorigRightUpLeg: 'rightUpperLeg',
  mixamorigRightLeg: 'rightLowerLeg',
  mixamorigRightFoot: 'rightFoot',
  mixamorigRightToeBase: 'rightToes',
};

// VRM standard bone names (VRoid / VRM addon in Blender) -> three-vrm
// humanoid bone names.
const vrmBoneRigMap = {
  J_Bip_C_Hips: 'hips',
  J_Bip_C_Spine: 'spine',
  J_Bip_C_Chest: 'chest',
  J_Bip_C_UpperChest: 'upperChest',
  J_Bip_C_Neck: 'neck',
  J_Bip_C_Head: 'head',
};
for (const [prefix, side] of [['J_Bip_L_', 'left'], ['J_Bip_R_', 'right']]) {
  const bones = {
    Shoulder: 'Shoulder',
    UpperArm: 'UpperArm',
    LowerArm: 'LowerArm',
    Hand: 'Hand',
    Thumb1: 'ThumbMetacarpal',
    Thumb2: 'ThumbProximal',
    Thumb3: 'ThumbDistal',
    Index1: 'IndexProximal',
    Index2: 'IndexIntermediate',
    Index3: 'IndexDistal',
    Middle1: 'MiddleProximal',
    Middle2: 'MiddleIntermediate',
    Middle3: 'MiddleDistal',
    Ring1: 'RingProximal',
    Ring2: 'RingIntermediate',
    Ring3: 'RingDistal',
    Little1: 'LittleProximal',
    Little2: 'LittleIntermediate',
    Little3: 'LittleDistal',
    UpperLeg: 'UpperLeg',
    LowerLeg: 'LowerLeg',
    Foot: 'Foot',
    ToeBase: 'Toes',
  };
  for (const [src, dst] of Object.entries(bones)) {
    vrmBoneRigMap[prefix + src] = side + dst;
  }
}

// Normalized humanoid bone names, as exported by Blender's VRM addon
// humanoid armature. FBXLoader strips '.' from node names, so
// 'upper_arm.L' arrives as 'upper_armL'.
const normalizedBoneRigMap = {
  hips: 'hips',
  spine: 'spine',
  chest: 'chest',
  upper_chest: 'upperChest',
  neck: 'neck',
  head: 'head',
};
for (const [suffix, side] of [['L', 'left'], ['R', 'right']]) {
  const bones = {
    shoulder: 'Shoulder',
    upper_arm: 'UpperArm',
    lower_arm: 'LowerArm',
    hand: 'Hand',
    thumb_proximal: 'ThumbMetacarpal',
    thumb_intermediate: 'ThumbProximal',
    thumb_distal: 'ThumbDistal',
    index_proximal: 'IndexProximal',
    index_intermediate: 'IndexIntermediate',
    index_distal: 'IndexDistal',
    middle_proximal: 'MiddleProximal',
    middle_intermediate: 'MiddleIntermediate',
    middle_distal: 'MiddleDistal',
    ring_proximal: 'RingProximal',
    ring_intermediate: 'RingIntermediate',
    ring_distal: 'RingDistal',
    little_proximal: 'LittleProximal',
    little_intermediate: 'LittleIntermediate',
    little_distal: 'LittleDistal',
    upper_leg: 'UpperLeg',
    lower_leg: 'LowerLeg',
    foot: 'Foot',
    toes: 'Toes',
  };
  for (const [src, dst] of Object.entries(bones)) {
    normalizedBoneRigMap[src + suffix] = side + dst;
  }
}

const rigMap = { ...mixamoVRMRigMap, ...vrmBoneRigMap, ...normalizedBoneRigMap };

// Blender's FBX export writes the posed armature into the bone nodes, so
// for normalized-name rigs the bind pose is NOT the rest pose: retargeting
// against it cancels the pose itself (arms-down idle stays in T-pose).
// Use the VRM addon humanoid armature's standard rest rotations instead.
// Bones not listed here rest at identity; foot/toes/thumb_proximal rest
// rotations depend on the model, so those keep the FBX node value.
const normalizedRestEuler = {
  shoulderL: [-90, -90, 0],
  shoulderR: [-90, 90, 0],
  upper_legL: [180, 0, 0],
  upper_legR: [180, 0, 0],
};
const normalizedRestFromFbx = new Set([
  'footL', 'footR', 'toesL', 'toesR', 'thumb_proximalL', 'thumb_proximalR',
]);
function syntheticRestWorldQuaternion(node) {
  const chain = [];
  for (let n = node; n; n = n.parent) chain.unshift(n);
  const world = new THREE.Quaternion();
  for (const n of chain) {
    if (n.name === 'root') {
      // The armature's root bone rests at a plain X-90 axis conversion;
      // its FBX node value is the posed sway at export time.
      world.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.PI / 2, 0, 0, 'ZYX')));
    } else if (!(n.name in normalizedBoneRigMap) || normalizedRestFromFbx.has(n.name)) {
      world.multiply(n.quaternion);
    } else if (normalizedRestEuler[n.name]) {
      const [x, y, z] = normalizedRestEuler[n.name];
      const rad = Math.PI / 180;
      world.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(x * rad, y * rad, z * rad, 'ZYX')));
    }
    // Other normalized bones rest at identity: nothing to multiply.
  }
  return world;
}

// Blender's "All Actions" FBX export packs every action into one file as
// separate clips named '<armature>|<action>'. Pick the clip whose action
// name matches the motion file name (Idle01.fbx -> 'Idle01' or 'Idle1'),
// so one exported file can serve as a specific motion slot. Falls back to
// the Mixamo clip, then to the first clip.
function normalizeClipName(name) {
  return name.toLowerCase().replace(/[\s_-]+/g, '')
    .replace(/(\d+)$/, (m) => String(parseInt(m, 10)));
}
function pickClip(animations, url) {
  let base = '';
  try {
    base = decodeURIComponent(new URL(url).pathname).split('/').pop() || '';
  } catch {
    base = String(url).split(/[\\/]/).pop() || '';
  }
  base = base.replace(/\.[^.]*$/, '');
  const wanted = normalizeClipName(base);
  const byName = wanted && animations.find((c) => {
    const action = c.name.split('|').pop();
    return normalizeClipName(action) === wanted;
  });
  return byName
    || THREE.AnimationClip.findByName(animations, 'mixamo.com')
    || animations[0];
}

// Sample a keyframe track at time t (lerp for vectors, slerp for quats).
function sampleTrack(track, t, out, isQuat) {
  const times = track.times, values = track.values, stride = isQuat ? 4 : 3;
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const t0 = times[i], t1 = times[Math.min(i + 1, times.length - 1)];
  const a = t1 > t0 ? THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1) : 0;
  if (isQuat) {
    const q0 = new THREE.Quaternion().fromArray(values, i * stride);
    const q1 = new THREE.Quaternion().fromArray(values, Math.min(i + 1, times.length - 1) * stride);
    return out.copy(q0).slerp(q1, a);
  }
  const v0 = new THREE.Vector3().fromArray(values, i * stride);
  const v1 = new THREE.Vector3().fromArray(values, Math.min(i + 1, times.length - 1) * stride);
  return out.copy(v0).lerp(v1, a);
}

export async function loadMixamoAnimation(url, vrm) {
  const loader = new FBXLoader();
  const asset = await loader.loadAsync(url);
  const clip = pickClip(asset.animations, url);
  if (!clip) throw new Error('FBXにアニメーションが見つからない');
  if (asset.animations.length > 1) {
    window.viewerConfig?.logError?.('motion clips url=' + url
      + ' selected=' + clip.name
      + ' available=' + asset.animations.map((c) => c.name).join(','));
  }

  // Blender motions may animate the armature's root bone (e.g. rotating
  // the whole body about a 3D-cursor pivot for a hanging sway). 'root'
  // has no VRM counterpart, so fold its motion into hips: the composed
  // hips track is relative to the armature, and its position is remapped
  // from the armature's Z-up frame to VRM's Y-up frame.
  let clipTracks = clip.tracks;
  let hipsComposed = false;
  const rootQuatTrack = clipTracks.find((t) => t.name === 'root.quaternion');
  const rootPosTrack = clipTracks.find((t) => t.name === 'root.position');
  const hipsNode = asset.getObjectByName('hips');
  if ((rootQuatTrack || rootPosTrack) && hipsNode?.parent?.name === 'root') {
    const rootNode = hipsNode.parent;
    const qRoot = new THREE.Quaternion(), qHips = new THREE.Quaternion();
    const pRoot = new THREE.Vector3(), pHips = new THREE.Vector3();
    clipTracks = clipTracks.map((track) => {
      if (track.name === 'hips.quaternion' && rootQuatTrack) {
        const values = Array.from(track.values);
        for (let i = 0; i < track.times.length; i++) {
          sampleTrack(rootQuatTrack, track.times[i], qRoot, true);
          qHips.fromArray(values, i * 4);
          qRoot.multiply(qHips).toArray(values, i * 4);
        }
        hipsComposed = true;
        return new THREE.QuaternionKeyframeTrack(track.name, track.times, values);
      }
      if (track.name === 'hips.position' && (rootQuatTrack || rootPosTrack)) {
        const values = Array.from(track.values);
        for (let i = 0; i < track.times.length; i++) {
          if (rootQuatTrack) sampleTrack(rootQuatTrack, track.times[i], qRoot, true);
          else qRoot.copy(rootNode.quaternion);
          if (rootPosTrack) sampleTrack(rootPosTrack, track.times[i], pRoot, false);
          else pRoot.copy(rootNode.position);
          pHips.fromArray(values, i * 3).applyQuaternion(qRoot).add(pRoot);
          // Armature frame is Z-up; VRM is Y-up: (x, y, z) -> (x, z, -y).
          values[i * 3] = pHips.x;
          values[i * 3 + 1] = pHips.z;
          values[i * 3 + 2] = -pHips.y;
        }
        hipsComposed = true;
        return new THREE.VectorKeyframeTrack(track.name, track.times, values);
      }
      return track;
    });
  }

  // Blender's FBX export also writes the posed armature into the bone
  // nodes for J_Bip rigs, so the bind pose is not the rest pose there
  // either (an arms-down idle stays in T-pose). The VRM addon armature
  // carries a 'T-Pose' action holding every bone's rest rotation, and
  // "All Actions" export packs it into the file: use it as the rest
  // pose when present. Without it, fall back to the bind pose.
  const restClip = asset.animations.find((c) => c !== clip
    && normalizeClipName(c.name.split('|').pop()) === 'tpose');
  const restLocalQuats = new Map();
  if (restClip) {
    for (const t of restClip.tracks) {
      if (t instanceof THREE.QuaternionKeyframeTrack) {
        restLocalQuats.set(t.name.slice(0, t.name.lastIndexOf('.')),
          new THREE.Quaternion().fromArray(t.values, 0));
      }
    }
  }
  function tPoseRestWorldQuaternion(node) {
    const chain = [];
    for (let n = node; n; n = n.parent) chain.unshift(n);
    const world = new THREE.Quaternion();
    for (const n of chain) world.multiply(restLocalQuats.get(n.name) || n.quaternion);
    return world;
  }

  // J_Bip rigs hang the hips under Armature > Root > Global > Position.
  // Rotating the whole body about a 3D-cursor pivot (hanging sway) lands
  // in the Root bone, which has no VRM counterpart and would be dropped,
  // leaving only the limb motion. Fold animated ancestors into the hips
  // track: q' = A_rest^-1 * A_anim * q_hips, so the retarget formula
  // below yields the true world rotation, and the hips position becomes
  // its world position. Static ancestors (idle, greeting) are left
  // untouched. Ancestor scale is ignored: FBXLoader already converts
  // node positions to metres (the Armature node's scale is 100).
  let ancestorComposed = false;
  const jbipHipsNode = asset.getObjectByName('J_Bip_C_Hips');
  if (jbipHipsNode) {
    const ancestors = [];
    for (let n = jbipHipsNode.parent; n && n.parent; n = n.parent) ancestors.unshift(n);
    const ancestorTracks = ancestors.map((n) => ({
      node: n,
      quat: clipTracks.find((t) => t.name === n.name + '.quaternion'),
      pos: clipTracks.find((t) => t.name === n.name + '.position'),
    }));
    const varies = ancestorTracks.some(({ quat, pos }) => {
      if (quat) {
        const q0 = new THREE.Quaternion().fromArray(quat.values, 0);
        const q = new THREE.Quaternion();
        for (let i = 0; i < quat.times.length; i++) {
          q.fromArray(quat.values, i * 4);
          if (2 * Math.acos(Math.min(1, Math.abs(q0.dot(q)))) > 0.002) return true;
        }
      }
      if (pos) {
        for (let a = 0; a < 3; a++) {
          let min = Infinity, max = -Infinity;
          for (let i = 0; i < pos.times.length; i++) {
            const v = pos.values[i * 3 + a];
            if (v < min) min = v;
            if (v > max) max = v;
          }
          if (max - min > 0.001) return true;
        }
      }
      return false;
    });
    if (varies) {
      const restWorldQ = tPoseRestWorldQuaternion(jbipHipsNode.parent);
      const qTmp = new THREE.Quaternion(), pTmp = new THREE.Vector3();
      // Ancestor world transform at time t, as {q, p}.
      const ancestorAt = (t) => {
        const q = new THREE.Quaternion(), p = new THREE.Vector3();
        for (const { node, quat, pos } of ancestorTracks) {
          if (quat) sampleTrack(quat, t, qTmp, true); else qTmp.copy(node.quaternion);
          if (pos) sampleTrack(pos, t, pTmp, false); else pTmp.copy(node.position);
          p.add(pTmp.clone().applyQuaternion(q));
          q.multiply(qTmp);
        }
        return { q, p };
      };
      clipTracks = clipTracks.map((track) => {
        if (track.name === 'J_Bip_C_Hips.quaternion') {
          const values = Array.from(track.values);
          const qHips = new THREE.Quaternion();
          for (let i = 0; i < track.times.length; i++) {
            const { q } = ancestorAt(track.times[i]);
            qHips.fromArray(values, i * 4);
            restWorldQ.clone().invert().multiply(q).multiply(qHips)
              .toArray(values, i * 4);
          }
          ancestorComposed = true;
          return new THREE.QuaternionKeyframeTrack(track.name, track.times, values);
        }
        if (track.name === 'J_Bip_C_Hips.position') {
          const values = Array.from(track.values);
          const pHips = new THREE.Vector3();
          for (let i = 0; i < track.times.length; i++) {
            const { q, p } = ancestorAt(track.times[i]);
            pHips.fromArray(values, i * 3).applyQuaternion(q).add(p)
              .toArray(values, i * 3);
          }
          ancestorComposed = true;
          return new THREE.VectorKeyframeTrack(track.name, track.times, values);
        }
        return track;
      });
    }
  }

  const tracks = [];
  const restRotationInverse = new THREE.Quaternion();
  const parentRestWorldRotation = new THREE.Quaternion();
  const quatA = new THREE.Quaternion();

  for (const track of clipTracks) {
    const dot = track.name.lastIndexOf('.');
    const mixamoRigName = track.name.slice(0, dot);
    const propertyName = track.name.slice(dot + 1);
    const vrmBoneName = rigMap[mixamoRigName];
    if (!vrmBoneName) continue;
    const vrmNode = vrm.humanoid.getNormalizedBoneNode(vrmBoneName);
    const mixamoRigNode = asset.getObjectByName(mixamoRigName);
    if (!vrmNode || !mixamoRigNode) continue;

    if (track instanceof THREE.QuaternionKeyframeTrack) {
      if (mixamoRigName in normalizedBoneRigMap) {
        restRotationInverse.copy(syntheticRestWorldQuaternion(mixamoRigNode)).invert();
        // Composed hips motion is relative to the armature, above root.
        const parentNode = (hipsComposed && vrmBoneName === 'hips')
          ? mixamoRigNode.parent.parent : mixamoRigNode.parent;
        parentRestWorldRotation.copy(syntheticRestWorldQuaternion(parentNode));
      } else if (restClip && mixamoRigName in vrmBoneRigMap) {
        restRotationInverse.copy(tPoseRestWorldQuaternion(mixamoRigNode)).invert();
        parentRestWorldRotation.copy(tPoseRestWorldQuaternion(mixamoRigNode.parent));
      } else {
        mixamoRigNode.getWorldQuaternion(restRotationInverse).invert();
        mixamoRigNode.parent.getWorldQuaternion(parentRestWorldRotation);
      }
      const values = Array.from(track.values);
      for (let i = 0; i < values.length; i += 4) {
        quatA.fromArray(values.slice(i, i + 4));
        quatA.premultiply(parentRestWorldRotation).multiply(restRotationInverse);
        if (vrm.meta?.metaVersion === '0') { quatA.x = -quatA.x; quatA.z = -quatA.z; }
        quatA.toArray(values, i);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${vrmNode.name}.${propertyName}`, track.times, values,
      ));
    } else if (track instanceof THREE.VectorKeyframeTrack && propertyName === 'position') {
      // Only hips translation carries over; other bones' position tracks
      // are source-rig bone offsets and would distort the model.
      // Blender exports carry them for every bone, Mixamo only for hips.
      if (vrmBoneName !== 'hips') continue;
      // Mixamo units are centimetres, Blender's are metres; VRM is metres.
      // Composed hips values are already in VRM-frame metres.
      const maxAbs = Math.max(...Array.from(track.values, Math.abs));
      const scale = (hipsComposed || ancestorComposed) ? 1 : (maxAbs > 10 ? 0.01 : 1);
      const isVrm0 = vrm.meta?.metaVersion === '0';
      const values = Array.from(track.values, (v, i) =>
        (isVrm0 && i % 3 !== 1 ? -v : v) * scale);
      tracks.push(new THREE.VectorKeyframeTrack(
        `${vrmNode.name}.${propertyName}`, track.times, values,
      ));
    }
  }
  if (!tracks.length) throw new Error('リターゲットできるトラックがない');
  return new THREE.AnimationClip(clip.name || 'mixamo', clip.duration, tracks);
}

// Mirror a retargeted clip left<->right, so a motion authored for one
// screen edge (Peeking, authored for the right edge) also works on the
// other without authoring a second file. Tracks here are already on
// normalized humanoid bones: swap left/right bones, reflect each
// local rotation across the sagittal plane (quaternion x,y,z,w ->
// x,-y,-z,w), and flip the hips position x.
export function mirrorAnimationClip(clip, vrm) {
  const nodeNameByBone = new Map();
  const boneByNodeName = new Map();
  for (const boneName of new Set(Object.values(rigMap))) {
    const node = vrm.humanoid.getNormalizedBoneNode(boneName);
    if (!node) continue;
    nodeNameByBone.set(boneName, node.name);
    boneByNodeName.set(node.name, boneName);
  }
  const mirroredBone = (boneName) => boneName.startsWith('left')
    ? 'right' + boneName.slice(4)
    : boneName.startsWith('right') ? 'left' + boneName.slice(5) : boneName;
  const tracks = [];
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.');
    const boneName = boneByNodeName.get(track.name.slice(0, dot));
    if (!boneName) continue;
    const targetName = nodeNameByBone.get(mirroredBone(boneName));
    if (!targetName) continue;
    const propertyName = track.name.slice(dot + 1);
    const values = Array.from(track.values);
    if (track instanceof THREE.QuaternionKeyframeTrack) {
      for (let i = 0; i < values.length; i += 4) {
        values[i + 1] = -values[i + 1];
        values[i + 2] = -values[i + 2];
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${targetName}.${propertyName}`, track.times, values,
      ));
    } else if (track instanceof THREE.VectorKeyframeTrack) {
      for (let i = 0; i < values.length; i += 3) values[i] = -values[i];
      tracks.push(new THREE.VectorKeyframeTrack(
        `${targetName}.${propertyName}`, track.times, values,
      ));
    }
  }
  return new THREE.AnimationClip((clip.name || 'mixamo') + '-mirrored', clip.duration, tracks);
}
