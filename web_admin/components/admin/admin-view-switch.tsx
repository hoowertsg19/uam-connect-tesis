"use client";

import { useCallback, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { TabsList } from "@/components/ui/tabs";

const selectedOption = ':scope > button:is([aria-pressed="true"], [aria-selected="true"])';
const enabledOption = 'button:is([aria-pressed], [role="tab"]):not(:disabled)';

type Box = { x: number; y: number; width: number; height: number };
type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  origin?: Box;
};

function buttonBox(button: HTMLButtonElement): Box {
  return { x: button.offsetLeft, y: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight };
}

function visibleBox(list: HTMLDivElement, pill: HTMLSpanElement): Box {
  const bounds = list.getBoundingClientRect();
  const { left, top, width, height } = pill.getBoundingClientRect();
  return { x: left - bounds.left - list.clientLeft, y: top - bounds.top - list.clientTop, width, height };
}

function translation(x: number, y: number) {
  return `translate3d(${x}px, ${y}px, 0)`;
}

export function AdminViewSwitch({ label, value, tabs = false, children }: {
  label: string;
  value: string;
  tabs?: boolean;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const position = useRef<Box>(null);
  const animation = useRef<Animation>(null);
  const gesture = useRef<Drag>(null);
  const animateSelection = useRef(false);
  const suppressClick = useRef(false);

  const syncIndicator = useCallback((animate: boolean) => {
    const list = track.current;
    const pill = indicator.current;
    if (!list || !pill || gesture.current?.origin) return;

    const button = list.querySelector<HTMLButtonElement>(selectedOption);
    if (!button) {
      animation.current?.cancel();
      position.current = null;
      list.removeAttribute("data-indicator");
      return;
    }

    const next = buttonBox(button);
    const previous = position.current;
    if (previous && previous.x === next.x && previous.y === next.y &&
      previous.width === next.width && previous.height === next.height) return;

    const canAnimate = animate && previous && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = canAnimate ? visibleBox(list, pill) : null;
    animation.current?.cancel();
    pill.style.width = `${next.width}px`;
    pill.style.height = `${next.height}px`;
    pill.style.transform = translation(next.x, next.y);
    position.current = next;
    list.setAttribute("data-indicator", "");
    if (from && next.width && next.height) {
      const start = translation(from.x, from.y);
      animation.current = pill.animate([
        { transform: `${start} scale(${from.width / next.width}, ${from.height / next.height})` },
        { transform: pill.style.transform },
      ], { duration: 225, easing: "cubic-bezier(.22, 1, .36, 1)" });
    }
  }, []);

  useLayoutEffect(() => {
    syncIndicator(animateSelection.current);
    animateSelection.current = false;
  }, [value, syncIndicator]);

  useLayoutEffect(() => {
    const list = track.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      const state = animation.current?.playState;
      syncIndicator(state === "running" || state === "paused");
    });
    observer.observe(list);
    list.querySelectorAll(":scope > button").forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  }, [syncIndicator]);

  function startPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressClick.current = false;
    animateSelection.current = true;
    const active = track.current?.querySelector(selectedOption);
    if (event.pointerType !== "mouse" ||
      !(event.target instanceof Element) || event.target.closest("button") !== active ||
      active?.matches(":disabled")) return;
    gesture.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
  }

  function movePointer(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    const pill = indicator.current;
    if (!drag || !pill || drag.pointerId !== event.pointerId) return;
    const list = event.currentTarget;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.origin) {
      if (Math.hypot(dx, dy) < 6 || !position.current) return;
      drag.origin = visibleBox(list, pill);
      animation.current?.cancel();
      pill.style.width = `${drag.origin.width}px`;
      pill.style.height = `${drag.origin.height}px`;
      list.setPointerCapture(event.pointerId);
      list.setAttribute("data-dragging", "");
      suppressClick.current = true;
    }

    const { x, y, width, height } = drag.origin;
    const nextX = Math.max(0, Math.min(list.clientWidth - width, x + dx));
    const nextY = Math.max(0, Math.min(list.clientHeight - height, y + dy));
    pill.style.transform = translation(nextX, nextY);
    position.current = { x: nextX, y: nextY, width, height };
  }

  function finishPointer(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const drag = gesture.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (!drag.origin) return;

    const list = event.currentTarget;
    list.removeAttribute("data-dragging");
    const target = commit ? document.elementFromPoint(event.clientX, event.clientY)?.closest("button") : null;
    if (target instanceof HTMLButtonElement && target.parentElement === list &&
      target.matches(enabledOption) &&
      !target.matches('[aria-pressed="true"], [aria-selected="true"]')) {
      animateSelection.current = true;
      target.focus({ preventScroll: true });
      if (!tabs) target.click();
    } else {
      syncIndicator(true);
    }
  }

  const Surface = tabs ? TabsList : "div";
  return (
    <Surface
      ref={track}
      {...(tabs ? {} : { role: "group" })}
      aria-label={label}
      className={tabs ? "admin-switch-track" : "admin-switch-track admin-view-switch"}
      onPointerDownCapture={startPointer}
      onPointerMove={movePointer}
      onPointerUp={(event) => finishPointer(event, true)}
      onPointerCancel={(event) => finishPointer(event, false)}
      onLostPointerCapture={(event) => finishPointer(event, false)}
      onPointerLeave={(event) => { if (!gesture.current?.origin) finishPointer(event, false); }}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail > 0) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onKeyDownCapture={() => { animateSelection.current = false; }}
    >
      <span className="admin-switch-layer" aria-hidden="true">
        <span ref={indicator} className="admin-switch-indicator" />
      </span>
      {children}
    </Surface>
  );
}
