# Vehicle models

They are at their real size: a unit is a meter, as in every glTF file, and the app adds no scale
of its own. The front looks at +Z, up is +Y. Check a new one against the size its maker gives:
`vehicleModels.spec.js` has them all. To change a size, put the model under a node with a `scale`
(`copter.glb` has one of 0.25 over what Blender exports).

- `boat-blueboat.glb`: the [BlueBoat](https://bluerobotics.com/store/boat/blueboat/blueboat/) of
  Blue Robotics, whose page has the
  [original](https://cad.bluerobotics.com/BLUEBOAT_120_BR-101447_RevA_PUB.zip) (STEP, no
  license stated). Added by Willian Galvani. 1.2 m long.
- `copter.glb`: any copter without a model of its own. Added by Willian Galvani, as
  `plane.glb` and `quad-plus.glb`, the "+" quad. Their Blender files are in `blender/`.
  The copters are as large as the Iris: 55 cm between opposite motors.
- `heli-trex700.glb`: [RC Helicopter TREX 700](https://sketchfab.com/3d-models/rc-helicopter-trex-700-46bac633fd784dffa319c94803203f7e)
  by Belzar Sirus ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Changes:
  turned around, fewer triangles. A rotor of 1.58 m, as the 700X.
- `hexa-x-pollux.glb`: [Pollux V3](https://sketchfab.com/3d-models/pollux-v3-16d5414ad91d4298a2a812630b29bb9d)
  by iwandi ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Changes: leveled,
  new colors (the front propellers are orange) and far fewer triangles. At its real size:
  34.5 cm between opposite motors.
- `qplane-quad-x-doosan.glb`: [Doosan Hydrogen Powered VTOL Drone](https://sketchfab.com/3d-models/doosan-hydrogen-powered-vtol-drone-747fb98f64794cdd96486debaf20a02c)
  by AnthroBird ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Changes:
  scaled to a wingspan of 2.4 m, far fewer triangles.
- `quad-x-iris.glb`: the 3DR Iris of ArduPilot's simulator,
  [`iris_with_standoffs`](https://github.com/ArduPilot/ardupilot_gazebo/tree/main/models/iris_with_standoffs)
  in ardupilot_gazebo (LGPL-3.0), by Fadri Furrer, Michael Burri, Mina Kamel, Janosch
  Nikolic and Markus Achtelik. Changes: its propellers placed on the motors, new colors
  (the front ones are orange) and fewer triangles.
- `rover-r1.glb`: the Aion Robotics R1 of PX4's simulator,
  [`r1_rover`](https://github.com/PX4/PX4-gazebo-models/tree/main/models/r1_rover) in
  PX4-gazebo-models (BSD-3-Clause), by Nicholas Nunno. Changes: new colors and fewer
  triangles.
- `sub-bluerov.glb`: the [BlueROV2](https://bluerobotics.com/store/rov/bluerov2/) of Blue
  Robotics, whose page has the originals (STEP, no license stated). Added by Willian
  Galvani. 457 mm long.

No part of a model can be mirrored (a node with a negative scale, which Blender exports when an
object has one: apply its scale first). Cesium would light it from the wrong side.

Compress them with meshopt but without animations: Cesium misreads compressed ones, and
the model gets enormous.
