/**
 * Procedural low-poly rigged cricket players:
 *  - Bowler (run-up + bowling arm wheel + follow-through)
 *  - Batsman (batting stance, pads, helmet, bat, defend/drive/pull/miss animation)
 *  - Wicketkeeper (crouch + gloves + catch reaction)
 *  - Umpire (white hat, coat/black trousers, OUT/FOUR/SIX signals)
 *  - 9 Fielders (realistic fielding ring positions, react when ball is hit)
 *
 * Team kits dynamically update when IND/AUS sides swap!
 */

import * as THREE from 'three';
import { TEAMS } from '../data/squads.js';
import { FIELDER_SPOTS } from '../physics/ballPhysics.js';

function createFaceTexture({
  skinHex = 0xc68652,
  hairHex = 0x1e1b18,
  eyeHex = 0x2b1d14,
  beardStyle = 'stubble', // 'none' | 'stubble' | 'full' | 'mustache'
} = {}) {
  // 2:1 equirectangular aspect ratio so spherical UV mapping is undistorted
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const skinColor = new THREE.Color(skinHex);
  const hairColor = new THREE.Color(hairHex);
  const eyeColor = new THREE.Color(eyeHex);
  const toCss = (c, a = 1) =>
    `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${a})`;
  const cx = w / 2; // 256 = front center (+Z)

  // Base skin
  ctx.fillStyle = toCss(skinColor);
  ctx.fillRect(0, 0, w, h);

  // Subtle facial contour & cheek warmth
  [-26, 26].forEach((dx) => {
    const cg = ctx.createRadialGradient(cx + dx, 146, 2, cx + dx, 146, 20);
    cg.addColorStop(0, 'rgba(205, 95, 80, 0.22)');
    cg.addColorStop(1, 'rgba(205, 95, 80, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx + dx - 22, 124, 44, 44);
  });

  // Under-chin / neck shadow
  const neckGrad = ctx.createLinearGradient(0, 190, 0, h);
  neckGrad.addColorStop(0, 'rgba(40, 20, 10, 0)');
  neckGrad.addColorStop(1, 'rgba(40, 20, 10, 0.35)');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, 190, w, h - 190);

  // Hair on crown and back of head (edges x < 140 and x > 372 are back -Z)
  ctx.fillStyle = toCss(hairColor);
  ctx.fillRect(0, 0, w, 74);
  ctx.fillRect(0, 68, 138, 110);
  ctx.fillRect(w - 138, 68, 138, 110);
  // Sideburns
  ctx.fillRect(cx - 86, 102, 12, 42);
  ctx.fillRect(cx + 74, 102, 12, 42);

  // Natural rounded forehead hairline
  ctx.fillStyle = toCss(skinColor);
  ctx.beginPath();
  ctx.ellipse(cx, 92, 68, 24, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = toCss(hairColor, 0.92);
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 32, 114);
  ctx.quadraticCurveTo(cx - 21, 108, cx - 10, 113);
  ctx.moveTo(cx + 10, 113);
  ctx.quadraticCurveTo(cx + 21, 108, cx + 32, 114);
  ctx.stroke();

  // Eyes (proportional, realistic spacing at cx ± 21)
  [cx - 21, cx + 21].forEach((ex) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, 125, 8.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = toCss(eyeColor);
    ctx.beginPath();
    ctx.arc(ex, 125, 4.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, 125, 2.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.2, 123.5, 1.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(30, 20, 15, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ex, 124.2, 8.8, 4.6, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  });

  // Nose bridge highlight & soft tip/nostril shadow
  ctx.fillStyle = 'rgba(255, 242, 230, 0.24)';
  ctx.fillRect(cx - 2.5, 124, 5, 22);
  ctx.fillStyle = 'rgba(65, 35, 20, 0.30)';
  ctx.beginPath();
  ctx.ellipse(cx, 149, 7.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Beard / stubble / mustache
  if (beardStyle === 'full') {
    ctx.fillStyle = toCss(hairColor, 0.88);
    ctx.beginPath();
    ctx.moveTo(cx - 52, 146);
    ctx.quadraticCurveTo(cx - 48, 202, cx, 208);
    ctx.quadraticCurveTo(cx + 48, 202, cx + 52, 146);
    ctx.quadraticCurveTo(cx + 28, 165, cx, 161);
    ctx.quadraticCurveTo(cx - 28, 165, cx - 52, 146);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, 159, 17, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (beardStyle === 'stubble') {
    ctx.fillStyle = toCss(hairColor, 0.25);
    ctx.beginPath();
    ctx.moveTo(cx - 50, 148);
    ctx.quadraticCurveTo(cx - 44, 198, cx, 202);
    ctx.quadraticCurveTo(cx + 44, 198, cx + 50, 148);
    ctx.quadraticCurveTo(cx + 24, 166, cx, 164);
    ctx.quadraticCurveTo(cx - 24, 166, cx - 50, 148);
    ctx.fill();
  } else if (beardStyle === 'mustache') {
    ctx.fillStyle = toCss(hairColor, 0.90);
    ctx.beginPath();
    ctx.ellipse(cx, 158, 16, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lips / mouth
  ctx.strokeStyle = 'rgba(135, 62, 56, 0.88)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 11, 167);
  ctx.quadraticCurveTo(cx, 171, cx + 11, 167);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHumanoid({
  jerseyHex = 0x1a56db,
  accentHex = 0xff6b00,
  trouserHex = 0x0f2d7a,
  skinHex = 0xc68652,
  hairHex = 0x1e1b18,
  eyeHex = 0x2b1d14,
  beardStyle = 'stubble',
  helmet = false,
  helmetHex = 0x0f2d7a,
  pads = false,
  padHex = 0xf1f5f9,
  hat = false,
  hatHex = 0xf8fafc,
  hasBat = false,
  gloves = false,
} = {}) {
  const root = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyHex, roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.6 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: trouserHex, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6 });
  const padMat = new THREE.MeshStandardMaterial({ color: padHex, roughness: 0.55 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });

  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), jerseyMat);
  torso.position.y = 0.30;
  torso.castShadow = true;
  hips.add(torso);

  // Team stripe accent on shoulders/chest
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.255), accentMat);
  stripe.position.y = 0.44;
  hips.add(stripe);

  // Head with realistic procedural face texture + sculpted nose & ears
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.74;
  hips.add(headGroup);

  const faceTex = createFaceTexture({ skinHex, hairHex, eyeHex, beardStyle });
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58 });
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 20, 16, -Math.PI / 2, Math.PI * 2),
    headMat,
  );
  head.castShadow = true;
  headGroup.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), skinMat);
  nose.scale.set(0.75, 1.35, 1.15);
  nose.position.set(0, -0.014, 0.141);
  headGroup.add(nose);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
    ear.scale.set(0.45, 1.0, 0.7);
    ear.position.set(side * 0.144, -0.005, 0.0);
    headGroup.add(ear);
  });

  let helmMat = null;
  if (helmet) {
    helmMat = new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.35, metalness: 0.25 });
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmMat,
    );
    helm.position.y = 0.015;
    headGroup.add(helm);
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.09, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 }),
    );
    grille.position.set(0, -0.05, 0.14);
    headGroup.add(grille);
  } else if (hat) {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.7 }),
    );
    brim.position.y = 0.08;
    headGroup.add(brim);
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.145, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.7 }),
    );
    crown.position.y = 0.14;
    headGroup.add(crown);
  } else {
    // 3D hair volume on top/back for players without helmet or hat
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.151, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 }),
    );
    hairCap.position.set(0, 0.012, -0.012);
    hairCap.rotation.x = -0.22;
    headGroup.add(hairCap);
  }

  // Arms
  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.27, 0.52, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.12), jerseyMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    pivot.add(upper);
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.30, 0.105), skinMat);
    fore.position.y = -0.44;
    fore.castShadow = true;
    pivot.add(fore);

    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(gloves ? 0.13 : 0.09, gloves ? 0.13 : 0.09, gloves ? 0.12 : 0.09),
      gloves ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }) : skinMat,
    );
    hand.position.y = -0.60;
    pivot.add(hand);

    hips.add(pivot);
    return pivot;
  };

  const armL = makeArm(1);
  const armR = makeArm(-1);

  // Legs
  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.12, 0.02, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.16), trouserMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    pivot.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.44, 0.145), pads ? padMat : trouserMat);
    shin.position.y = -0.64;
    shin.castShadow = true;
    pivot.add(shin);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.25), shoeMat);
    shoe.position.set(0, -0.89, 0.04);
    pivot.add(shoe);
    hips.add(pivot);
    return pivot;
  };

  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  // Optional cricket bat attached to right arm
  let batPivot = null;
  if (hasBat) {
    batPivot = new THREE.Group();
    batPivot.position.set(0, -0.58, 0.04);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }),
    );
    handle.position.y = -0.10;
    batPivot.add(handle);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.108, 0.56, 0.042),
      new THREE.MeshStandardMaterial({ color: 0xe3b978, roughness: 0.55 }),
    );
    blade.position.y = -0.50;
    blade.castShadow = true;
    batPivot.add(blade);
    armR.add(batPivot);
  }

  // Soft ground shadow disc for visual grounding
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  return {
    root,
    hips,
    torso,
    stripe,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    batPivot,
    jerseyMat,
    accentMat,
    trouserMat,
    helmMat,
  };
}

export class MatchPlayers {
  constructor(scene) {
    this.scene = scene;
    this.fieldersVisible = true;
    this.batsmanHand = 'R';
    this.bowlerHand = 'R';
    this.umpireSignal = 'none'; // none | out | four | six
    this.umpireTimer = 0;

    // Default: IND bowling (blue), AUS batting (gold)
    this.bowlingTeamCode = 'IND';
    this.battingTeamCode = 'AUS';

    this.bowler = createHumanoid({
      jerseyHex: TEAMS.IND.primaryHex,
      accentHex: TEAMS.IND.secondaryHex,
      trouserHex: TEAMS.IND.primaryHex,
      skinHex: 0xc2804e,
      hairHex: 0x181512,
      beardStyle: 'full',
    });
    this.bowler.root.position.set(0.5, 0, 18.0);
    this.bowler.root.rotation.y = Math.PI; // Facing -Z (toward batsman)
    this.scene.add(this.bowler.root);

    this.batsman = createHumanoid({
      jerseyHex: TEAMS.AUS.primaryHex,
      accentHex: TEAMS.AUS.secondaryHex,
      trouserHex: TEAMS.AUS.primaryHex,
      skinHex: 0xe2af88,
      hairHex: 0x4b3621,
      eyeHex: 0x2563eb,
      beardStyle: 'stubble',
      helmet: true,
      helmetHex: TEAMS.AUS.helmetHex,
      pads: true,
      padHex: TEAMS.AUS.padHex,
      hasBat: true,
      gloves: true,
    });
    this.batsman.root.position.set(0.28, 0, -8.7);
    this.batsman.root.rotation.y = 0.0; // Facing +Z (toward bowler)
    this.scene.add(this.batsman.root);

    this.keeper = createHumanoid({
      jerseyHex: TEAMS.IND.primaryHex,
      accentHex: TEAMS.IND.secondaryHex,
      trouserHex: TEAMS.IND.primaryHex,
      skinHex: 0xb97646,
      hairHex: 0x1c1917,
      beardStyle: 'stubble',
      pads: true,
      padHex: 0xf1f5f9,
      gloves: true,
    });
    this.keeper.root.position.set(0.0, 0, -13.5);
    this.keeper.root.rotation.y = 0.0;
    this.scene.add(this.keeper.root);

    this.umpire = createHumanoid({
      jerseyHex: 0xf8fafc,
      accentHex: 0x0f172a,
      trouserHex: 0x1e293b,
      skinHex: 0xd9a178,
      hairHex: 0x64748b,
      beardStyle: 'mustache',
      hat: true,
      hatHex: 0xffffff,
    });
    this.umpire.root.position.set(0.0, 0, 12.6);
    this.umpire.root.rotation.y = Math.PI;
    this.scene.add(this.umpire.root);

    const fielderLooks = [
      { skinHex: 0xc68652, hairHex: 0x181512, beardStyle: 'full' },
      { skinHex: 0xb57242, hairHex: 0x1c1917, beardStyle: 'stubble' },
      { skinHex: 0xd29466, hairHex: 0x292524, beardStyle: 'none' },
      { skinHex: 0x9c5d36, hairHex: 0x141210, beardStyle: 'full' },
      { skinHex: 0xc98a5b, hairHex: 0x1f1b18, beardStyle: 'mustache' },
      { skinHex: 0xba7949, hairHex: 0x181512, beardStyle: 'stubble' },
      { skinHex: 0xd79b6f, hairHex: 0x27201c, beardStyle: 'none' },
      { skinHex: 0xae6c3e, hairHex: 0x171412, beardStyle: 'full' },
      { skinHex: 0xc48252, hairHex: 0x1c1917, beardStyle: 'stubble' },
    ];

    this.fieldersGroup = new THREE.Group();
    this.fielders = FIELDER_SPOTS.map((spot, idx) => {
      const look = fielderLooks[idx % fielderLooks.length];
      const f = createHumanoid({
        jerseyHex: TEAMS.IND.primaryHex,
        accentHex: TEAMS.IND.secondaryHex,
        trouserHex: TEAMS.IND.primaryHex,
        ...look,
      });
      f.root.position.set(spot.x, 0, spot.z);
      f.root.lookAt(0, 0, -8.8);
      f.homePos = new THREE.Vector3(spot.x, 0, spot.z);
      this.fieldersGroup.add(f.root);
      return f;
    });
    this.scene.add(this.fieldersGroup);

    this.resetPoses();
  }

  setTeams(bowlingCode, battingCode) {
    this.bowlingTeamCode = bowlingCode;
    this.battingTeamCode = battingCode;
    const bowlT = TEAMS[bowlingCode] || TEAMS.IND;
    const batT = TEAMS[battingCode] || TEAMS.AUS;

    const applyKit = (p, t) => {
      p.jerseyMat.color.setHex(t.primaryHex);
      p.accentMat.color.setHex(t.secondaryHex);
      p.trouserMat.color.setHex(t.primaryHex);
      if (p.helmMat) p.helmMat.color.setHex(t.helmetHex);
    };
    applyKit(this.bowler, bowlT);
    applyKit(this.keeper, bowlT);
    this.fielders.forEach((f) => applyKit(f, bowlT));
    applyKit(this.batsman, batT);
  }

  setHands(bowlerHand = 'R', batsmanHand = 'R') {
    this.bowlerHand = bowlerHand;
    this.batsmanHand = batsmanHand;
    this.resetPoses();
  }

  setFieldersVisible(visible) {
    this.fieldersVisible = visible;
    this.fieldersGroup.visible = visible;
  }

  triggerUmpireSignal(signal, duration = 2.6) {
    this.umpireSignal = signal;
    this.umpireTimer = duration;
  }

  resetPoses() {
    const batSign = this.batsmanHand === 'L' ? -1 : 1;
    const bowlSign = this.bowlerHand === 'L' ? -1 : 1;

    // Bowler ready at run-up mark
    this.bowler.root.position.set(0.42 * bowlSign, 0, 18.0);
    this.bowler.hips.position.y = 0.94;
    this.bowler.hips.rotation.set(0, 0, 0);
    this.bowler.armL.rotation.set(0, 0, 0);
    this.bowler.armR.rotation.set(0, 0, 0);
    this.bowler.legL.rotation.set(0, 0, 0);
    this.bowler.legR.rotation.set(0, 0, 0);

    // Batsman batting stance (side-on facing off-side, head turned toward bowler)
    this.batsman.root.position.set(0.28 * batSign, 0, -8.7);
    this.batsman.root.rotation.y = batSign * 1.12;
    this.batsman.headGroup.rotation.y = -batSign * 0.85;
    this.batsman.hips.position.y = 0.86;
    this.batsman.hips.rotation.set(0.18, 0, 0);
    this.batsman.armR.rotation.set(-0.45, 0, 0);
    this.batsman.armL.rotation.set(-0.55, 0, 0);
    this.batsman.legL.rotation.set(-0.18, 0, 0);
    this.batsman.legR.rotation.set(0.15, 0, 0);
    if (this.batsman.batPivot) {
      this.batsman.batPivot.rotation.set(0.22, 0, 0);
    }

    // Keeper crouched behind stumps
    this.keeper.root.position.set(0.0, 0, -13.5);
    this.keeper.hips.position.y = 0.64;
    this.keeper.hips.rotation.set(0.32, 0, 0);
    this.keeper.legL.rotation.set(-0.75, 0, 0);
    this.keeper.legR.rotation.set(-0.75, 0, 0);
    this.keeper.armL.rotation.set(-0.9, 0, -0.2);
    this.keeper.armR.rotation.set(-0.9, 0, 0.2);

    // Fielders home
    this.fielders.forEach((f) => {
      f.root.position.copy(f.homePos);
      f.hips.position.y = 0.94;
      f.armL.rotation.set(0, 0, 0);
      f.armR.rotation.set(0, 0, 0);
      f.legL.rotation.set(0, 0, 0);
      f.legR.rotation.set(0, 0, 0);
    });

    // Umpire neutral
    this.umpireSignal = 'none';
    this.umpire.armL.rotation.set(0, 0, 0);
    this.umpire.armR.rotation.set(0, 0, 0);
  }

  /**
   * Animate the bowler run-up phase (progress 0 -> 1 before ball release).
   */
  updateRunUp(progress) {
    const bowlSign = this.bowlerHand === 'L' ? -1 : 1;
    const z = 18.0 - progress * 9.0; // Run from 18m down to popping crease at 9m
    this.bowler.root.position.set(0.42 * bowlSign, 0, z);

    const stride = progress * 16.0;
    this.bowler.legL.rotation.x = Math.sin(stride) * 0.72;
    this.bowler.legR.rotation.x = -Math.sin(stride) * 0.72;
    this.bowler.hips.position.y = 0.92 + Math.abs(Math.cos(stride)) * 0.08;

    // Bowling arm gather & windmill wheel in final 25% of run-up
    const bowlArm = this.bowlerHand === 'L' ? this.bowler.armL : this.bowler.armR;
    const leadArm = this.bowlerHand === 'L' ? this.bowler.armR : this.bowler.armL;
    if (progress > 0.72) {
      const k = (progress - 0.72) / 0.28;
      bowlArm.rotation.x = -k * Math.PI * 1.45;
      leadArm.rotation.x = -1.2 + k * 1.4;
      this.bowler.hips.rotation.x = k * 0.28;
    } else {
      this.bowler.armL.rotation.x = -Math.sin(stride) * 0.55;
      this.bowler.armR.rotation.x = Math.sin(stride) * 0.55;
    }
  }

  /**
   * Animate players during delivery flight and post-hit reaction.
   */
  updateDuringBall(simTime, delivery, ballPos, elapsed) {
    const bowlSign = this.bowlerHand === 'L' ? -1 : 1;
    const batSign = this.batsmanHand === 'L' ? -1 : 1;

    // Bowler follow-through after release
    const ft = Math.min(1, simTime / 0.65);
    this.bowler.root.position.set(0.42 * bowlSign, 0, 9.0 - ft * 2.2);
    const bowlArm = this.bowlerHand === 'L' ? this.bowler.armL : this.bowler.armR;
    bowlArm.rotation.x = -Math.PI * 1.45 - ft * 0.95;
    this.bowler.hips.rotation.x = 0.28 * (1 - ft * 0.5);
    this.bowler.legL.rotation.x = (1 - ft) * 0.45;
    this.bowler.legR.rotation.x = -(1 - ft) * 0.35;

    // Batsman shot swing timed to ball reaching crease (~batHitTime / padImpactTime / stumpHitTime)
    const impactTime = delivery.batHitTime ?? delivery.padImpactTime ?? delivery.stumpHitTime ?? 0.52;
    const dtToHit = simTime - impactTime;
    const shot = delivery.resolvedShot || 'defend';

    if (dtToHit > -0.22 && dtToHit < 0.45) {
      const k = Math.max(0, Math.min(1, (dtToHit + 0.22) / 0.34));
      const swing = Math.sin(k * Math.PI);
      if (shot === 'drive' || shot === 'loft') {
        const loftBoost = shot === 'loft' ? 1.52 : 1.25;
        this.batsman.armR.rotation.x = -0.45 - swing * loftBoost;
        this.batsman.armL.rotation.x = -0.55 - swing * (loftBoost - 0.1);
        this.batsman.hips.rotation.y = batSign * swing * 0.42;
        this.batsman.legL.rotation.x = -0.25 - swing * 0.38;
      } else if (shot === 'pull') {
        this.batsman.hips.rotation.y = -batSign * swing * 1.05;
        this.batsman.armR.rotation.z = batSign * swing * 0.9;
        this.batsman.armR.rotation.x = -0.9 - swing * 0.5;
        this.batsman.armL.rotation.x = -0.9 - swing * 0.5;
      } else if (shot === 'defend') {
        this.batsman.armR.rotation.x = -0.45 - swing * 0.55;
        this.batsman.armL.rotation.x = -0.55 - swing * 0.48;
      } else {
        // Miss / LBW pad appeal lunge
        this.batsman.armR.rotation.x = -0.45 - swing * 0.42;
        if (delivery.padImpact && dtToHit >= 0) {
          this.batsman.hips.position.y = 0.80 + Math.sin(Math.min(1, dtToHit * 6) * Math.PI) * 0.06;
        }
      }
    }

    // Keeper tracks ball horizontally and pops up on catch
    if (ballPos) {
      const targetKx = THREE.MathUtils.clamp(ballPos[0], -1.6, 1.6);
      this.keeper.root.position.x = THREE.MathUtils.lerp(this.keeper.root.position.x, targetKx, 0.14);
      if (simTime > impactTime && !delivery.batHit && !delivery.stumpHit) {
        this.keeper.hips.position.y = THREE.MathUtils.lerp(this.keeper.hips.position.y, 0.88, 0.18);
      }
    }

    // Pick the single nearest fielder to chase a hit ball (never all 9 at once!)
    if (this.fieldersVisible && delivery.batHit && ballPos) {
      let activeIdx = -1;
      if (delivery.caught && delivery.caughtByFielderIdx >= 0) {
        activeIdx = delivery.caughtByFielderIdx;
      } else {
        if (delivery._chaserIdx === undefined) {
          // Find the one fielder whose home position is closest to the ball's post-bat path
          let bestIdx = 0;
          let bestDist = Infinity;
          const postFrames = delivery.frames.filter((fr) => fr.t >= (delivery.batHitTime || 0));
          this.fielders.forEach((f, idx) => {
            for (let k = 0; k < postFrames.length; k += 2) {
              const p = postFrames[k].pos;
              const d = Math.hypot(p[0] - f.homePos.x, p[2] - f.homePos.z);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = idx;
              }
            }
          });
          delivery._chaserIdx = bestIdx;
        }
        activeIdx = delivery._chaserIdx;
      }

      this.fielders.forEach((f, idx) => {
        // Every other fielder stays at their fielding spot and just watches the ball
        if (idx !== activeIdx) {
          f.root.lookAt(ballPos[0], 0, ballPos[2]);
          f.legL.rotation.x = 0;
          f.legR.rotation.x = 0;
          f.armL.rotation.x = 0;
          f.armR.rotation.x = 0;
          f.hips.position.y = 0.94;
          return;
        }

        // The single catching fielder sprints straight to the catch point and leaps!
        if (delivery.caught && delivery.catchPoint && delivery.catchTime) {
          const hitT = delivery.batHitTime || 0.4;
          const p = THREE.MathUtils.clamp((simTime - hitT) / Math.max(0.2, delivery.catchTime - hitT), 0, 1);
          const cx = THREE.MathUtils.lerp(f.homePos.x, delivery.catchPoint[0], p);
          const cz = THREE.MathUtils.lerp(f.homePos.z, delivery.catchPoint[2], p);
          f.root.position.set(cx, 0, cz);
          f.root.lookAt(delivery.catchPoint[0], 0, delivery.catchPoint[2]);

          if (p < 0.92) {
            f.legL.rotation.x = Math.sin(elapsed * 16) * 0.7;
            f.legR.rotation.x = -Math.sin(elapsed * 16) * 0.7;
            f.armL.rotation.x = -2.2 * p;
            f.armR.rotation.x = -2.2 * p;
            f.hips.position.y = 0.94 + Math.abs(Math.cos(elapsed * 16)) * 0.09;
          } else {
            const celebrate = Math.max(0, Math.min(1, (simTime - delivery.catchTime) * 4));
            f.hips.position.y = 0.94 + Math.sin(Math.min(1, p) * Math.PI) * 0.32 + Math.sin(elapsed * 12) * 0.08 * celebrate;
            f.armL.rotation.x = -Math.PI + 0.15;
            f.armR.rotation.x = -Math.PI + 0.15;
            f.armL.rotation.z = 0.22;
            f.armR.rotation.z = -0.22;
            f.legL.rotation.x = 0.1;
            f.legR.rotation.x = -0.1;
          }
          return;
        }

        // Single chasing fielder runs only after the ball leaves the bat
        if (simTime >= (delivery.batHitTime || 0)) {
          const dx = ballPos[0] - f.root.position.x;
          const dz = ballPos[2] - f.root.position.z;
          const dist = Math.hypot(dx, dz);
          f.root.lookAt(ballPos[0], 0, ballPos[2]);
          if (dist > 1.2) {
            const speed = 0.14;
            f.root.position.x += (dx / dist) * speed;
            f.root.position.z += (dz / dist) * speed;
            f.legL.rotation.x = Math.sin(elapsed * 15) * 0.65;
            f.legR.rotation.x = -Math.sin(elapsed * 15) * 0.65;
            f.armL.rotation.x = -Math.sin(elapsed * 15) * 0.55;
            f.armR.rotation.x = Math.sin(elapsed * 15) * 0.55;
          } else {
            f.legL.rotation.x = 0;
            f.legR.rotation.x = 0;
          }
        }
      });
    }

    this._updateUmpire(elapsed);
  }

  updateIdle(elapsed) {
    // Subtle breathing / ready stance motion
    this.batsman.hips.position.y = 0.86 + Math.sin(elapsed * 3.0) * 0.015;
    this.keeper.hips.position.y = 0.64 + Math.sin(elapsed * 3.4) * 0.018;
    this._updateUmpire(elapsed);
  }

  _updateUmpire(elapsed) {
    if (this.umpireSignal === 'out') {
      // Classic raised index finger / right arm up!
      this.umpire.armR.rotation.x = -Math.PI + 0.08;
      this.umpire.armR.rotation.z = -0.05;
      this.umpire.armL.rotation.set(0, 0, 0);
    } else if (this.umpireSignal === 'six') {
      // Both arms raised high!
      this.umpire.armL.rotation.x = -Math.PI + 0.1;
      this.umpire.armR.rotation.x = -Math.PI + 0.1;
      this.umpire.armL.rotation.z = 0.12;
      this.umpire.armR.rotation.z = -0.12;
    } else if (this.umpireSignal === 'four') {
      // Right arm waving horizontally
      this.umpire.armR.rotation.z = -Math.PI / 2;
      this.umpire.armR.rotation.x = Math.sin(elapsed * 10) * 0.45;
      this.umpire.armL.rotation.set(0, 0, 0);
    } else {
      this.umpire.armL.rotation.set(0, 0, 0);
      this.umpire.armR.rotation.set(0, 0, 0);
    }
  }
}
