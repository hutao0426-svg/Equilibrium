import * as THREE from "./libs/three.js-r132/build/three.module.js";

const stories = {
  reset_break: [
    "They notice how tightly they’re holding their shoulders.",
    "They pause, roll their shoulders and breathe out.",
    "The work is still there. They feel ready to tackle one thing."
  ],
  ease_load: [
    "They look over the tasks still due today.",
    "A teammate takes one of the tasks.",
    "With less to juggle, they turn back to the screen."
  ],
  dismiss_stress: [
    "They start to explain what’s taking so long.",
    "After being brushed off, they fall quiet.",
    "They keep working alone, shoulders still tense."
  ],
  add_pressure: [
    "They glance at the clock and try to work faster.",
    "Another request comes in before they finish.",
    "They lose their place and pause over the keyboard."
  ],
  "listen-and-validate": [
    "They hesitate, then look up at their colleague.",
    "Given time to speak, they explain how drained they feel.",
    "They agree to talk again about the workload."
  ],
  "review-workload": [
    "They look at how much is expected today.",
    "Together, they identify two tasks that can wait.",
    "They nod. Now they have a specific change to ask for."
  ],
  "minimize-the-problem": [
    "They try to explain how long this has been going on.",
    "They stop talking and look away.",
    "After the weekend, the same workload is waiting."
  ],
  "add-pressure": [
    "They look at the clock. It’s nearly time to go.",
    "They stay late to catch up as more work comes in.",
    "By evening they’re still thinking about unfinished tasks."
  ]
};

const ease = THREE.MathUtils.smootherstep;
const pulse = (t, start, peak, end) => ease(t, start, peak) - ease(t, peak, end);

// Use the same models as the interactive scene, with a separate pose hierarchy.
export function createWorkplaceOutcome(name, avatar, room) {
  const stress = name === "Stress";
  const model = new THREE.Group();
  model.scale.setScalar(3.25);
  room.rotation.y = Math.PI / 2;
  avatar.rotation.y = 0;
  avatar.position.y = room.position.y = 0;
  model.add(room, avatar);
  const body = avatar.getObjectByName("UpperBody");
  const head = avatar.getObjectByName("Head");
  const left = avatar.getObjectByName("LeftForearm");
  const right = avatar.getObjectByName("RightForearm");
  const mouth = avatar.getObjectByName("Mouth");
  const mouthHeight = mouth.scale.y;
  const joints = [body, head, left, right].map(joint => [joint, joint.rotation.clone()]);

  const cube = new THREE.BoxGeometry();
  function box(parent, color, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ color }));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const ink = 0x253750;
  const wall = box(model, 0xb6cbd7, 0, 0.49, -0.74, 1.9, 1, 0.03);
  const clock = new THREE.Group();
  clock.position.set(-0.48, 0.58, -0.38);
  model.add(clock);
  for (const [radius, color, depth] of [[0.125, ink, 0], [0.113, 0xfff5e1, 0.005]]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.MeshStandardMaterial({ color }));
    disc.position.z = depth;
    clock.add(disc);
  }
  const hands = [0.06, 0.095].map(length => {
    const pivot = new THREE.Group();
    clock.add(pivot);
    box(pivot, ink, 0, length / 2, 0.01, 0.012, length, 0.004);
    return pivot;
  });
  const board = new THREE.Group();
  board.position.set(0.49, 0.53, -0.29);
  model.add(board);
  box(board, ink, 0, 0, 0, 0.51, 0.42, 0.024);
  const label = document.createElement("canvas");
  label.width = 512;
  label.height = 80;
  const ctx = label.getContext("2d");
  const map = new THREE.CanvasTexture(label);
  map.encoding = THREE.sRGBEncoding;
  const heading = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.078),
    new THREE.MeshBasicMaterial({ map, transparent: true }));
  heading.position.set(0, 0.164, 0.016);
  board.add(heading);
  const notes = Array.from({ length: 5 }, (_, i) => {
    const note = new THREE.Group();
    board.add(note);
    const paper = box(note, 0xffca7c, 0, 0, 0.023, 0.17, 0.049, 0.006);
    box(note, ink, -0.053, 0, 0.028, 0.02, 0.02, 0.002);
    box(note, ink, 0.017, 0, 0.028, 0.078, 0.008, 0.002);
    return { note, paper };
  });

  return id => {
    const stretch = id === "reset_break";
    const share = id === "ease_load";
    const review = id === "review-workload";
    const listen = id === "listen-and-validate";
    const hurry = id === "add_pressure";
    const overtime = id === "add-pressure";
    const support = stretch || share || review || listen;
    ctx.clearRect(0, 0, label.width, label.height);
    ctx.fillStyle = "#f3f6ff";
    ctx.font = "bold 64px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Today", 128, 60);
    ctx.fillText(share ? "Shared" : "Later", 384, 60);
    map.needsUpdate = true;

    function sample(t, light, ambient) {
      for (const [joint, rest] of joints) joint.rotation.copy(rest);
      const settle = ease(t, 2.1, 6.6);
      const fatigue = ease(t, 2.5, 7.7);
      const glance = pulse(t, 0.25, 1.3, 2.75);
      const nod = pulse(t, 5.6, 5.96, 6.55);
      const turn = (hurry || overtime ? -1 : 1) * glance;
      const tension = support ? 1 - settle : 1 + fatigue;
      const roll = stretch ? pulse(t, 1.65, 2.95, 4.75) : 0;
      const speak = listen ? pulse(t, 1.8, 2.7, 5.4) : 0;
      const type = stress && !stretch ? (hurry ? 1.6 : 1) * (1 - pulse(t, 0.25, 1, 2.6)) *
        (hurry ? 1 - ease(t, 4.3, 5.2) : 1) : 0;

      // The gaze leads the shoulders. Keep hips planted and rotate the
      // forearms at their elbow pivots, with a small delay between hands.
      const finalGaze = stress ? -0.42 : support ? 0.14 : -0.33;
      head.rotation.y += 0.48 * turn + finalGaze * settle;
      body.rotation.y += 0.11 * (hurry || overtime ? -1 : 1) * pulse(t, 0.52, 1.55, 3.1);
      body.rotation.x += stress ? 0.05 * tension - 0.16 * roll : (support ? -0.18 : 0.18) * settle;
      body.rotation.z += 0.045 * roll + (support ? 0.02 : -0.08) * settle;
      head.rotation.x += 0.13 * tension - 0.23 * glance - 0.15 * roll +
        (support ? 0.17 * nod : 0.12 * fatigue) + 0.035 * speak * Math.sin(t * 8);
      head.rotation.z += (stress ? -0.1 : 0.16) * settle + 0.07 * Math.sin(t * 3) * roll;
      left.rotation.x -= 0.27 * roll + 0.045 * type * Math.sin(t * 13);
      right.rotation.x -= 0.22 * roll + 0.055 * type * Math.sin(t * 13 + 2.4) +
        0.68 * speak + (review ? 0.72 * pulse(t, 1.2, 2.65, 4.8) : 0);
      mouth.scale.y = mouthHeight * (1 + speak * (1 + Math.sin(t * 17)));

      const minutes = 16 * 60 + 50 + (overtime ? 195 : hurry ? 38 : 8) * ease(t, 0.5, 7.5);
      hands[0].rotation.z = -minutes * Math.PI / 360;
      hands[1].rotation.z = -minutes * Math.PI / 30;
      const dusk = overtime ? fatigue : support ? 0 : fatigue * 0.35;
      wall.material.color.setHex(0xb6cbd7).lerp(night, dusk);
      ambient.color.setHex(0xfff5df).lerp(twilight, dusk);
      ambient.intensity = 0.91 - dusk * 0.4;
      light.intensity = support ? 0.9 + settle * 0.42 : 1 - dusk * 0.55;
      light.position.x = -3 + dusk * 5;
      notes.forEach(({ note, paper }, i) => {
        const move = i === 2 && (share || review) ? ease(t, 2.6, 3.65) :
          i === 1 && review ? ease(t, 3.85, 4.95) : 0;
        const arrival = i < 3 ? 1 : hurry || overtime ? ease(t, 2.45 + (i - 3) * 2, 3.1 + (i - 3) * 2) : 0;
        note.visible = arrival > 0;
        note.scale.setScalar(arrival);
        const row = THREE.MathUtils.lerp(i, 2 - i, move);
        note.position.set(-0.12 + move * 0.24, 0.096 - 0.064 * row, 0);
        paper.material.color.setHex(i >= 3 ? 0xff8974 : 0xffca7c).lerp(mint, move);
      });
    }
    const night = new THREE.Color(0x283954);
    const twilight = new THREE.Color(0x7e9bd4);
    const mint = new THREE.Color(0x72ebbc);
    return { model, sample, beats: stories[id].map((line, i) => [i * 2.65, line]) };
  };
}
