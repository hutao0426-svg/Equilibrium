import * as THREE from "./libs/three.js-r132/build/three.module.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const breathDuration = 3;

const gestures = {
  thought: [0.95, {
    Head: [[0,0,0], [5,-7,2], [7,5,-3], [3,2,0], [0,0,0]],
    RightForearm: [[0,0,0], [-5,1,1], [3,-2,0], [-2,1,0], [0,0,0]]
  }],
  nod: [0.68, {
    Head: [[0,0,0], [11,0,0], [-4,0,0], [4,0,0], [0,0,0]]
  }],
  consider: [0.75, {
    Head: [[0,0,0], [1,2,-7], [4,1,-8], [2,0,-3], [0,0,0]]
  }],
  calm: [1.2, {
    UpperBody: [[0,0,0], [2,0,0], [-5,0,0], [-3,0,0], [0,0,0]],
    Head: [[0,0,0], [6,0,0], [-4,0,0], [2,0,0], [0,0,0]],
    LeftForearm: [[0,0,0], [-4,0,-3], [-7,0,-5], [-4,0,-2], [0,0,0]]
  }],
  ground: [1.15, {
    Head: [[0,0,0], [0,-12,1], [0,13,-2], [2,2,0], [0,0,0]],
    RightForearm: [[0,0,0], [-7,-4,1], [-10,4,1], [-4,1,0], [0,0,0]]
  }],
  withdraw: [1.18, {
    UpperBody: [[0,0,0], [5,4,0], [7,6,-2], [4,2,-1], [0,0,0]],
    Head: [[0,0,0], [8,8,3], [13,12,4], [7,5,2], [0,0,0]]
  }],
  startle: [0.95, {
    UpperBody: [[0,0,0], [-9,0,0], [4,1,0], [2,0,0], [0,0,0]],
    Head: [[0,0,0], [-8,3,0], [8,-3,2], [4,1,0], [0,0,0]],
    RightForearm: [[0,0,0], [-12,1,1], [-6,4,2], [-3,1,0], [0,0,0]]
  }],
  breath: [breathDuration, {
    UpperBody: [[0,0,0], [-3,0,0], [-7,0,0], [-4,0,0], [0,0,0]],
    Head: [[0,0,0], [-2,0,0], [-4,0,0], [2,0,0], [0,0,0]]
  }]
};

export function createAvatarMotion(avatar, {
  boneNames = {}, strength = 1, gestureOverrides = {}, freezeIdleForReducedMotion = false
} = {}) {
  const mixer = new THREE.AnimationMixer(avatar.scene);
  const idleActions = avatar.animations.map(clip => mixer.clipAction(clip).play());

  // These tracks add small local rotations over the Blender idle.
  const actions = Object.fromEntries(Object.entries({ ...gestures, ...gestureOverrides }).map(([name, [duration, poses]]) => {
    const tracks = Object.entries(poses).map(([node, angles]) => {
      const times = angles.map((_, index) => duration * index / (angles.length - 1));
      const rotations = angles.flatMap(([x,y,z]) =>
        new THREE.Quaternion().setFromEuler(new THREE.Euler(
          THREE.MathUtils.degToRad(x * strength), THREE.MathUtils.degToRad(y * strength), THREE.MathUtils.degToRad(z * strength)
        )).toArray()
      );
      return new THREE.QuaternionKeyframeTrack((boneNames[node] ?? node) + ".quaternion", times, rotations);
    });
    const clip = new THREE.AnimationClip(name, duration, tracks, THREE.AdditiveAnimationBlendMode);
    return [name, mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1)];
  }));
  let reaction;
  const breath = actions.breath;
  const breathLength = breath.getClip().duration;

  return {
    react(name) {
      if (reducedMotion.matches) return;
      const next = actions[name];
      if (reaction && reaction !== next) reaction.fadeOut(0.12);
      next.reset().setEffectiveWeight(1).play();
      reaction = next;
    },
    update(delta, breathProgress) {
      if (freezeIdleForReducedMotion) {
        for (const idle of idleActions) {
          idle.paused = reducedMotion.matches;
          if (idle.paused) idle.time = 0;
        }
        if (reducedMotion.matches) reaction?.stop();
      }
      if (!reducedMotion.matches && breathProgress > 0) {
        if (!breath.isScheduled()) {
          breath.reset().play();
          breath.paused = true;
        }
        breath.time = breathLength * breathProgress;
      } else if (breath.isScheduled()) {
        breath.stop();
      }
      mixer.update(delta);
    },
    stop() {
      mixer.stopAllAction();
    }
  };
}

const uiAnimations = new WeakMap();

export function animateInteractionUi(element, emphasis = false) {
  if (!element?.animate || reducedMotion.matches) return;
  uiAnimations.get(element)?.cancel();
  const frames = emphasis
    ? [{ scale: "1" }, { scale: "1.06", offset: 0.42 }, { scale: "1" }]
    : [{ opacity: 0.38, translate: "0 5px" }, { opacity: 1, translate: "0 0" }];
  uiAnimations.set(element, element.animate(frames, { duration: 230, easing: "ease-out" }));
}

export function allowsInteractionMotion() {
  return !reducedMotion.matches;
}

export const responseGestures = {
  "style-support": "calm",
  "style-action": "ground",
  "style-pitfall": "withdraw",
  "style-danger": "startle"
};
