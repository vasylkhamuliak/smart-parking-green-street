---
name: blender-glb
description: Inspect Blender or GLB assets and export a verified GLB for the yard's Three.js view using local Blender. Use for dimensions, materials, triangle counts and round-trip checks of car, building or tree models. Skip for 2D map work.
---

# Local asset check

Adapted from [blender-skill](https://github.com/kajisho5/blender-skill) (MIT, see LICENSE). Run from the project root.
Keep working files in `blender/work/`, which is ignored by Git.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python .claude/skills/blender-glb/scripts/blender_asset.py -- blender/work/car.blend
```

The same command accepts a plain GLB. To export, append an exact collection name and an unused output path,
for example `Car blender/work/car-v2.glb`. Inspect first. The helper exports visible meshes in that collection,
including nested collections.

- Use a static asset with applied geometry, no external parents, one metre per unit, origin at the base centre
  and front towards Blender -Y. Convert curves on a copy and keep editable originals.
- Check textures, UVs and Principled BSDF inputs. Bake procedural shading where needed.
- Inspect the exported file again. Compare bounds, triangles and materials, then check orientation and file size.
- Compare vehicle dimensions with the sizes in the yard document. In `packages/yard`, x grows right, y grows down
  and headings are degrees clockwise from up, so convert explicitly when placing models in Three.js.
- Verify distribution rights before adding a model. Use generic vehicles without real license plates,
  and do not model identifiable residents' property in public files.

Report whether the actual Three.js view was tested.
