// Ground, grid and measuring marks — the "accident reconstruction" floor. Needs kit.js.

function makeGround({ size = 40, cell = 0.5 } = {}) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  g.add(floor);
  const minor = new THREE.GridHelper(size, size / cell, COLORS.gridMinor, COLORS.gridMinor);
  minor.position.y = 0.001;
  const major = new THREE.GridHelper(size, size / (cell * 4), COLORS.gridMajor, COLORS.gridMajor);
  major.position.y = 0.002;
  g.add(minor, major);
  return g;
}

// Dimension line between two world points: a rod with end ticks. set(a, b) moves it; the label is HTML (pinLabel).
function makeDimension({ color = COLORS.ink, radius = 0.004, tick = 0.05 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color });
  const g = new THREE.Group();
  const line = makeRod(radius, mat), t1 = makeRod(radius, mat), t2 = makeRod(radius, mat);
  g.add(line, t1, t2);
  const up = new THREE.Vector3(0, 1, 0);
  return {
    group: g,
    mid: new THREE.Vector3(),
    length: 0,
    set(a, b) {
      rodBetween(line, a, b);
      const d = new THREE.Vector3().subVectors(b, a).normalize();
      let n = new THREE.Vector3().crossVectors(d, up);
      if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
      n.normalize().multiplyScalar(tick / 2);
      rodBetween(t1, a.clone().sub(n), a.clone().add(n));
      rodBetween(t2, b.clone().sub(n), b.clone().add(n));
      this.mid.copy(a).add(b).multiplyScalar(0.5);
      this.length = a.distanceTo(b);
    },
  };
}

// A flat ring on the ground: keep-out zones (red) or a safe standing spot (green).
function makeZone(radius, color, { width = 0.03, opacity = 0.9 } = {}) {
  const m = new THREE.Mesh(new THREE.RingGeometry(radius - width, radius, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(radius - width, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity * 0.15, depthWrite: false }));
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.003;
  const g = new THREE.Group();
  g.add(m, fill);
  return g;
}
