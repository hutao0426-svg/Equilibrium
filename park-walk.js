import * as THREE from "./libs/three.js-r132/build/three.module.js";

const { clamp, smootherstep: ease, lerp } = THREE.MathUtils;
const thigh = 0.45;
const shin = 0.46;
const ankle = 0.105;

// Rings from the heel to the toe. The upper rises at the instep and tapers
// down over the toes. The outsole follows the same curved footprint.
function shoeGeometry(sole) {
  const rings = [
    [-0.084, 0.001, 0.084], [-0.076, 0.043, 0.134], [-0.05, 0.066, 0.149],
    [0, 0.072, 0.15], [0.043, 0.071, 0.135], [0.091, 0.078, 0.105],
    [0.143, 0.081, 0.089], [0.183, 0.069, 0.083], [0.205, 0.04, 0.072],
    [0.214, 0.001, 0.055]
  ];
  const vertices = [], indices = [];
  const sides = 16;
  const round = x => Math.sign(x) * Math.pow(Math.abs(x), 0.58);
  rings.forEach(([z, width, top], i) => {
    const lift = Math.max(0, z - 0.15) * 0.2;
    const bottom = lift + (sole ? 0 : 0.02);
    const height = sole ? 0.031 : top - bottom;
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides;
      vertices.push(width * (sole ? 1.03 : 1) * round(Math.cos(angle)),
        bottom + height * (1 + round(Math.sin(angle))) / 2 - ankle, z);
      if (!i) continue;
      const a = (i - 1) * sides + j, b = (i - 1) * sides + (j + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  });
  const last = (rings.length - 1) * sides;
  for (let j = 1; j < sides - 1; j++) indices.push(0, j + 1, j, last, last + j, last + j + 1);
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

function sneaker() {
  const shoe = new THREE.Group();
  const trim = new THREE.MeshStandardMaterial({ color: 0xe4e0d5 });
  shoe.add(new THREE.Mesh(shoeGeometry(false), new THREE.MeshStandardMaterial({ color: 0x26364e })),
    new THREE.Mesh(shoeGeometry(true), trim));
  for (let i = 0; i < 3; i++) {
    const lace = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), trim);
    lace.scale.set(0.047, 0.007, 0.008);
    lace.position.set(0, 0.029 - i * 0.012, 0.046 + i * 0.02);
    shoe.add(lace);
  }
  return shoe;
}

function shoulderPivot(body, forearm, suffix) {
  // The two avatars have different seated rigs. Keep the original local
  // coordinates under a shoulder pivot, including the elbow seam.
  const pivot = new THREE.Group();
  pivot.position.copy(body.getObjectByName("Sleeve_shoulder" + suffix).position);
  body.add(pivot);
  const origin = new THREE.Group();
  origin.position.copy(pivot.position).negate();
  pivot.add(origin);
  origin.add(forearm, body.getObjectByName("Upper_sleeve" + suffix),
    body.getObjectByName("Sleeve_elbow" + suffix));
  return pivot;
}

function contactShadow(parent) {
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28),
    new THREE.MeshBasicMaterial({ color: 0x44312a, transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.105, 0.17, 1);
  parent.add(shadow);
  return shadow;
}

function giveFriendExpression(friend) {
  const dark = new THREE.MeshBasicMaterial({ color: 0x39251e });
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(sphere, dark);
    eye.position.set(0.051 * side, 1.66, 0.137);
    eye.scale.set(0.012, 0.017, 0.009);
    friend.add(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.006, 6, 16, 1.6), dark);
  smile.rotation.z = -Math.PI / 2 - 0.8;
  smile.position.set(0, 1.642, 0.14);
  friend.add(smile);
}

// Steps start and finish with both feet down. Each foot stays at a fixed
// path coordinate until its next swing, irrespective of frame rate.
function stride(leg, phase, step, travel) {
  const swing = leg.index + (phase >= leg.index + 2 ? 2 : 0);
  const u = clamp((phase - swing - 0.07) / 0.93, 0, 1);
  const from = Math.max(0, swing - 1) * step;
  const to = Math.min(3, swing + 1) * step;
  const lift = Math.sin(Math.PI * u) ** 2;
  const roll = lift * (0.22 - 0.6 * u) + 0.28 * Math.sin(2 * Math.PI * u) * lift;
  leg.forward = lerp(from, to, ease(u, 0, 1)) - travel;
  leg.height = ankle + 0.108 * lift;
  leg.roll = roll;
}

function plant(leg, pelvis) {
  const down = pelvis - leg.height;
  const distance = Math.hypot(down, leg.forward);
  const bend = Math.acos(clamp((distance ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
  const pitch = -Math.atan2(leg.forward, down) - Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend));
  leg.hip.rotation.x = pitch;
  leg.knee.rotation.x = bend;
  leg.shoe.rotation.x = leg.roll - pitch - bend;
}

export function createParkWalk(model) {
  const find = name => model.getObjectByName(name);
  const root = find("Walking_legs").parent;
  const body = find("UpperBody"), head = find("Head"), friend = find("Friend");
  const park = find("Neighborhood_park");
  giveFriendExpression(friend);
  const shoe = sneaker();
  const legs = ["", "001"].map((suffix, index) => {
    const hip = find("Walking_hip" + suffix), knee = find("Walking_knee" + suffix);
    const foot = shoe.clone(), other = shoe.clone();
    find("Walking_shoe" + suffix).visible = false;
    find("Friend_shoe" + suffix).visible = false;
    foot.position.y = -shin;
    knee.add(foot);
    other.position.set(index ? 0.1 : -0.1, ankle, 0);
    other.rotation.y = index ? 0.12 : -0.12;
    friend.add(other);
    contactShadow(friend).position.set(other.position.x, 0.002, 0.05);
    const forearm = find(index ? "RightForearm" : "LeftForearm");
    const hand = find("Hand" + suffix).position.clone().normalize();
    const shadow = contactShadow(park);
    shadow.rotation.order = "YXZ";
    return { index, hip, knee, shoe: foot, forearm, hand, shadow, shoulder: shoulderPivot(body, forearm, suffix) };
  });
  const direction = new THREE.Vector3();
  const raised = new THREE.Vector3();
  const inverse = new THREE.Quaternion();
  const yaw = 1.34;
  const course = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  return time => {
    const second = time >= 136 / 24;
    const elapsed = time - (second ? 136 : 67) / 24;
    // Do not interpolate the location between two different days.
    park.visible = elapsed >= 0;
    if (elapsed < 0) return;
    const phase = Math.min(4, elapsed / (second ? 0.46 : 0.51));
    const step = second ? 0.56 : 0.49;
    const travel = step * (phase < 1 ? phase ** 2 / 2 :
      phase > 3 ? 3 - (4 - phase) ** 2 / 2 : phase - 0.5);
    const settle = ease(phase, 3, 4);
    const weight = Math.sin(phase * Math.PI);
    const swing = Math.cos(phase * Math.PI) * ease(phase, 0, 0.8) * (1 - settle);
    const hello = ease(phase, 3.1, 4);
    const wave = hello * (1 - ease(elapsed, 2.13, 2.55));
    const pelvis = 0.967 + 0.032 * weight ** 2 + 0.045 * ease(phase, 3.45, 4);
    root.position.set(-1.85, pelvis - 0.73, -0.16).addScaledVector(course, travel);
    root.rotation.set(0, yaw, 0);
    friend.position.set(second ? 0.96 : 1.27, 0, 0.1);
    body.rotation.set(0.06 - 0.06 * settle, -0.08 * swing - 0.32 * hello, 0.04 * weight);
    head.rotation.set(0.035 + 0.13 * hello * Math.sin((elapsed - 1.91) * 7), 0.04 + 0.35 * hello, -0.03 * weight);
    for (const leg of legs) {
      stride(leg, phase, step, travel);
      plant(leg, pelvis);
      leg.shadow.position.set(leg.hip.position.x, 0, leg.forward + 0.055)
        .applyQuaternion(root.quaternion).add(root.position);
      leg.shadow.position.y = 0.002;
      leg.shadow.rotation.y = yaw;
      leg.shadow.material.opacity = 0.18 - (leg.height - ankle);
      const side = leg.index ? 1 : -1;
      const greeting = leg.index ? 0 : wave;
      leg.shoulder.rotation.set(0.69 + side * 0.31 * swing - 1.36 * greeting, 0, side * 0.1);
      direction.set(-side * 0.12, -0.59, 0.81).normalize();
      if (greeting) {
        raised.set(-0.1, 0.89, 0.43 + 0.21 * Math.sin(15 * elapsed))
          .applyQuaternion(inverse.copy(leg.shoulder.quaternion).invert());
        direction.lerp(raised, greeting).normalize();
      }
      leg.forearm.quaternion.setFromUnitVectors(leg.hand, direction);
    }
  };
}
