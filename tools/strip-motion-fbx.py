#!/usr/bin/env python3
"""Shrink a Blender-exported motion FBX for bundling with Dear VRM.

Blender's "All Actions" FBX export packs every action plus the whole
model (geometry, skinning, materials, spring/collider bones) into each
file, so the seventh motion file carries all seven actions and the mesh
again. Dear VRM only plays the action matching the file name (plus the
'T-Pose' action, which it uses as the rest pose for J_Bip rigs), only
retargets humanoid bones, and ignores scale tracks and non-hips
translation. This tool rewrites a binary FBX keeping just that:

  - the action matching the file name (or --action), plus 'T-Pose'
  - rotation curves for humanoid bones and the hips' ancestors
  - translation curves for the hips and its ancestors only
  - the bone hierarchy nodes those curves target

Geometry, deformers, poses, materials, textures and every other action
are dropped. The result is typically a tenth of the original size and
plays identically in Dear VRM.

Usage:
  python strip-motion-fbx.py Idle01.fbx [more.fbx ...]
      Rewrite each file in place (original kept as <name>.fbx.bak).
  python strip-motion-fbx.py --out-dir stripped Idle01.fbx ...
      Write stripped copies to a folder instead.
  python strip-motion-fbx.py --action Peeking in.fbx
      Pick a specific action instead of matching the file name.
"""
import argparse
import os
import re
import struct
import sys

# Humanoid bone names Dear VRM retargets (mirrors viewer/src/mixamo.js).
KEEP_BONES = set()
for _c in ('Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head'):
    KEEP_BONES.add('J_Bip_C_' + _c)
for _side in ('L', 'R'):
    for _b in ('Shoulder', 'UpperArm', 'LowerArm', 'Hand',
               'Thumb1', 'Thumb2', 'Thumb3',
               'Index1', 'Index2', 'Index3',
               'Middle1', 'Middle2', 'Middle3',
               'Ring1', 'Ring2', 'Ring3',
               'Little1', 'Little2', 'Little3',
               'UpperLeg', 'LowerLeg', 'Foot', 'ToeBase'):
        KEEP_BONES.add(f'J_Bip_{_side}_{_b}')
for _c in ('hips', 'spine', 'chest', 'upper_chest', 'neck', 'head', 'root'):
    KEEP_BONES.add(_c)
for _side in ('L', 'R'):
    for _b in ('shoulder', 'upper_arm', 'lower_arm', 'hand',
               'thumb_proximal', 'thumb_intermediate', 'thumb_distal',
               'index_proximal', 'index_intermediate', 'index_distal',
               'middle_proximal', 'middle_intermediate', 'middle_distal',
               'ring_proximal', 'ring_intermediate', 'ring_distal',
               'little_proximal', 'little_intermediate', 'little_distal',
               'upper_leg', 'lower_leg', 'foot', 'toes'):
        KEEP_BONES.add(f'{_b}.{_side}')
HIPS_NAMES = {'J_Bip_C_Hips', 'hips', 'mixamorigHips'}


def is_keep_bone(name):
    return name in KEEP_BONES or name.startswith('mixamorig')


def normalize_action(name):
    name = re.sub(r'[\s_-]+', '', name.lower())
    return re.sub(r'(\d+)$', lambda m: str(int(m.group(1))), name)


class Node:
    __slots__ = ('name', 'props_raw', 'nprops', 'children', 'had_children')

    def __init__(self, name, props_raw, nprops, children, had_children):
        self.name = name
        self.props_raw = props_raw
        self.nprops = nprops
        self.children = children
        self.had_children = had_children

    def props(self):
        return parse_props(self.props_raw, self.nprops)


def parse_props(raw, n):
    out = []
    pos = 0
    for _ in range(n):
        t = chr(raw[pos]); pos += 1
        if t == 'S':
            ln = struct.unpack_from('<I', raw, pos)[0]; pos += 4
            out.append(raw[pos:pos + ln].decode('utf-8', 'replace')); pos += ln
        elif t == 'L':
            out.append(struct.unpack_from('<q', raw, pos)[0]); pos += 8
        elif t == 'I':
            out.append(struct.unpack_from('<i', raw, pos)[0]); pos += 4
        elif t == 'D':
            out.append(struct.unpack_from('<d', raw, pos)[0]); pos += 8
        elif t == 'F':
            out.append(struct.unpack_from('<f', raw, pos)[0]); pos += 4
        elif t == 'Y':
            out.append(struct.unpack_from('<h', raw, pos)[0]); pos += 2
        elif t == 'C':
            out.append(raw[pos]); pos += 1
        elif t in 'fdlib':
            _ln, _enc, clen = struct.unpack_from('<III', raw, pos)
            pos += 12 + clen
            out.append(None)
        elif t == 'R':
            ln = struct.unpack_from('<I', raw, pos)[0]; pos += 4 + ln
            out.append(None)
        else:
            raise ValueError(f'unknown FBX property type {t!r}')
    return out


def make_props(values):
    raw = b''
    for v in values:
        if isinstance(v, str):
            b = v.encode('utf-8')
            raw += b'S' + struct.pack('<I', len(b)) + b
        elif isinstance(v, int):
            raw += b'I' + struct.pack('<i', v)
        else:
            raise TypeError(v)
    return raw


def parse_nodes(data, start, end, wide):
    nodes = []
    pos = start
    hdr = 25 if wide else 13
    while pos < end:
        if wide:
            endoff, nprops, proplen = struct.unpack_from('<QQQ', data, pos)
        else:
            endoff, nprops, proplen = struct.unpack_from('<III', data, pos)
        namelen = data[pos + hdr - 1]
        if endoff == 0:
            break
        name = data[pos + hdr:pos + hdr + namelen].decode('utf-8', 'replace')
        ps = pos + hdr + namelen
        children = []
        had_children = ps + proplen < endoff
        if had_children:
            children, _ = parse_nodes(data, ps + proplen, endoff, wide)
        nodes.append(Node(name, data[ps:ps + proplen], nprops, children,
                          had_children))
        pos = endoff
    return nodes, pos


def serialize(nodes, wide, offset):
    out = b''
    hdr = 25 if wide else 13
    for node in nodes:
        name_b = node.name.encode('utf-8')
        child_bytes = b''
        if node.children or node.had_children:
            start = offset + len(out) + hdr + len(name_b) + len(node.props_raw)
            child_bytes = serialize(node.children, wide, start)
            child_bytes += b'\x00' * hdr  # null sentinel
        endoff = offset + len(out) + hdr + len(name_b) \
            + len(node.props_raw) + len(child_bytes)
        if wide:
            head = struct.pack('<QQQ', endoff, node.nprops, len(node.props_raw))
        else:
            head = struct.pack('<III', endoff, node.nprops, len(node.props_raw))
        out += head + bytes([len(name_b)]) + name_b + node.props_raw + child_bytes
    return out


def obj_name(node):
    p = node.props()
    return p[1].split('\x00')[0] if len(p) > 1 and isinstance(p[1], str) else ''


def strip(data, wanted_action):
    if data[:21] != b'Kaydara FBX Binary  \x00':
        raise ValueError('not a binary FBX file')
    version = struct.unpack_from('<I', data, 23)[0]
    wide = version >= 7500
    top, consumed = parse_nodes(data, 27, len(data), wide)
    footer = data[consumed:]

    objects_node = next((n for n in top if n.name == 'Objects'), None)
    connections_node = next((n for n in top if n.name == 'Connections'), None)
    if objects_node is None or connections_node is None:
        raise ValueError('FBX has no Objects/Connections')
    objects = {}
    for node in objects_node.children:
        p = node.props()
        if p and isinstance(p[0], int):
            objects[p[0]] = node

    conns = []
    for node in connections_node.children:
        p = node.props()
        if len(p) >= 3:
            conns.append((p[0], p[1], p[2], p[3] if len(p) > 3 else '', node))

    # Pick the stacks to keep: the wanted action plus T-Pose (rest pose).
    stacks = [n for n in objects_node.children if n.name == 'AnimationStack']
    if not stacks:
        raise ValueError('FBX has no animation')
    wanted = normalize_action(wanted_action)
    target = None
    for s in stacks:
        action = obj_name(s).split('|').pop()
        if normalize_action(action) == wanted:
            target = s
            break
    if target is None and len(stacks) == 1:
        target = stacks[0]
    if target is None:
        names = ', '.join(obj_name(s).split('|').pop() for s in stacks)
        raise ValueError(f'no action matching {wanted_action!r} (has: {names})')
    keep_stacks = {target.props()[0]}
    for s in stacks:
        if normalize_action(obj_name(s).split('|').pop()) == 'tpose':
            keep_stacks.add(s.props()[0])

    # Bone models to keep, plus the hips' ancestor chain (Root/Global/...
    # carry whole-body sway that Dear VRM folds into the hips).
    parent_of = {}
    for _t, child, parent, _prop, _n in conns:
        if child in objects and objects[child].name == 'Model' \
                and (parent == 0 or (parent in objects
                                     and objects[parent].name == 'Model')):
            parent_of[child] = parent
    keep_models = set()
    hips_ids = set()
    for oid, node in objects.items():
        if node.name != 'Model':
            continue
        name = obj_name(node)
        if is_keep_bone(name):
            keep_models.add(oid)
            if name in HIPS_NAMES:
                hips_ids.add(oid)
    ancestor_ids = set()
    for hid in hips_ids:
        p = parent_of.get(hid, 0)
        while p:
            ancestor_ids.add(p)
            keep_models.add(p)
            p = parent_of.get(p, 0)
    # Keep the parent chain of every kept bone so the hierarchy is whole.
    for oid in list(keep_models):
        p = parent_of.get(oid, 0)
        while p:
            keep_models.add(p)
            p = parent_of.get(p, 0)

    # Layers of kept stacks, then curve nodes targeting kept bones.
    keep = set(keep_stacks) | keep_models
    layer_ids = set()
    for _t, child, parent, _prop, _n in conns:
        if parent in keep_stacks and child in objects \
                and objects[child].name == 'AnimationLayer':
            layer_ids.add(child)
    keep |= layer_ids
    curve_node_layer = {}
    curve_node_target = {}
    for _t, child, parent, prop, _n in conns:
        if child not in objects:
            continue
        if objects[child].name == 'AnimationCurveNode' and parent in layer_ids:
            curve_node_layer[child] = parent
        if objects[child].name == 'AnimationCurveNode' and parent in objects \
                and objects[parent].name == 'Model':
            curve_node_target[child] = (parent, prop)
    translation_ok = hips_ids | ancestor_ids
    keep_curve_nodes = set()
    for cn, (model_id, prop) in curve_node_target.items():
        if cn not in curve_node_layer or model_id not in keep_models:
            continue
        if prop == 'Lcl Rotation' or (prop == 'Lcl Translation'
                                      and model_id in translation_ok):
            keep_curve_nodes.add(cn)
    keep |= keep_curve_nodes
    for _t, child, parent, _prop, _n in conns:
        if parent in keep_curve_nodes and child in objects \
                and objects[child].name == 'AnimationCurve':
            keep.add(child)
        if child in objects and objects[child].name == 'NodeAttribute' \
                and parent in keep_models:
            keep.add(child)

    objects_node.children = [n for n in objects_node.children
                             if n.props() and n.props()[0] in keep]
    connections_node.children = [
        node for _t, child, parent, _prop, node in conns
        if child in keep and (parent in keep or parent == 0)]

    # Takes: keep kept stacks' takes, point Current at the target.
    target_name = obj_name(target)
    kept_stack_names = {obj_name(objects[i]) for i in keep_stacks}
    for node in top:
        if node.name == 'Takes':
            kept = []
            for take in node.children:
                if take.name == 'Take' and take.props() \
                        and take.props()[0] in kept_stack_names:
                    kept.append(take)
                elif take.name == 'Current':
                    take.props_raw = make_props([target_name])
                    take.nprops = 1
                    kept.append(take)
            node.children = kept

    # Definitions counts: rewrite to the kept object counts.
    counts = {}
    for node in objects_node.children:
        counts[node.name] = counts.get(node.name, 0) + 1
    for node in top:
        if node.name != 'Definitions':
            continue
        total = 0
        kept_defs = []
        for child in node.children:
            if child.name == 'ObjectType':
                type_name = child.props()[0]
                if type_name == 'GlobalSettings':
                    kept_defs.append(child)
                    total += 1
                    continue
                if type_name not in counts:
                    continue
                for sub in child.children:
                    if sub.name == 'Count':
                        sub.props_raw = make_props([counts[type_name]])
                        sub.nprops = 1
                total += counts[type_name]
                kept_defs.append(child)
            elif child.name == 'Version':
                kept_defs.append(child)
        for child in node.children:
            if child.name == 'Count':
                child.props_raw = make_props([total])
                child.nprops = 1
                kept_defs.insert(1, child)
        node.children = kept_defs

    body = serialize(top, wide, 27)
    return data[:27] + body + footer, target_name


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('files', nargs='+')
    ap.add_argument('--action', help='action to keep (default: file name)')
    ap.add_argument('--out-dir', help='write stripped copies here')
    args = ap.parse_args()
    if args.out_dir:
        os.makedirs(args.out_dir, exist_ok=True)
    failed = False
    for path in args.files:
        try:
            with open(path, 'rb') as f:
                data = f.read()
            action = args.action or os.path.splitext(os.path.basename(path))[0]
            out, stack_name = strip(data, action)
            if args.out_dir:
                dest = os.path.join(args.out_dir, os.path.basename(path))
            else:
                dest = path
                if not os.path.exists(path + '.bak'):
                    with open(path + '.bak', 'wb') as f:
                        f.write(data)
            with open(dest, 'wb') as f:
                f.write(out)
            print(f'{os.path.basename(path)}: {len(data)} -> {len(out)} bytes '
                  f'({stack_name})')
        except Exception as e:
            failed = True
            import traceback
            traceback.print_exc()
            print(f'{path}: ERROR {e}', file=sys.stderr)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
