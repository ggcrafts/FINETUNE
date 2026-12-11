// FineTune V5 lab — the frame a project opens through. Opening a case, its thumbnail stays where it is and
// the frame around it grows until it fills the view: inside the frame is the project room, outside it is
// still the list. Both worlds are drawn at once with the same camera; these uniforms say where the edge is.
import * as THREE from "three/webgpu";
import { uniform, vec2, float, length, max, min, abs, screenUV, screenSize } from "three/tsl";

export const FLOOR_Y = -0.8; // the rooms' floor (monitors are centred on y = 0)

// in screen heights, from the middle of the view, y down
export const portal = {
  centre: uniform(new THREE.Vector2(0, 0)),
  half: uniform(new THREE.Vector2(10, 10)),
  radius: uniform(0),
  rim: uniform(0), // LED light along the frame
};

/** signed distance to the frame, in screen heights (negative = inside) */
export function portalDistance() {
  const p = screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), 1)).sub(portal.centre);
  const q = abs(p).sub(portal.half).add(portal.radius);
  return length(max(q, 0.0)).add(min(max(q.x, q.y), float(0))).sub(portal.radius);
}

/** for a material's maskNode: draw only inside the frame */
export const insidePortal = () => portalDistance().lessThan(0);
