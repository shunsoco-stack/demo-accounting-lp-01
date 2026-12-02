import { useEffect, type RefObject } from "react";

type MotionElements = {
  frame: HTMLDivElement;
  header: HTMLElement;
  curtain: HTMLDivElement;
  footer: HTMLDivElement;
  hero: HTMLElement;
  marquee: HTMLDivElement;
};

export function usePageMotion(frameRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const header = frame.querySelector<HTMLElement>(".site-header");
    const curtain = frame.querySelector<HTMLDivElement>(".page-curtain");
    const footer = frame.querySelector<HTMLDivElement>(".footer-curtain");
    const hero = frame.querySelector<HTMLElement>(".hero");
    const marquee = frame.querySelector<HTMLDivElement>(".marquee");
    if (!header || !curtain || !footer || !hero || !marquee) return;

    return enhancePage({ frame, header, curtain, footer, hero, marquee });
  }, [frameRef]);
}

function enhancePage({ frame, header, curtain, footer, hero, marquee }: MotionElements) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = window.matchMedia("(min-width: 1024px) and (min-height: 640px)");
  const visible = new Set<Element>();
  let lastScroll = window.scrollY;
  let lastTime = performance.now();
  let skew = 0;
  let targetSkew = 0;
  let skewFrame = 0;
  let revealFrame = 0;

  function animateSkew() {
    skewFrame = 0;
    skew += (targetSkew - skew) * 0.24;
    targetSkew *= 0.76;
    if (Math.abs(skew) < 0.025 && Math.abs(targetSkew) < 0.025) {
      resetSkew();
      return;
    }
    marquee.style.setProperty("--marquee-skew", `${skew.toFixed(2)}deg`);
    skewFrame = requestAnimationFrame(animateSkew);
  }

  function resetSkew() {
    cancelAnimationFrame(skewFrame);
    skewFrame = 0;
    skew = 0;
    targetSkew = 0;
    marquee.style.removeProperty("--marquee-skew");
  }

  function updateMotion() {
    const active = !reduced.matches && !document.hidden;
    hero.dataset.motion = active && visible.has(hero) ? "on" : "off";
    marquee.dataset.motion = active && visible.has(marquee) ? "on" : "off";
    if (marquee.dataset.motion === "off") resetSkew();
    lastScroll = window.scrollY;
    lastTime = performance.now();
  }

  function revealFooter() {
    revealFrame = 0;
    if (frame.dataset.curtain !== "on") return;
    footer.dataset.revealed = String(curtain.getBoundingClientRect().bottom < window.innerHeight);
  }

  function measure() {
    frame.style.setProperty("--measured-header-height", `${header.offsetHeight}px`);
    const fits = footer.offsetHeight + header.offsetHeight <= window.innerHeight;
    if (!reduced.matches && desktop.matches && fits) {
      frame.style.setProperty("--footer-height", `${footer.offsetHeight}px`);
      frame.dataset.curtain = "on";
      revealFooter();
      return;
    }
    delete frame.dataset.curtain;
    delete footer.dataset.revealed;
    frame.style.removeProperty("--footer-height");
  }

  function onScroll() {
    if (frame.dataset.curtain === "on" && !revealFrame) {
      revealFrame = requestAnimationFrame(revealFooter);
    }
    const now = performance.now();
    const scroll = window.scrollY;
    if (marquee.dataset.motion === "on") {
      const speed = (scroll - lastScroll) / Math.max(now - lastTime, 12);
      targetSkew = Math.max(-6, Math.min(6, speed * 2.4));
      if (!skewFrame) skewFrame = requestAnimationFrame(animateSkew);
    }
    lastScroll = scroll;
    lastTime = now;
  }

  function onFooterFocus(event: FocusEvent) {
    if (frame.dataset.curtain !== "on" || !(event.target instanceof HTMLElement)) return;
    if (event.target.getBoundingClientRect().top < curtain.getBoundingClientRect().bottom) {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    }
  }

  function onMotionChange() {
    updateMotion();
    measure();
  }

  const intersection = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    updateMotion();
  });
  intersection.observe(hero);
  intersection.observe(marquee);

  const resize = new ResizeObserver(measure);
  resize.observe(header);
  resize.observe(footer);
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", updateMotion);
  footer.addEventListener("focusin", onFooterFocus);
  reduced.addEventListener("change", onMotionChange);
  desktop.addEventListener("change", measure);
  onMotionChange();

  return () => {
    intersection.disconnect();
    resize.disconnect();
    window.removeEventListener("resize", measure);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", updateMotion);
    footer.removeEventListener("focusin", onFooterFocus);
    reduced.removeEventListener("change", onMotionChange);
    desktop.removeEventListener("change", measure);
    cancelAnimationFrame(revealFrame);
    resetSkew();
    delete frame.dataset.curtain;
    delete footer.dataset.revealed;
    delete marquee.dataset.motion;
    delete hero.dataset.motion;
    frame.style.removeProperty("--footer-height");
    frame.style.removeProperty("--measured-header-height");
  };
}
