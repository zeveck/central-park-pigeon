// Statue landing (the person's change, with #57's Santa hats): statue tops were very hard to land on from the air
// (a perch catches only within ~1 m and 0.75 m of height while descending). Now, flying toward a statue top that is
// near and below him (entities/gus.js STATUE: gus.statueTarget), a soft gold ring glows on it and the prompt says
// "Land on the statue"; a tapped Land swoops him onto it (entities/gus.js #startSwoop). Looks only here: the ring.
// Never in replays or goal scripts (gus.statueAssist is off there, so there is no target).

import * as THREE from 'three';

const R = 0.28;   // m: the ring's radius on the statue top (snug round its head, not a hoop in the air)

export class StatueLand {
  constructor(G) {
    this.G = G;
    this.name = 'statue-land';
    G.statueLand = this;
    this.group = new THREE.Group();
    this.group.name = 'statue-land';
    const geo = new THREE.RingGeometry(R * 0.78, R, 40).rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    this.mat.userData.noSnow = true;
    this.ring = new THREE.Mesh(geo, this.mat);
    this.ring.renderOrder = 3;
    this.ring.frustumCulled = false;
    const halo = new THREE.Mesh(new THREE.RingGeometry(R, R * 1.35, 40).rotateX(-Math.PI / 2), this.haloMat = this.mat.clone());
    halo.renderOrder = 3; halo.frustumCulled = false;
    this.ring.add(halo);
    this.ring.visible = false;
    this.group.add(this.ring);
    this.k = 0; this.t = 0; this.at = null;
  }

  update(dt) {
    const g = this.G.gus, q = g?.mode === 'fly' ? g.statueTarget : null;
    if (q) this.at = q;
    this.k = Math.max(0, Math.min(1, this.k + (q ? 5 : -4) * dt));
    this.t += dt;
    const on = this.k > 0.001 && this.at;
    this.ring.visible = !!on;
    if (!on) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 5);
    this.ring.position.set(this.at.x, this.at.y + 0.04, this.at.z);
    this.ring.scale.setScalar(0.9 + 0.12 * pulse);
    this.mat.opacity = this.k * (0.55 + 0.3 * pulse);
    this.haloMat.opacity = this.k * 0.22 * (1 - pulse * 0.5);
  }

  restore() { this.k = 0; this.at = null; this.ring.visible = false; }
}
