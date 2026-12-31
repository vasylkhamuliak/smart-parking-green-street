# Writes the car models of the 3D view. Run from the repository root:
# /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/cars/export.py
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import car  # noqa: E402

# Small parts are dropped and the rest is thinned: a car is a few centimetres tall on a phone.
TRIANGLES = 9000

for kind in ('sedan', 'hatch', 'suv'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    model = car.build(kind, car.materials(), bpy.context.scene.collection, 1)
    model.name = model.data.name = kind
    count = sum(len(p.vertices) - 2 for p in model.data.polygons)
    if count > TRIANGLES:
        modifier = model.modifiers.new('thin', 'DECIMATE')
        modifier.ratio = TRIANGLES / count
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(HERE, '../../apps/web/public/models', kind + '.glb'),
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
    )
    print('EXPORTED', kind, count)
