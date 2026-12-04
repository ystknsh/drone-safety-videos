// A plain passenger car (not modelled on any product), built from boxes. Needs kit.js and contact.js.
// Origin = on the ground under the centre of the car; length along x, width along z.

const CAR = {
  length_m: 4.4, width_m: 1.8,
  body: { h: 0.62, lift: 0.3 },            // lower body: from `lift` above the ground, `h` tall
  cabin: { length: 2.3, inset: 0.14, h: 0.53, back: -0.25 }, // cabin on top of the body, shifted toward the rear
  wheel: { r: 0.32, w: 0.22, inset: 0.75, out: 0.03 }, // `out`: tyre face past the body side, so the two never share a plane (flicker)
  colors: { body: 0x8a96a3, cabin: 0x5d6873, wheel: 0x2b2f34 },
};

const carMaterial = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1 });

function carBox(name, size, position, material) {
  const box = shadowed(new THREE.Mesh(new THREE.BoxGeometry(...size), material));
  box.position.set(...position);
  return tagCollider(box, name, { kind: 'box' });
}

function addWheels(group, material) {
  const C = CAR, x = C.length_m / 2 - C.wheel.inset, z = C.width_m / 2 - C.wheel.w / 2 + C.wheel.out;
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
    const wheel = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(C.wheel.r, C.wheel.r, C.wheel.w, 28), material));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(sx * x, C.wheel.r, sz * z);
    group.add(wheel);
  }));
}

// { group, roofHeight_m, sideZ_m(side) } — sideZ_m(+1 | -1): the z of that side of the car, for standing beside it.
function makeCar() {
  const C = CAR, group = new THREE.Group();
  const bodyY = C.body.lift + C.body.h / 2, cabinY = C.body.lift + C.body.h + C.cabin.h / 2;
  group.add(carBox('carBody', [C.length_m, C.body.h, C.width_m], [0, bodyY, 0], carMaterial(C.colors.body)));
  group.add(carBox('carCabin', [C.cabin.length, C.cabin.h, C.width_m - 2 * C.cabin.inset], [C.cabin.back, cabinY, 0], carMaterial(C.colors.cabin)));
  addWheels(group, carMaterial(C.colors.wheel));
  return { group, roofHeight_m: C.body.lift + C.body.h + C.cabin.h, sideZ_m: (side) => side * C.width_m / 2 };
}
