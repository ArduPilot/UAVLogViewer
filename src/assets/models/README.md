# Vehicle models

10 units are a meter: the app draws them at a tenth. The front looks at +Z, up is +Y.

- `boat-blueboat.glb`: the [BlueBoat](https://bluerobotics.com/store/boat/blueboat/blueboat/) of
  Blue Robotics, whose page has the
  [original](https://cad.bluerobotics.com/BLUEBOAT_120_BR-101447_RevA_PUB.zip) (STEP, no
  license stated). Added by Willian Galvani.
- `copter.glb`: the X quad. Added by Willian Galvani, as
  `plane.glb` and `quad-plus.glb`, the "+" quad. Their Blender files are in `blender/`.
- `sub-bluerov.glb`: the [BlueROV2](https://bluerobotics.com/store/rov/bluerov2/) of Blue
  Robotics, whose page has the originals (STEP, no license stated). Added by Willian
  Galvani. It is smaller than the rest: `CesiumViewer.vue` scales it up.

Compress them with meshopt but without animations: Cesium misreads compressed ones, and
the model gets enormous.
