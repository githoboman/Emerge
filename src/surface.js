// One material for every character. A per-vertex surface code picks the finish, and the detail (pores,
// weave, scratches, strands) is computed from the surface position, so there are still no image files.
import * as THREE from 'three';

export const SURF = { plain: 0, fur: 1, wet: 2, cloth: 3, leather: 4, metal: 5, chitin: 6, skin: 7, eye: 8, paint: 9, feather: 10, spore: 11, gloss: 12 };
export const SHELLS = { value: 8 };
const sky = { uSky: { value: new THREE.Color('#bfe0ff') }, uGround: { value: new THREE.Color('#6b5a3c') } };
export function setReflections(top, ground) { sky.uSky.value.set(top); sky.uGround.value.set(ground); }

// One small block of random values, sampled smoothly. Looking noise up instead of computing it keeps the
// shader short: phones and Windows drivers take many seconds to compile the computed version.
const NOISE = (() => { const n = 32, d = new Uint8Array(n * n * n * 4); let h = 7; for (let i = 0; i < d.length; i++) { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; d[i] = (h ^ (h >>> 13)) >>> 8 & 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t; })();

const VERT_HEAD = `attribute float surf; attribute float fur; varying float vSurf; varying vec3 vLP; varying float vSh; varying float vFur;
#include <common>`;
const FRAG_HEAD = `varying float vSurf; varying vec3 vLP; varying float vSh; varying float vFur; uniform vec3 uSky; uniform vec3 uGround; uniform mediump sampler3D uNoise;
vec4 vn(vec3 p){ return textureLod(uNoise, (p + .5) / 32., 0.); }
#include <common>`;
// sets: diffuseColor, sRough, sMetal, sH (relief in metres), sRefl (mirror strength), sRim, sIri (iridescence)
const FRAG_SURF = `#include <color_fragment>
float sRough = .62, sMetal = 0., sH = 0., sRefl = 0., sRim = 0., sIri = 0.;
{ int S = int(vSurf + .5); vec3 p = vLP * 100.; float far = clamp(1. - length(fwidth(p)) * .9, 0., 1.);
  vec4 A = vn(p * .18); float big = A.r, mid = vn(p * .7).r; vec3 k = vec3(1.);
  k = S == 1 || S == 10 ? vec3(2.2, .5, 1.1) : S == 2 ? vec3(3.2) : S == 4 ? vec3(1.5) : S == 5 ? vec3(8., .5, 8.) : S == 6 ? vec3(1.5) : S == 7 ? vec3(4.2) : S == 9 ? vec3(1.1) : S == 11 ? vec3(2.4) : k;
  float n = vn(p * k).g, patch_ = vn(p * .42 + 7.).b; vec3 c = diffuseColor.rgb;
  if (S == 1 || S == 10) { c *= .86 + .26 * big + .24 * (n - .5) * far; sH = n * .0016 * far; sRough = .95; sRim = .3;
    if (S == 10) { float r = fract(p.y * .36 + sin(p.x * .9) * .3); c *= mix(1., .72 + .36 * r, .75 * far); sH += r * .002 * far; } }
  else if (S == 2) { c *= .86 + .22 * big; c = mix(c, c * (c * .8 + .18), smoothstep(.62, .72, patch_) * .75); sH = n * .0009 * far; sRough = .24 + .14 * mid; sRefl = .5; sRim = .16; }
  else if (S == 3) { float w = (sin(p.x * 9.) * .5 + .5) * (sin(p.y * 9.) * .5 + .5); c *= .84 + .16 * big + .18 * (w - .4) * far; sH = w * .0007 * far + mid * .0016; sRough = .93; sRim = .12; }
  else if (S == 4) { float q = abs(n - .5) * 2.; c *= .72 + .3 * big + .16 * smoothstep(.1, .5, q) * far; sH = smoothstep(0., .35, q) * .0012 * far; sRough = .46 + .2 * mid; sRefl = .12; }
  else if (S == 5) { c *= .82 + .22 * mid; sRough = .3 + .22 * mid - .1 * smoothstep(.72, .9, n) * far; sMetal = .8; sRefl = .75; }
  else if (S == 6) { c *= .8 + .25 * big; sH = -smoothstep(.55, .85, n) * .0005 * far; sRough = .2 + .1 * mid; sMetal = .35; sRefl = .85; sIri = 1.; }
  else if (S == 7) { c *= .93 + .1 * big; c = mix(c, c * vec3(1.08, .78, .7), smoothstep(.5, .85, A.g) * .45); sH = n * .0007 * far; sRough = .55; sRefl = .08; sRim = .18; }
  else if (S == 8) { sRough = .05; sRefl = 1.; }
  else if (S == 9) { float chip = smoothstep(.8, .86, n); c = mix(c * (.92 + .1 * big), vec3(.2, .2, .22), chip * .75); sRough = mix(.26, .6, chip) + .1 * mid; sRefl = .55; sMetal = .1; }
  else if (S == 11) { c *= .84 + .2 * big + .1 * (n - .5) * far; sH = n * .0016 * far; sRough = .88; sRim = .2; }
  else if (S == 12) { c *= .88 + .2 * big; sRough = .3 + .12 * mid; sRefl = .45; sRim = .12; }
  diffuseColor.rgb = c;
}`;
const FRAG_STRAND = `#include <color_fragment>
{ vec3 q = vLP + .004 * vn(vLP * 70.).rgb; // tilt and warp the lattice so strands never line up in rows
  q = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6) * q; vec3 c = q * mix(210., 130., clamp(vFur * 26. - .4, 0., 1.)), id = floor(c); vec4 h = texelFetch(uNoise, ivec3(mod(id, 32.)), 0);
  float tall = .35 + .65 * h.r, w = length(fract(c) - .5 - .35 * (h.gba - .5));
  if (tall < vSh || w > .66 * (1. - .75 * vSh / tall) || vFur < .003) discard;
  diffuseColor.rgb *= (.86 + .26 * vn(vLP * 18.).r) * (.5 + .72 * vSh) * (.8 + .4 * fract(h.r * 7.3 + h.g)); }`;
const FRAG_FURRIM = `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uSky * .3 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.5);`;
const FRAG_NORMAL = `#include <normal_fragment_maps>
{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1) * faceDirection;
  vec3 g = sign(det) * (dFdx(sH) * r1 + dFdy(sH) * r2); float lim = abs(det); normal = normalize(lim * normal - clamp(g, -lim * 1.2, lim * 1.2)); }`;
// a soft two-tone sky as the reflection: no environment texture needed, and it matches the map's light
const FRAG_GLOSS = `#include <emissivemap_fragment>
{ vec3 V = normalize(vViewPosition), R = inverseTransformDirection(reflect(-V, normal), viewMatrix); float nv = clamp(dot(normal, V), 0., 1.), fr = pow(1. - nv, 4.);
  vec3 env = mix(uGround, uSky, smoothstep(-.25, .35, R.y)) * (.55 + .9 * smoothstep(.55, .95, R.y));
  vec3 f0 = mix(vec3(.05), diffuseColor.rgb, sMetal);
  if (sIri > 0.) { vec3 ir = .5 + .5 * cos(6.283 * (nv * .9 + vec3(.0, .28, .6)) + 1.2); f0 = mix(f0, ir * .4, .3); }
  totalEmissiveRadiance += env * (f0 + (1. - f0) * fr) * sRefl * (1. - sRough) + diffuseColor.rgb * uSky * sRim * pow(1. - nv, 2.5); }`;

function build(strands) {
  const m = strands ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sky, { uShells: SHELLS, uNoise: { value: NOISE } });
    s.vertexShader = s.vertexShader.replace('#include <common>', (strands ? 'uniform float uShells;\n' : '') + VERT_HEAD)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSurf = surf; vLP = position; vFur = fur; vSh = 0.;` + (strands ? `\nvSh = (float(gl_InstanceID) + 1.) / uShells; { float l = fur * vSh; transformed += normalize(objectNormal + vec3(0., -.42, .34) * vSh) * l; }` : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_HEAD).replace('#include <color_fragment>', strands ? FRAG_STRAND : FRAG_SURF);
    if (strands) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', FRAG_FURRIM);
    else s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL).replace('#include <emissivemap_fragment>', FRAG_GLOSS);
  };
  m.customProgramCacheKey = () => 'char' + strands; return m;
}
export const CHAR_MAT = build(false);
export const FUR_MAT = build(true);

// the same surface drawn a few times, each copy a little further out and with fewer strands left
export function strandMesh(body, hair) {
  const g = new THREE.InstancedBufferGeometry();
  for (const k in body.geometry.attributes) g.setAttribute(k, body.geometry.attributes[k]);
  g.setIndex(hair); g.boundingSphere = null; g.computeBoundingSphere(); g.instanceCount = SHELLS.value;
  const m = new THREE.Mesh(g, FUR_MAT); m.receiveShadow = false; m.castShadow = false; m.userData.strands = true; return m;
}
