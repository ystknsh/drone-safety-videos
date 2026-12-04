// Scene contract — a scene file defines:
//   const SCENE = {
//     build(root)           -> world  add objects to root (a THREE.Scene). No renderer, no DOM: node runs this too.
//     update(world, t)                put everything in its state at time t (a pure function of t)
//     view(stage, world, t)           camera and HTML labels (browser only)
//     solids(world)         -> [[rootA, rootB], ...]  pairs that must never sink into each other
//     hazards(world)        -> [bodyRoot, hazardRoot]  optional: the first body part inside a hazard (a rotor disc)
//     checks(world, t)      -> ['problem', ...]        optional: scene-specific problems (an arm inside the torso)
//     allowed(world, t)     -> [[nameA, nameB], ...]   optional: overlaps that are intended at t (a hand round a skid)
//     maxSpeed_mps                                     optional: fastest any collider point moves (default CONTACT.maxSpeed_mps)
//   };
// Before frame 0 the first hazard contact is found by search and stored as world.firstContact = { t, a, b } (or
// null), so update() can light the part that was hit from exactly that moment.
// mulmocast calls render() below. scripts/check-scenes.mjs runs build/update/solids/hazards in node on every frame and
// fails the build when solids sink into each other (a hand through the landing gear).

function findSceneContact(scene, world, root, duration_s) {
  if (!scene.hazards) return null;
  const [body, hazards] = scene.hazards(world);
  const poseAt = (t) => { scene.update(world, t); root.updateMatrixWorld(true); };
  return findFirstContact(poseAt, () => hazardGap(body, hazards), () => hazardContacts(body, hazards), duration_s, speedLimitOf(scene));
}

function prepareWorld(scene, root, duration_s) {
  const world = scene.build(root);
  world.firstContact = null;
  world.firstContact = findSceneContact(scene, world, root, duration_s);
  return world;
}

// Seconds since the first contact (negative before it, -Infinity when there is none).
const sinceContact = (world, t) => (world.firstContact ? t - world.firstContact.t : -Infinity);

let RUN;
async function render(frame, totalFrames, fps) {
  if (!RUN) {
    await waitFonts();
    const stage = makeStage('gl');
    RUN = { stage, world: prepareWorld(SCENE, stage.scene, D) };
  }
  const t = frame / fps;
  SCENE.update(RUN.world, t);
  RUN.stage.scene.updateMatrixWorld(true);
  SCENE.view(RUN.stage, RUN.world, t);
  RUN.stage.render();
}
