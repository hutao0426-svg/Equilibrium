import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { getViewCamera, pickSceneObject } from "./ar-tracking.js?v=2";
import { allowsInteractionMotion } from "./avatar-motion.js";
import { createBluebird } from "./park-bird.js";

const accent = 0xfcc879;
const completedColor = 0x6ee7b7;

function box(parent, size, color, position) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 })
  );
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function printedPanel(parent, width, height, color, position, text, ink) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = Math.round(canvas.width * height / width);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "600 38px sans-serif";
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 24);
  const map = new THREE.CanvasTexture(canvas);
  map.encoding = THREE.sRGBEncoding;
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map })
  );
  panel.position.set(...position);
  parent.add(panel);
  return panel;
}

function tidyCorner(group) {
  const position = [-0.49, -0.38, -0.36];
  const [x, y, z] = position;
  const basket = new THREE.Group();
  basket.position.set(...position);
  group.add(basket);
  const wicker = 0xb47743;
  box(basket, [0.18, 0.022, 0.22], wicker, [0, 0.01, 0]);
  for (const side of [-1, 1]) {
    box(basket, [0.017, 0.093, 0.22], wicker, [side * 0.085, 0.05, 0]);
    box(basket, [0.17, 0.093, 0.017], wicker, [0, 0.05, side * 0.105]);
    box(basket, [0.022, 0.015, 0.23], 0xe0aa65, [side * 0.087, 0.1, 0]);
    box(basket, [0.18, 0.015, 0.022], 0xe0aa65, [0, 0.1, side * 0.107]);
  }
  const shirt = new THREE.Group();
  group.add(shirt);
  box(shirt, [0.13, 0.015, 0.096], 0x7589ca, [0, 0, 0]);
  for (const side of [-1, 1]) {
    box(shirt, [0.047, 0.015, 0.044], 0x7589ca, [-0.047, 0, side * 0.059]).rotation.y = side * 0.3;
  }
  const papers = [0xffeed0, 0xfef3df, 0xe6dcc3].map(color =>
    box(group, [0.087, 0.006, 0.062], color, [0, 0, 0])
  );

  return {
    title: "Clear one corner",
    steps: [{ label: "Clear one corner", orb: [x - 0.08, y + 0.24, z],
      message: "A shirt goes into the basket and the papers are stacked. One small task is done." }],
    objects: [
      { mesh: shirt, from: [x - 0.09, y + 0.01, z + 0.25], to: [x, y + 0.033, z], turn: -0.5, delay: 0 },
      ...papers.map((mesh, i) => ({
        mesh, from: [x + 0.03 - i * 0.09, y + 0.01, z + 0.14 + i * 0.075],
        to: [x + 0.02, y + 0.009 + i * 0.007, z + 0.16], turn: 0.17 + i * 0.67, delay: 0.2 + i * 0.1
      }))
    ]
  };
}

function noticePark(group) {
  const { bird, head } = createBluebird();
  bird.position.set(-0.34, -0.4, 0.37);
  group.add(bird);
  const birdParts = [];
  bird.traverse(part => { if (part.isMesh) birdParts.push(part); });
  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.008, 8, 32),
    new THREE.MeshBasicMaterial({ color: accent })
  );
  marker.rotation.x = -Math.PI / 2;
  group.add(marker);

  const steps = [
    { label: "Notice your surroundings", orb: [-0.22, 0.015, -0.27],
      message: "Find the purple flowers and tap the gold orb above them." },
    { label: "Notice the flowers", orb: [-0.52, -0.20, -0.31], marker: [-0.52, -0.392, -0.31],
      message: "Notice the colour of the flowers. Now look for the tree." },
    { label: "Notice the tree", orb: [0.34, 0.21, -0.48], marker: [0.49, -0.39, -0.50],
      message: "Notice the shape of the tree. Now find the blue bird on the grass." },
    { label: "Notice the bird", orb: [-0.34, -0.13, 0.37], marker: [-0.34, -0.392, 0.37],
      targets: birdParts,
      message: "You noticed the flowers, the tree and the bird. What can you see around you?" }
  ];

  return {
    title: "Notice the park",
    update(time, moving) {
      head.rotation.y = moving ? Math.sin(time * 1.8) * 0.36 : 0;
      head.rotation.x = moving ? -0.25 * Math.pow(Math.max(0, Math.sin(time * 2.2)), 8) : 0;
    },
    steps,
    showStep(step) {
      marker.visible = Boolean(step.marker);
      if (step.marker) marker.position.set(...step.marker);
    }
  };
}

function taskBoard(group, shareWorkload) {
  const board = new THREE.Group();
  board.position.set(...(shareWorkload ? [0.51, 0.052, -0.36] : [-0.27, 0.34, -0.32]));
  board.rotation.y = -Math.PI / 2;
  group.add(board);

  const width = shareWorkload ? 0.53 : 0.45;
  const height = 0.31;
  box(board, [width + 0.036, height + 0.036, 0.025], 0x956f50, [0, 0, 0]);
  box(board, [width, height, 0.026], 0x202d3a, [0, 0, 0.006]);
  const columns = shareWorkload ? ["My tasks", "Teammate", "Later"] : ["To do", "Start here", "Later"];
  const columnWidth = width / columns.length;
  const columnPosition = i => (i - (columns.length - 1) / 2) * columnWidth;
  for (const [i, text] of columns.entries()) {
    const x = columnPosition(i);
    box(board, [columnWidth - 0.013, 0.21, 0.004], i === (shareWorkload ? 0 : 1) ? 0x405569 : 0x344354, [x, -0.019, 0.024]);
    printedPanel(board, columnWidth - 0.013, 0.044, "#e6edf1", [x, 0.12, 0.027], text, "#182439");
  }
  const cards = (shareWorkload ? ["Handoff", "Report", "Filing"] : ["Draft", "Email", "Filing"]).map((title, index) =>
    printedPanel(board, columnWidth - 0.041, 0.043,
      ["#f7be69", "#8dd3c9", "#d2bcf3"][index], [0, 0, 0], title, "#263140")
  );
  const rows = [0.047, -0.012, -0.071];
  const label = shareWorkload ? "Share the workload" : "Pick one task";
  return {
    title: label,
    steps: [{
      label,
      orb: board.position.clone().add(new THREE.Vector3(-0.07, shareWorkload ? 0.23 : 0.15, 0)).toArray(),
      message: shareWorkload
        ? "You keep the handoff. A teammate takes the report, and filing moves to later."
        : "The draft goes in Start here. Email and filing move to Later."
    }],
    objects: cards.map((mesh, i) => ({
      mesh,
      from: [columnPosition(0), rows[i], 0.04 + i * 0.002],
      to: [columnPosition(shareWorkload ? i : Math.min(i + 1, 2)), rows[i === 2 && !shareWorkload ? 1 : 0], 0.041],
      delay: i * 0.12, turn: 0
    }))
  };
}

const makeActivity = {
  depression: tidyCorner,
  anxiety: noticePark,
  stress: group => taskBoard(group, false),
  burnout: group => taskBoard(group, true)
};

export function createSceneActivity(anchor, tracking, condition, onChange) {
  const { signal } = tracking;
  const group = new THREE.Group();
  group.name = `${condition} environment activity`;
  anchor.add(group);
  const activity = makeActivity[condition](group);
  const { steps, objects = [] } = activity;
  const targets = objects.map(prop => ({
    ...prop, start: new THREE.Vector3(...prop.from), end: new THREE.Vector3(...prop.to)
  }));
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 16, 12),
    new THREE.MeshBasicMaterial({ color: accent, depthTest: false, depthWrite: false })
  );
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.064, 0.073, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff1cb, side: THREE.DoubleSide, depthTest: false, depthWrite: false })
  );
  orb.renderOrder = 100;
  halo.renderOrder = 101;
  orb.add(halo);
  group.add(orb);

  const button = document.createElement("button");
  button.className = "ar-orb-badge scene-activity-button";
  button.type = "button";
  const status = document.createElement("p");
  status.className = "scene-activity-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  const controls = document.getElementById("arActionBar");
  controls.append(button, status);

  const worldRotation = new THREE.Quaternion();
  const inverseParentRotation = new THREE.Quaternion();
  let current = 0;
  let phase = 0;
  let elapsed = 0;
  let enabled = false;
  const placementStatus = document.getElementById("arPlacementStatus");

  function updateProps(time) {
    for (const { mesh, start, end, delay, turn } of targets) {
      const progress = THREE.MathUtils.smoothstep(time, delay, delay + 0.65);
      mesh.position.lerpVectors(start, end, progress);
      mesh.position.y += Math.sin(progress * Math.PI) * (condition === "depression" ? 0.115 : 0.034);
      mesh.rotation.y = turn * (1 - progress);
    }
  }

  function renderStep() {
    const step = steps[Math.min(current, steps.length - 1)];
    orb.position.set(...step.orb);
    orb.material.color.setHex(current === steps.length ? completedColor : accent);
    orb.scale.setScalar(current === steps.length ? 0.82 : 1);
    activity.showStep?.(current === steps.length ? steps[0] : step);
    button.textContent = current === steps.length ? "Reset scene" : step.label;
    button.setAttribute("aria-label", current === steps.length ? `Reset ${activity.title.toLowerCase()}` : step.label);
    button.classList.toggle("done", current === steps.length);
  }

  function reset() {
    current = 0;
    elapsed = 0;
    status.hidden = true;
    status.textContent = "";
    updateProps(0);
    renderStep();
    onChange?.(false);
  }

  function advance() {
    if (!enabled || current === steps.length) return;
    const { message } = steps[current];
    current += 1;
    renderStep();
    status.hidden = false;
    status.textContent = message;
    if (current === steps.length) {
      if (!allowsInteractionMotion()) updateProps(2);
      onChange?.(true);
    }
  }

  button.addEventListener("click", () => {
    if (current === steps.length) reset();
    else advance();
  }, { signal });

  updateProps(0);
  renderStep();

  signal.addEventListener("abort", () => {
    button.remove();
    status.remove();
    group.removeFromParent();
    group.traverse(object => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      object.material.map?.dispose();
      object.material.dispose();
    });
  }, { once: true });

  return {
    get completed() { return current === steps.length; },
    enable() { enabled = true; },
    reset,
    pick(event) {
      if (!enabled || placementStatus?.hidden === false || !pickSceneObject(tracking, event, [orb, ...(steps[current]?.targets ?? [])])) return false;
      advance();
      return true;
    },
    update(delta) {
      if (!enabled) return;
      const moving = allowsInteractionMotion();
      phase += delta;
      activity.update?.(phase, moving);
      const step = steps[Math.min(current, steps.length - 1)];
      orb.position.y = step.orb[1] + (moving && current < steps.length ? Math.sin(phase * 2.8) * 0.016 : 0);
      const camera = getViewCamera(tracking);
      if (camera) {
        camera.getWorldQuaternion(worldRotation);
        group.getWorldQuaternion(inverseParentRotation).invert();
        orb.quaternion.multiplyQuaternions(inverseParentRotation, worldRotation);
      }
      if (current === steps.length && elapsed < 2) {
        elapsed = moving ? Math.min(2, elapsed + delta) : 2;
        updateProps(elapsed);
      }
    }
  };
}
