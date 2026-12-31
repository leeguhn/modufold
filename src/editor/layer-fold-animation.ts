export type LayerFoldTarget = "open" | "closed";

export interface LayerFoldAnimator {
  fold(properties: HTMLElement, target: LayerFoldTarget, onFinished?: () => void): void;
}

export function createLayerFoldAnimator(viewport: HTMLElement): LayerFoldAnimator {
  let animations: Animation[] = [];
  let animationRun = 0;
  let playFrame: number | null = null;

  return {
    fold(properties, target, onFinished): void {
      animationRun += 1;
      const activeRun = animationRun;
      if (playFrame !== null) window.cancelAnimationFrame(playFrame);
      playFrame = null;
      animations.forEach((animation) => animation.cancel());
      animations = [];
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const sections = Array.from(properties.querySelectorAll<HTMLElement>(":scope > .field-group"))
        .filter((section) => getComputedStyle(section).display !== "none");
      const orderedSections = target === "open" ? sections : [...sections].reverse();
      viewport.dataset.inspectorFoldState = target === "open" ? "opening" : "closing";
      properties.dataset.foldState = viewport.dataset.inspectorFoldState;

      if (reducedMotion) {
        properties.style.pointerEvents = "";
        sections.forEach((section) => {
          section.dataset.foldState = target === "open" ? "expanded" : "collapsed";
        });
        viewport.dataset.inspectorFoldState = target === "open" ? "expanded" : "collapsed";
        properties.dataset.foldState = viewport.dataset.inspectorFoldState;
        onFinished?.();
        return;
      }

      properties.style.pointerEvents = "none";
      animations = orderedSections.map((section, index) => {
        const height = Math.max(1, section.getBoundingClientRect().height);
        const openFrame: Keyframe = {
          height: `${height}px`,
          opacity: 1,
          transform: "perspective(600px) rotateX(0deg) translateY(0)",
          clipPath: "inset(0 0 0 0)"
        };
        const closedFrame: Keyframe = {
          height: "0px",
          opacity: 0.15,
          transform: "perspective(600px) rotateX(-76deg) translateY(-0.35rem)",
          clipPath: "inset(0 0 100% 0)"
        };
        section.dataset.foldState = target === "open" ? "opening" : "closing";
        section.dataset.foldOrder = String(index + 1);
        const animation = section.animate(
          target === "open" ? [closedFrame, openFrame] : [openFrame, closedFrame],
          {
            duration: 125,
            delay: index * 125,
            easing: "cubic-bezier(0.22, 0.61, 0.36, 1)",
            fill: "both"
          }
        );
        animation.pause();
        animation.currentTime = 0;
        return animation;
      });

      // A requestAnimationFrame callback runs before the next paint. Wait for
      // two frames so Firefox and Safari actually paint the initial folded
      // state once before playback begins.
      playFrame = window.requestAnimationFrame(() => {
        if (activeRun !== animationRun) return;
        playFrame = window.requestAnimationFrame(() => {
          if (activeRun !== animationRun) return;
          playFrame = null;
          animations.forEach((animation) => animation.play());
        });
      });

      Promise.all(animations.map((animation) => animation.finished)).then(() => {
        if (activeRun !== animationRun) return;
        animations = [];
        properties.style.pointerEvents = "";
        sections.forEach((section) => {
          section.getAnimations().forEach((animation) => animation.cancel());
          section.dataset.foldState = target === "open" ? "expanded" : "collapsed";
        });
        viewport.dataset.inspectorFoldState = target === "open" ? "expanded" : "collapsed";
        properties.dataset.foldState = viewport.dataset.inspectorFoldState;
        onFinished?.();
      }).catch(() => {
        // A new inspector interaction superseded this cascade.
      });
    }
  };
}
