import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { loadGLTF } from "./libs/loader.js";
import { allowsInteractionMotion } from "./avatar-motion.js";
import { createParkWalk } from "./park-walk.js";

const stories = {
  depression: {
    Support: [
      [0, "Feeling heard can make one small plan feel possible."],
      [67 / 24, "Later that week, the avatar takes a short walk and sees a friend."],
      [136 / 24, "The following week, they meet again. Getting out starts to feel more manageable."]
    ],
    Pressure: [
      [0, "The pressure makes the avatar less willing to ask for help."],
      [70 / 24, "Over the next few days, small chores begin to pile up."],
      [135 / 24, "The room feels harder to tackle, and the avatar spends more time alone."]
    ]
  },
  anxiety: {
    Support: [
      [0, "With room to choose, the avatar decides to try a short outing."],
      [67 / 24, "A few days later, they meet a friend in a familiar park."],
      [136 / 24, "They try another visit at their own pace, with someone they trust nearby."]
    ],
    Pressure: [
      [0, "The conversation adds pressure. The avatar pulls back from a planned outing."],
      [70 / 24, "As worry takes up more attention, papers and chores pile up."],
      [135 / 24, "The avatar spends more time inside and feels less ready to reach out."]
    ]
  }
};

export function createResponseOutcome(panel, condition, buildStage) {
  const section = panel.querySelector(".response-outcome");
  const viewport = section.querySelector(".response-outcome-viewport");
  const caption = section.querySelector(".response-outcome-caption");
  const playback = section.querySelector("button");
  let asset;
  let active;
  let renderer;

  function stop() {
    if (!active) return;
    active.restore?.();
    active.resize?.disconnect();
    active.mixer?.stopAllAction();
    active = null;
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
    viewport.replaceChildren();
  }

  async function show(category, id) {
    stop();
    const run = { category, id };
    active = run;
    const take = category === "pitfall" ? "Pressure" : "Support";
    const stage = buildStage?.(id);
    const beats = stage?.beats ?? stories[condition][take];
    const moving = allowsInteractionMotion();
    const summary = beats.map(([, line]) => line).join(" ");
    caption.textContent = moving ? beats[0][1] : summary;
    playback.hidden = true;
    viewport.hidden = false;
    panel.closest("#ui-panel").scrollTop = 0;

    try {
      let model = stage?.model;
      let walk;
      let duration = 8;
      if (!stage) {
        asset ??= loadGLTF(`./assets/outcomes/${condition}.glb`).catch(error => {
          asset = null;
          throw error;
        });
        const assetData = await asset;
        if (active !== run) return;
        model = assetData.scene.clone();
        if (take === "Support") walk = createParkWalk(model);
        const clip = THREE.AnimationClip.findByName(assetData.animations, take);
        if (!clip) throw new Error(`Missing outcome animation: ${take}`);
        duration = clip.duration;
        run.mixer = new THREE.AnimationMixer(model);
        const action = run.mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.play();
      }

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x202a37);
      const supportive = take === "Support";
      const ambient = new THREE.HemisphereLight(0xfff5df, 0x899db9, 0.95);
      scene.add(model, ambient);
      const key = new THREE.DirectionalLight(supportive ? 0xffefda : 0xd0ddf5, supportive ? 1.2 : 0.85);
      key.position.set(-3, 5, 4);
      scene.add(key);

      const camera = new THREE.OrthographicCamera(-2.7, 2.7, 1.52, -1.52, 0.1, 40);
      camera.position.set(0, 2.55, 6.4);
      camera.lookAt(0, 1.17, 0);
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.outputEncoding = THREE.sRGBEncoding;
      if (!stage) renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.domElement.className = "response-outcome-canvas";
      viewport.append(renderer.domElement);

      const eyes = [];
      model.traverse(node => {
        if (/^(Eye|Pupil)\d*$/.test(node.name)) eyes.push([node, node.scale.y]);
      });
      const chest = model.getObjectByName("UpperBody");
      const chestHeight = chest.scale.y;
      run.restore = () => {
        chest.scale.y = chestHeight;
        for (const [eye, height] of eyes) eye.scale.y = height;
      };
      function pose(time, delta) {
        chest.scale.y = chestHeight;
        run.mixer?.update(delta);
        walk?.(time);
        stage?.sample(time, key, ambient);
        // A quiet breath and quick, irregular blinks layered over each take.
        chest.scale.y *= 1 + 0.012 * Math.sin(time * (supportive ? 1.65 : 2.25));
        const blink = Math.min(...[1.16, 3.93, 6.68].map(t => Math.abs(time - t)));
        for (const [eye, height] of eyes) eye.scale.y = height * THREE.MathUtils.clamp(blink / 0.095, 0.08, 1);
      }
      const render = () => renderer.render(scene, camera);
      const resize = () => {
        if (active !== run) return;
        const { clientWidth, clientHeight } = viewport;
        if (!clientWidth || !clientHeight) return;
        renderer.setSize(clientWidth, clientHeight, false);
        render();
      };
      run.resize = new ResizeObserver(resize);
      run.resize.observe(viewport);

      if (!moving) {
        pose(duration, duration);
        resize();
        return;
      }

      pose(0, 0);
      resize();
      // Follow the activity's frame clock. Window RAF can suspend in immersive AR.
      let time = 0;
      let beat = 0;
      run.tick = elapsed => {
        const delta = Math.min(elapsed, 0.1, duration - time);
        time += delta;
        pose(time, delta);
        if (beat + 1 < beats.length && time >= beats[beat + 1][0]) {
          caption.textContent = beats[++beat][1];
        }
        render();
        if (time >= duration) {
          run.finished = true;
          playback.textContent = "Replay scene";
        }
      };
      playback.textContent = "Pause scene";
      playback.hidden = false;
    } catch (error) {
      if (active !== run) return;
      console.error("Could not play the response outcome", error);
      stop();
      viewport.hidden = true;
      playback.hidden = true;
      caption.textContent = summary;
    }
  }

  playback.addEventListener("click", () => {
    if (active?.finished) show(active.category, active.id);
    else if (active?.tick) {
      active.paused = !active.paused;
      playback.textContent = active.paused ? "Resume scene" : "Pause scene";
    }
  });

  function update(delta) {
    if (active && !active.finished && !active.paused) active.tick?.(delta);
  }
  return { show, stop, update };
}
