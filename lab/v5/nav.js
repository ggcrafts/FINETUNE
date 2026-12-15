// FineTune V5 lab — the menu: a row of links on a wide window, a full-screen panel behind a button on a narrow one.

import { t } from "./lang.js";

/** places: { hash: () => where it is, in viewports }; goTo(viewports, { immediate }); onToggle(open): the panel, on a phone */
export function createNav({ places, goTo, onToggle }) {
  const root = document.documentElement;
  const button = document.querySelector(".hdr__menu"), nav = document.querySelector("#nav"), page = document.querySelector(".ui");
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  let open = false, here = null;

  function toggle(to) {
    if (to === open) return;
    open = to;
    root.classList.toggle("menu-on", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? t("Close menu") : "Menu");
    page.inert = open; // (the keyboard stays in the menu)
    onToggle(open);
    if (open) links[0]?.focus({ preventScroll: true }); // (the links come before the button in the page: Tab would skip them)
  }
  button.addEventListener("click", () => toggle(!open));
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !open) return;
    e.stopPropagation(); // (in a project it would close that too)
    toggle(false);
    button.focus();
  }, true);
  addEventListener("resize", () => { if (open && !button.offsetParent) toggle(false); });

  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]'), id = a?.hash.slice(1);
    // (the e-mail stays in view: it says there that the address was copied, main.js)
    if (!places[id]) { if (open && e.target.closest(".nav") && !e.target.closest('a[href^="mailto:"]')) toggle(false); return; }
    e.preventDefault();
    toggle(false);
    goTo(places[id](), { immediate: a.classList.contains("skip") });
    if (a.classList.contains("skip")) setTimeout(() => document.querySelector(".index button[data-on]")?.focus({ preventScroll: true }), 250);
  });

  return {
    get isOpen() { return open; },
    /** marks the link of the part of the page on show ("" = none) */
    show(id) {
      if (id === here) return;
      here = id;
      for (const a of links) if (a.hash === `#${id}`) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    },
    /** the page was opened on an address with one of those hashes */
    follow(hash) { const to = places[hash.slice(1)]; if (to) goTo(to(), { immediate: true }); },
  };
}
