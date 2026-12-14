import * as THREE from "./libs/three.js-r132/build/three.module.js";

// Local park coordinates, with the feet resting on the grass.
export function createBluebird() {
  const bird = new THREE.Group();
  bird.name = "Park bluebird";
  bird.scale.setScalar(0.8);
  bird.rotation.y = 0.36;
  function plumage(parent, color, position, scale) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 9),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
    );
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  const head = new THREE.Group();
  head.position.set(0, 0.146, -0.055);
  bird.add(head);
  plumage(bird, 0x368fd2, [0, 0.085, 0], [0.063, 0.067, 0.09]);
  plumage(bird, 0xffc479, [0, 0.075, -0.033], [0.059, 0.054, 0.067]);
  plumage(head, 0x409de5, [0, 0, 0], [0.063, 0.061, 0.064]);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.051, 8),
    new THREE.MeshStandardMaterial({ color: 0xffa523 }));
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, -0.009, -0.079);
  head.add(beak);
  for (const side of [-1, 1]) {
    plumage(head, 0x102039, [side * 0.048, 0.005, -0.038], [0.012, 0.013, 0.012]);
    plumage(head, 0xffffff, [side * 0.056, 0.01, -0.044], [0.004, 0.004, 0.004]);
    plumage(bird, 0x1b579b, [side * 0.052, 0.09, 0.022], [0.021, 0.042, 0.076]).rotation.x = 0.25;
    plumage(bird, 0x245e9c, [side * 0.014, 0.094, 0.099], [0.02, 0.014, 0.075]).rotation.x = -0.38;
    plumage(bird, 0xb96a24, [side * 0.025, 0.017, -0.008], [0.008, 0.021, 0.008]);
    plumage(bird, 0xe89336, [side * 0.025, 0.006, -0.021], [0.013, 0.006, 0.025]);
  }
  return { bird, head };
}
