import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { allowsInteractionMotion } from "./avatar-motion.js";

// Light colours in the palettes are sRGB. Three r132 blends the lights in linear space.
const tint = hex => new THREE.Color(hex).convertSRGBToLinear();
const palettes = {
  depression: {
    sky: tint(0x688bce), ground: tint(0x4a507d), key: tint(0xd7deff),
    rim: tint(0x779bff), ambient: 0.28, direct: 0.22,
    backdrop: ["#243855", "#0b1224", "#080e20"]
  },
  anxiety: {
    sky: tint(0xa29cfd), ground: tint(0x746ea2), key: tint(0xdad8ff),
    rim: tint(0xab96ff), ambient: 0.48, direct: 0.34,
    backdrop: ["#4b456b", "#101b32", "#151732"]
  }
};
const daylight = {
  sky: tint(0xfff3de), ground: tint(0xbbb6c7), key: tint(0xffedd4), rim: tint(0xffda8a)
};

function softTexture(colours) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const wash = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  colours.forEach((colour, i) => wash.addColorStop(i / (colours.length - 1), colour));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.encoding = THREE.sRGBEncoding;
  return map;
}

function bedroom(group, environment, fade) {
  const shade = environment.getObjectByName("WindowShade");
  const view = environment.getObjectByName("SunlightView");
  const lamp = new THREE.PointLight(tint(0xffac58), 2.3, 0.57, 2);
  // The lamp, window and floor share the bedroom model's local coordinates.
  lamp.position.set(0.10, 0.46, -0.54);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: fade, color: 0xff9931, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  glow.scale.set(0.39, 0.39, 1);
  glow.position.copy(lamp.position);
  group.add(lamp, glow);

  // Catch the sunlight in a narrow shaft between the window and the rug.
  const dust = new Float32Array(32 * 3);
  for (let i = 0; i < dust.length; i += 3) {
    const t = Math.random();
    dust[i] = 0.58 - t * 0.92;
    dust[i + 1] = 0.44 - t * 0.37 + Math.random() * 0.17;
    dust[i + 2] = -0.50 + t * 0.31 + Math.random() * 0.32;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: fade, color: 0xffecad, size: 0.018, transparent: true, depthWrite: false
  }));
  group.add(motes);
  const scale = new THREE.Vector3();
  let time = 0;
  return (delta, moving, warmth, opening) => {
    time += delta;
    // AR changes the parent scale when placing or resizing the scene.
    lamp.distance = 0.57 * group.getWorldScale(scale).x;
    glow.material.opacity = 0.68 * (1 - opening);
    lamp.intensity = 2.3 * (1 - opening);
    if (shade) {
      shade.visible = opening < 0.999;
      shade.scale.y = 1 - opening;
      shade.position.y = 0.675 * opening;
    }
    if (view) view.visible = opening > 0.001;
    motes.visible = opening > 0.01 && moving;
    motes.material.opacity = opening * 0.8;
    motes.position.y = 0.022 * Math.sin(time * 0.94);
    motes.position.z = 0.017 * Math.cos(time * 0.73);
  };
}

function park(group, environment) {
  // Rotate foliage about ground level so the bushes barely move at all.
  const foliage = new THREE.Group();
  for (const child of [...environment.children]) {
    if (["Sage", "Olive", "Fern", "Young leaf"].includes(child.material?.name)) foliage.add(child);
  }
  group.add(foliage);
  const leafShape = new THREE.OctahedronGeometry(1);
  leafShape.scale(0.014, 0.004, 0.032);
  const leaves = new THREE.InstancedMesh(leafShape, new THREE.MeshLambertMaterial(), 8);
  const leaf = new THREE.Object3D();
  for (let i = 0; i < leaves.count; i++) {
    leaves.setColorAt(i, tint([0xe4a956, 0xeccd7d, 0xb9ca71][i % 3]));
  }
  group.add(leaves);
  let windTime = 0;
  return (delta, moving, warmth) => {
    const wind = 1 - 0.85 * warmth;
    windTime += delta * (0.4 + wind);
    foliage.rotation.x = moving ? wind * (0.024 * Math.sin(windTime * 1.7)
      + 0.012 * Math.sin(windTime * 3.1)) : 0;
    leaves.visible = moving;
    if (!moving) return;
    for (let i = 0; i < leaves.count; i++) {
      const t = (windTime * (0.14 + i * 0.009) + i * 0.38197) % 1;
      const sway = 12 * t + i * 1.7;
      // Keep the gusts to either side of the face and let each leaf settle on the grass.
      const right = i % 2;
      leaf.position.set(
        (right ? 0.35 : 0.28) - 0.77 * t + 0.07 * Math.sin(sway),
        (right ? 0.58 : 0.83) * (1 - t) + 0.04 * Math.sin(sway) + 0.04,
        (right ? 0.31 : -0.64) + t * 0.27 + 0.09 * Math.cos(sway)
      );
      leaf.rotation.set(sway, Math.sin(sway) * 0.7, i + 5 * t);
      leaf.scale.setScalar(Math.max(0.001, Math.min(1, t * 9, (1 - t) * 9) * (0.6 + wind * 0.5)));
      leaf.updateMatrix();
      leaves.setMatrixAt(i, leaf.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
  };
}

export function createSceneAtmosphere(tracking, environment, condition, initialWarmth) {
  const room = condition === "depression";
  const palette = palettes[condition];
  const group = new THREE.Group();
  environment.add(group);
  const sky = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  const rim = new THREE.DirectionalLight();
  key.position.set(-1, 0.85, -0.55);
  rim.position.set(0.85, 0.65, -0.54);
  // A hemisphere light reads its world position as "up". Keep it independent of AR placement.
  tracking.scene.add(sky);
  group.add(key, key.target, rim, rim.target);
  const fade = softTexture(["#ffffff", "#ffffff55", "#ffffff00"]);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(room ? 0.48 : 0.81, room ? 0.43 : 1.04),
    new THREE.MeshBasicMaterial({ map: fade, color: 0x060824, opacity: 0.58, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(room ? -0.23 : -0.10, room ? 0.026 : 0.004, 0);
  group.add(shadow);
  const animate = room ? bedroom(group, environment, fade) : park(group, environment);

  // Never paint over the live camera or add a backdrop to the AR placement bounds.
  const backdrop = tracking.mode === "preview" ? softTexture(palette.backdrop) : null;
  const originalBackground = tracking.scene.background;
  if (backdrop) tracking.scene.background = backdrop;
  let warmth = initialWarmth;
  let opening = 0;
  tracking.signal.addEventListener("abort", () => {
    sky.removeFromParent();
    group.removeFromParent();
    group.traverse(object => {
      if (object.isMesh || object.isPoints) object.geometry.dispose();
      object.material?.dispose();
    });
    fade.dispose();
    if (backdrop) tracking.scene.background = originalBackground;
    backdrop?.dispose();
  }, { once: true });

  return (delta, target, shadeTarget = 0) => {
    const moving = allowsInteractionMotion();
    const ease = moving ? 1 - Math.exp(-delta * 3.8) : 1;
    warmth += (target - warmth) * ease;
    opening += (shadeTarget - opening) * ease;
    const amount = warmth * warmth;
    sky.color.lerpColors(palette.sky, daylight.sky, amount);
    sky.groundColor.lerpColors(palette.ground, daylight.ground, amount);
    sky.intensity = THREE.MathUtils.lerp(palette.ambient, 0.94, amount);
    key.color.lerpColors(palette.key, daylight.key, amount);
    key.intensity = THREE.MathUtils.lerp(palette.direct, 0.58, amount);
    rim.color.lerpColors(palette.rim, daylight.rim, amount);
    rim.intensity = THREE.MathUtils.lerp(0.38, 0.8, amount);
    animate(delta, moving, warmth, opening);
  };
}
