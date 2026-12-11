// FineTune V5 lab — the words beside the pointer (a mouse's): what a click there does.
/** p: where it is. update(dt, text, can): "" for none; can: does a click do anything there? */
export function createChip(root) {
  const el = document.createElement("div"), p = { x: 0, y: 0, at: 0, over: false }; // (at: when it last moved; over: the page, not a control)
  let cx = 0, cy = 0, on = "";
  el.className = "chip"; el.setAttribute("aria-hidden", "true");
  document.body.append(el);
  addEventListener("pointermove", (e) => {
    p.x = e.clientX; p.y = e.clientY; p.at = performance.now();
    p.over = e.pointerType === "mouse" && !e.target.closest?.("a,button,dialog,.hdr");
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { p.over = false; });
  return {
    p,
    update(dt, text, can = !!text) {
      root.classList.toggle("can-click", can);
      if (text !== on) {
        if (text) { el.textContent = text; if (!on) { cx = p.x; cy = p.y; } }
        el.classList.toggle("on", !!text);
        on = text;
      }
      const f = 1 - Math.exp(-dt * 16);
      cx += (p.x - cx) * f; cy += (p.y - cy) * f;
      if (!text) return;
      const x = Math.min(cx, innerWidth - el.offsetWidth - 30); // (the LED wall reaches the edge of the window)
      el.style.transform = `translate3d(${x.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
    },
  };
}
