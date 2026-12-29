"""Inspect a saved Blender asset or export a named static mesh collection."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def inspect(objects):
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type != 'MESH':
            continue
        mesh = obj.evaluated_get(graph)
        points = [mesh.matrix_world @ Vector(p) for p in mesh.bound_box]
        axes = list(zip(*points))
        print(json.dumps(dict(
            name=obj.name,
            bounds_m=[[round(f(axis) * bpy.context.scene.unit_settings.scale_length, 5)
                       for axis in axes] for f in (min, max)],
            triangles=len(mesh.data.loop_triangles),
            materials=[slot.name for slot in obj.material_slots],
        ), ensure_ascii=False))


args = sys.argv[sys.argv.index('--') + 1:]
if len(args) not in (1, 3):
    raise ValueError('Expected INPUT [COLLECTION OUTPUT.glb]')
source = Path(args[0]).resolve(strict=True)
if source.suffix.lower() == '.blend':
    bpy.ops.wm.open_mainfile(filepath=str(source), use_scripts=False)
elif source.suffix.lower() == '.glb':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
else:
    raise ValueError('Expected .blend or .glb')
if len(args) == 1:
    print('Collections:', list(bpy.data.collections.keys()))
    inspect(bpy.context.view_layer.objects)
else:
    target = Path(args[2]).absolute()
    if target.suffix != '.glb' or target.exists() or target.is_symlink():
        raise ValueError('Choose a new .glb path')
    if bpy.context.scene.unit_settings.scale_length != 1:
        raise ValueError('Set up a working copy in metres before exporting')
    objects = [o for o in bpy.data.collections[args[1]].all_objects
               if o.type == 'MESH' and o.visible_get()]
    if not objects:
        raise ValueError('No visible meshes in collection')
    inspect(objects)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    if set(bpy.context.selected_objects) != set(objects):
        raise ValueError('Check selection locks')
    result = bpy.ops.export_scene.gltf(
        filepath=str(target), export_format='GLB', use_selection=True,
        export_animations=False, export_extras=False, export_yup=True)
    if 'FINISHED' not in result or not target.is_file():
        raise RuntimeError('GLB export failed')
    print(target, target.stat().st_size, 'bytes')
