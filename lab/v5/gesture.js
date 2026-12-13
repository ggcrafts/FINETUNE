// FineTune V5 lab — one turn of the wheel, as a person means it. A mouse sends one event a notch; a trackpad sends dozens for
// one stroke, and then its inertia keeps sending small ones. Both are one gesture: a run of wheel events with no pause longer
// than IDLE. It acts once, on the first event at which the gesture has gone far enough (so a picture moves at once, not after
// the stroke is over), and never again inside the same gesture, however long the inertia runs. (The rooms and the list.)

export const IDLE = 110;   // ms without a wheel event: the gesture is over
export const AGAIN = 500;  // ms: a new gesture this soon after a move set off is taken as the same intention (roll.js)

/** px of the wheel in this event, on the axis it goes most along (a sideways swipe on a trackpad counts too, unless not `sideways`) */
export function wheelDelta(e, sideways = true) {
  const k = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1;
  return (sideways && Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * k;
}

/**
 * on(e): is it for this one now (else the event is left alone, and the gesture under way is spent).
 * step(dir, e, began): once per gesture, dir ±1; began: performance.now() of its first event.
 * start: px the gesture has to go before it steps. prevent: the events of a gesture that is on are not for the page under it.
 * end(sum, stepped): when it is over (IDLE after its last event that was on), if it is wanted. sideways: a sideways swipe counts
 */
export function createGesture({ on, step, start, prevent = false, end = null, sideways = true }) {
  let sum = 0, stepped = false, began = 0, last = -1e9, timer = 0;
  const over = () => { timer = 0; end(sum, stepped); };
  addEventListener("wheel", (e) => {
    if (e.ctrlKey) return; // (the browser's zoom)
    const now = performance.now();
    if (now - last > IDLE) { sum = 0; stepped = false; began = now; }
    last = now;
    if (!on(e)) { stepped = true; return; } // (what is left of it, once it is on, does not count)
    if (prevent) e.preventDefault();
    if (end) { clearTimeout(timer); timer = setTimeout(over, IDLE); }
    if (stepped) return;
    sum += wheelDelta(e, sideways);
    if (Math.abs(sum) < start) return;
    stepped = true;
    step(Math.sign(sum), e, began);
  }, { passive: false }); // (step may keep its event from the page)
  return {
    /** a gesture that has stepped is still going on */
    get busy() { return stepped && performance.now() - last <= IDLE; },
  };
}
