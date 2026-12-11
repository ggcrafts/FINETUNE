// FineTune V5 lab — the project's words, hanging in its room (renderer side). The page sets and draws them
// (case-text.js); here they are quads on a plane between the camera and the picture. At rest the plane fills
// the view exactly (1 unit = 1 CSS pixel of the page's layout); when the camera turns around the picture the
// words, being closer, swing with it.
import * as THREE from "three/webgpu";
import { uniform, texture, uv, attribute, positionGeometry, varying, vec3, smoothstep, max, color } from "three/tsl";
import { insidePortal } from "./portal.js";
import { PAL } from "./screen.js";

export function createRoomText() {
  const group = new THREE.Group();
  group.visible = false;
  const u = {
    reveal: uniform(0),    // 0..1 coming in
    veil: uniform(0.86),   // how dark it gets behind
  };
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const pic = texture(blank, uv());

  const delay = attribute("aDelay", "float");
  const come = smoothstep(delay, delay.add(0.5), u.reveal);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  mat.blending = THREE.CustomBlending;              // the picture is already light × coverage on black
  mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.positionNode = vec3(positionGeometry.x, positionGeometry.y.sub(come.oneMinus().mul(16)), come.oneMinus().mul(-90));
  const a = varying(come);
  mat.colorNode = pic.rgb.mul(a);
  mat.opacityNode = max(pic.r, max(pic.g, pic.b)).sqrt().mul(a);
  mat.maskNode = insidePortal();
  let mesh = null;

  // a soft dark veil under the words: the floor there carries bright reflections
  const veilMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
  veilMat.colorNode = color(PAL.black);
  veilMat.opacityNode = smoothstep(1, 0.92, uv().y).mul(u.veil).mul(smoothstep(0, 0.6, u.reveal));
  veilMat.maskNode = insidePortal();
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), veilMat);
  veil.renderOrder = 3;
  veil.frustumCulled = false;
  group.add(veil);

  let T = null; // what is hung: the page's layout
  const inv = new THREE.Matrix4(), ro = new THREE.Vector3(), rd = new THREE.Vector3();

  return {
    group,

    /** hang a text: { bitmap, quads, W, H, … } */
    set(m) {
      this.clear();
      T = m;
      const tex = new THREE.Texture(m.bitmap);
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
      tex.needsUpdate = true;
      pic.value = tex;
      const n = m.quads.length, pos = [], uvs = [], delays = [], idx = [];
      m.quads.forEach((q, i) => {
        const l = q.x - m.W / 2, r = l + q.w, t = m.H / 2 - q.y, b = t - q.h, [u0, v0, u1, v1] = q.uv;
        pos.push(l, t, 0, r, t, 0, l, b, 0, r, b, 0);
        uvs.push(u0, v0, u1, v0, u0, v1, u1, v1);
        for (let k = 0; k < 4; k++) delays.push(q.delay);
        idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setAttribute("aDelay", new THREE.Float32BufferAttribute(delays, 1));
      g.setIndex(idx);
      mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      group.add(mesh);
      u.veil.value = m.W < m.H ? 0.98 : 0.86; // portrait looks down on the floor
      veil.scale.set(m.W * 2, m.H * 0.9, 1);
      veil.position.set(0, m.H / 2 - m.scrim - m.H * 0.45, -1);
    },
    clear() {
      if (!mesh) return;
      group.remove(mesh);
      mesh.geometry.dispose();
      if (pic.value !== blank) { pic.value.image?.close?.(); pic.value.dispose(); pic.value = blank; }
      mesh = null; T = null;
    },

    /** reveal: 0..1. eye: the room's camera at rest { pos, quat, tan, dist } */
    layout(reveal, eye) {
      group.visible = !!T && reveal > 0;
      if (!group.visible) return;
      u.reveal.value = reveal;
      group.quaternion.copy(eye.quat);
      group.position.set(0, 0, -eye.dist).applyQuaternion(eye.quat).add(eye.pos);
      group.scale.setScalar((2 * eye.tan * eye.dist) / T.H);
      group.updateMatrixWorld();
    },

    /** what a ray meets: null, or { link } (its address, if it is on one) */
    pick(ray) {
      if (!group.visible || u.reveal.value < 0.5) return null;
      inv.copy(group.matrixWorld).invert();
      ro.copy(ray.ray.origin).applyMatrix4(inv);
      rd.copy(ray.ray.direction).transformDirection(inv);
      const s = -ro.z / rd.z;
      if (!(s > 0)) return null;
      const x = ro.x + rd.x * s + T.W / 2, y = T.H / 2 - (ro.y + rd.y * s);
      for (const q of T.quads) {
        if (x < q.x - 10 || x > q.x + q.w + 10 || y < q.y - 10 || y > q.y + q.h + 10) continue;
        const l = q.links?.find((l) => x >= q.x + l.x && x <= q.x + l.x + l.w && y >= q.y + l.y && y <= q.y + l.y + l.h);
        return { link: l?.href ?? null };
      }
      return null;
    },
  };
}
