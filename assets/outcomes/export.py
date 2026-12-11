"""Export both Blender NLA takes to a single GLB.

Run from the repository root, for example:
    blender -b assets/outcomes/anxiety.blend --python-exit-code 1 \
        --python assets/outcomes/export.py -- assets/outcomes/anxiety.glb
"""

import json
import math
from pathlib import Path
import struct
import sys
import tempfile

import bpy

destination = Path(sys.argv[-1]).resolve()
scene = bpy.context.scene
nodes = [o for o in scene.objects if o.animation_data and o.animation_data.nla_tracks]


def select_take(take):
    for node in nodes:
        for track in node.animation_data.nla_tracks:
            track.mute = track.name != take
    scene.frame_set(1)


# Blender's glTF exporter handles geometry and materials. Sampling each take
# separately preserves overlapping NLA tracks and the per-take visibility keys.
select_take('Support')
with tempfile.TemporaryDirectory() as temp:
    static_model = Path(temp) / 'stage.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(static_model), export_format='GLB', export_animations=False
    )
    data = static_model.read_bytes()
json_size, = struct.unpack_from('<I',data,12)
gltf = json.loads(data[20:20+json_size])
binary = bytearray(data[28+json_size:])
index_by_name = {node['name']: i for i,node in enumerate(gltf['nodes'])}
fps = scene.render.fps / scene.render.fps_base
frames = range(scene.frame_start, scene.frame_end + 1)


def accessor(values, width):
    offset = len(binary)
    binary.extend(struct.pack('<' + 'f' * len(values), *values))
    gltf['bufferViews'].append(dict(buffer=0, byteOffset=offset, byteLength=len(values) * 4))
    result = dict(
        bufferView=len(gltf['bufferViews']) - 1,
        componentType=5126,
        count=len(values) // width,
        type={1: 'SCALAR', 3: 'VEC3', 4: 'VEC4'}[width],
    )
    if width == 1:
        result.update(min=[min(values)], max=[max(values)])
    gltf['accessors'].append(result)
    return len(gltf['accessors']) - 1


time = accessor([(f - scene.frame_start) / fps for f in frames], 1)
first_frame = accessor([0.0], 1)
animations = []
for take in ('Support', 'Pressure'):
    select_take(take)
    samples = {node.name: [[], [], []] for node in nodes}
    for frame in frames:
        scene.frame_set(frame)
        for node in nodes:
            x, y, z = node.location
            q = node.rotation_euler.to_quaternion()
            sx, sy, sz = node.scale
            values = samples[node.name]
            # Convert Blender Z-up into glTF Y-up.
            values[0].extend((x, z, -y))
            values[1].extend((q.x, q.z, -q.y, q.w))
            values[2].extend((sx, sz, sy))
    animation = dict(name=take, channels=[], samplers=[])
    for name, transforms in samples.items():
        target = index_by_name[name]
        for path_name, width, values in zip(('translation', 'rotation', 'scale'), (3, 4, 3), transforms):
            varying = any(abs(value - values[i % width]) > 1e-6 for i, value in enumerate(values))
            if varying:
                sampler = dict(input=time, output=accessor(values, width), interpolation='LINEAR')
            else:
                sampler = dict(input=first_frame, output=accessor(values[:width], width), interpolation='STEP')
            assert all(map(math.isfinite, values)), (name, path_name)
            animation['channels'].append(
                dict(sampler=len(animation['samplers']), target=dict(node=target, path=path_name))
            )
            animation['samplers'].append(sampler)
    animations.append(animation)

gltf['animations'] = animations
gltf['buffers'][0]['byteLength'] = len(binary)
metadata = json.dumps(gltf, separators=(',', ':')).encode()
metadata += b' ' * (-len(metadata) % 4)
destination.write_bytes(
    struct.pack('<4sII', b'glTF', 2, 28 + len(metadata) + len(binary))
    + struct.pack('<I4s', len(metadata), b'JSON') + metadata
    + struct.pack('<I4s', len(binary), b'BIN\0') + binary
)
