import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { loadGLTF } from "./libs/loader.js";
import { allowsInteractionMotion, createAvatarMotion } from "./avatar-motion.js";

const parkPath = "./assets/scenes/anxiety-park.glb";
const visitorPaths = {
  bedroom: "./assets/models/anxiety-avatar.glb",
  park: "./assets/models/depression-avatar.glb"
};

function createClutter() {
  const paper = new THREE.DodecahedronGeometry(0.046, 0);
  const book = new THREE.BoxGeometry(0.105, 0.022, 0.074);
  const laundry = new THREE.IcosahedronGeometry(0.065, 0);
  const pieces = [
    [paper, 0xe8dcc8, -0.33, -0.23], [book, 0x936042, -0.48, 0.12],
    [laundry, 0x576c9c, -0.53, -0.04], [paper, 0xf7eacb, -0.35, 0.31],
    [book, 0x576053, -0.43, -0.38], [laundry, 0xa46870, -0.61, 0.32],
    [paper, 0xe6d2a6, -0.65, 0.08], [book, 0x85656d, -0.6, -0.27]
  ];

  return pieces.map(([geometry, color, x, z], index) => {
    const prop = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.92 }));
    prop.position.set(x, -0.36, z);
    prop.rotation.y = index * 0.7;
    prop.userData.floorY = prop.position.y;
    return prop;
  });
}

function createWorryClouds() {
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  return Array.from({ length: 3 }, (_, index) => {
    const cloud = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color: 0x4c3a68, transparent: true, opacity: 0, depthWrite: false });
    for (const [x, y, size] of [[-0.065, 0, 0.075], [0, 0.03, 0.1], [0.074, 0, 0.073]]) {
      const puff = new THREE.Mesh(geometry, material);
      puff.scale.set(size, size * 0.78, size);
      puff.position.set(x, y, 0);
      cloud.add(puff);
    }
    cloud.position.set(-0.12, 0.33 + (index % 2) * 0.12, (index - 1) * 0.25);
    cloud.userData.material = material;
    return cloud;
  });
}

function disposeObjects(root) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) {
      for (const material of [object.material].flat()) materials.add(material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

export function createResponseOutcomes({ setting, anchor, avatar, environment, orbs, actionBar, motion, caption }) {
  const layer = new THREE.Group();
  layer.visible = false;
  anchor.add(layer);
  const props = setting === "bedroom" ? createClutter() : createWorryClouds();
  layer.add(...props);
  const baseYaw = avatar.rotation.y;
  let run;
  let disposed = false;
  let guest;
  let park;
  let guestMotion;

  function loadOptional(path, configure) {
    return loadGLTF(path).then(model => {
      if (disposed) {
        disposeObjects(model.scene);
        return;
      }
      configure(model);
      model.scene.visible = false;
      layer.add(model.scene);
      return model.scene;
    }).catch(error => {
      console.warn("Could not load an optional Response Lab scene:", error);
    });
  }

  const guestReady = loadOptional(visitorPaths[setting], model => {
    guest = model.scene;
    guest.scale.setScalar(0.4);
    guest.position.set(0.02, -0.4, -0.29);
    guest.rotation.y = -Math.PI / 2 + 0.42;
    guestMotion = createAvatarMotion(model, { strength: 0.65 });
  });
  const parkReady = setting === "bedroom" ? loadOptional(parkPath, model => {
    park = model.scene;
    park.position.y = -0.4;
  }) : null;

  function clear() {
    if (!run) return;
    run = undefined;
    layer.visible = false;
    environment.visible = true;
    avatar.rotation.y = baseYaw;
    if (orbs) orbs.visible = true;
    if (actionBar) actionBar.style.display = "flex";
    if (guest) guest.visible = false;
    if (park) park.visible = false;
    caption.textContent = "";
  }

  async function play(outcome) {
    clear();
    const current = { outcome, elapsed: 0, started: false, ready: false };
    run = current;
    layer.visible = true;
    for (const prop of props) prop.visible = false;
    if (orbs) orbs.visible = false;
    if (actionBar) actionBar.style.display = "none";
    caption.textContent = outcome.text;

    if (outcome.guest && !await guestReady && run === current) {
      caption.textContent = outcome.text + " The guest model could not load.";
    }
    if (outcome.park && !await parkReady && run === current) {
      caption.textContent = outcome.text + " The park scene could not load.";
    }
    if (run === current) current.ready = true;
  }

  function update(delta) {
    if (!run?.ready) return;
    const { outcome } = run;
    run.elapsed = allowsInteractionMotion() ? run.elapsed + delta : 4;
    if (run.elapsed < 0.65) return;

    if (!run.started) {
      run.started = true;
      if (outcome.park && park) {
        environment.visible = false;
        park.visible = true;
      }
      if (outcome.guest && guest && (!outcome.park || park)) {
        guest.visible = true;
        guestMotion.react("nod");
      }
      motion.react(outcome.gesture);
    }

    const progress = THREE.MathUtils.smoothstep(run.elapsed, 0.65, 2.35);
    avatar.rotation.y = baseYaw + outcome.turn * progress;
    if (guest?.visible) guestMotion.update(delta, 0);

    props.slice(0, outcome.props || 0).forEach((prop, index) => {
      const appear = THREE.MathUtils.smoothstep(run.elapsed, 0.75 + index * 0.25, 1.45 + index * 0.25);
      prop.visible = appear > 0;
      if (setting === "bedroom") {
        prop.position.y = prop.userData.floorY + (1 - appear) * 0.12;
        prop.scale.setScalar(appear);
      } else {
        prop.scale.setScalar(appear * (outcome.props === 3 ? 1.15 : 0.85));
        prop.userData.material.opacity = appear * 0.78;
      }
    });
  }

  return {
    play,
    update,
    clear,
    dispose() {
      clear();
      disposed = true;
      guestMotion?.stop();
      layer.removeFromParent();
      disposeObjects(layer);
    }
  };
}
