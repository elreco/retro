"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SliderState = {
  canPrev: boolean;
  canNext: boolean;
  /** Indexes of the slides at least 60% visible. */
  visible: number[];
};

const SLIDE_SELECTOR = "[data-slide]";

/** Horizontal column slider: tracks what is in view and pages one column at a time. */
export function useBoardSlider(slideCount: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<SliderState>({ canPrev: false, canNext: false, visible: [] });

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        const visible = Array.from(el.querySelectorAll<HTMLElement>(SLIDE_SELECTOR)).flatMap((slide, index) => {
          const rect = slide.getBoundingClientRect();
          const overlap = Math.min(rect.right, box.right) - Math.max(rect.left, box.left);
          return overlap >= rect.width * 0.6 ? [index] : [];
        });
        setState({
          canPrev: el.scrollLeft > 4,
          canNext: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
          visible
        });
      });
    };

    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.querySelectorAll(SLIDE_SELECTOR).forEach((slide) => observer.observe(slide));

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [slideCount]);

  const scrollToIndex = useCallback((index: number) => {
    const el = ref.current;
    const slide = el?.querySelectorAll<HTMLElement>(SLIDE_SELECTOR)[index];
    if (!el || !slide) {
      return;
    }
    const paddingLeft = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    el.scrollTo({ left: slide.offsetLeft - paddingLeft, behavior: "smooth" });
  }, []);

  const page = useCallback(
    (direction: -1 | 1) => {
      const { visible } = state;
      const first = visible.length > 0 ? Math.min(...visible) : 0;
      const last = visible.length > 0 ? Math.max(...visible) : 0;
      const target = direction > 0 ? Math.min(last + 1, slideCount - 1) : Math.max(first - 1, 0);
      // Bring the next hidden column fully in view: align its right edge when moving forward.
      if (direction > 0) {
        const el = ref.current;
        const slide = el?.querySelectorAll<HTMLElement>(SLIDE_SELECTOR)[target];
        if (el && slide) {
          const paddingRight = parseFloat(getComputedStyle(el).paddingRight) || 0;
          el.scrollTo({ left: slide.offsetLeft + slide.offsetWidth + paddingRight - el.clientWidth, behavior: "smooth" });
          return;
        }
      }
      scrollToIndex(target);
    },
    [scrollToIndex, slideCount, state]
  );

  return { ref, ...state, page, scrollToIndex };
}
