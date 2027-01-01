import * as THREE from 'three';
import { shared } from '../assets/materials';

const C = (h: number) => new THREE.Color(h);

/** Grass that bends to wind, paws and attack markers. Used by every region. */
export function grassMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uHero: shared.uHero, uPress: shared.uPress, uAsh: shared.uAsh });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTip; varying float vTip; uniform float uTime; uniform vec3 uHero; uniform vec4 uPress[6];')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vTip = aTip;
        vec3 o = instanceMatrix[3].xyz;
        float gust = sin(o.x * 0.22 + o.z * 0.16 + uTime * 1.5) * 0.5 + 0.5;
        transformed.x += aTip * (sin(uTime * 2.6 + o.x * 1.7 + o.z) * 0.035 + gust * 0.13); transformed.z += aTip * gust * 0.06;
        vec2 away = o.xz - uHero.xz; float near = 1.0 - smoothstep(0.2, 1.05, length(away));
        transformed.xz += aTip * near * normalize(away + 0.001) * 0.32; transformed.y *= 1.0 - near * 0.55;
        float press = 0.0;
        for (int i = 0; i < 6; i++) press = max(press, uPress[i].w * (1.0 - smoothstep(uPress[i].z, uPress[i].z + 0.5, distance(o.xz, uPress[i].xy))));
        transformed.y *= 1.0 - press * 0.92;
        transformed *= 1.0 - smoothstep(46.0, 60.0, distance(o, cameraPosition));
        transformed *= smoothstep(1.0, 3.2, distance(o, cameraPosition));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip; uniform float uAsh;')
      // Light both faces the same, so blades never flicker dark.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(1.12, 1.75, vTip); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.335, 0.345) * mix(0.7, 1.25, vTip), uAsh * 0.62);');
  };
  return mat;
}

export function makeSky(sunDir: THREE.Vector3): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: C(0) }, uMid: { value: C(0) }, uLow: { value: C(0) }, uSun: { value: sunDir }, uTime: shared.uTime, uMood: { value: 0 }, uEve: { value: 0 }, uCloud: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uTop, uMid, uLow, uSun, uCloud; uniform float uTime, uMood, uEve;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ return n(p)*0.55 + n(p*2.1+3.0)*0.28 + n(p*4.3+7.0)*0.17; }
        void main(){
          vec3 d = normalize(vD); float y = d.y;
          vec3 c = mix(uLow, uMid, smoothstep(-0.02, 0.24, y)); c = mix(c, uTop, smoothstep(0.18, 0.8, y));
          float s = max(0.0, dot(d, uSun)); c += mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.66, 0.36), uEve) * (pow(s, 22.0) * 0.22 + uEve * pow(s, 300.0) * 0.35 + smoothstep(mix(0.9976, 0.99862, uEve), mix(0.9982, 0.9992, uEve), s) * mix(1.6, 0.9, uEve));
          if (y > 0.02) {
            vec2 u = d.xz / (y + 0.28) * 1.25 + vec2(uTime * 0.006, 0.0);
            float f = fbm(u * 1.6), a = smoothstep(0.52, 0.565, f) * smoothstep(0.03, 0.22, y);
            float lit = smoothstep(0.02, 0.07, f - fbm(u * 1.6 + uSun.xz * 0.12));
            c = mix(c, mix(mix(uMid, vec3(1.0), 0.45), vec3(1.0, 0.985, 0.95), 0.35 + 0.65 * lit) * uCloud, a * 0.9);
          }
          float star = step(0.9965, h(floor(d.xz / (abs(y) + 0.3) * 90.0))) * smoothstep(0.35, 0.7, y) * (1.0 - uMood);
          c += star * 0.6 * (0.6 + 0.4 * sin(uTime * 3.0 + d.x * 90.0));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), m);
    mesh.frustumCulled = false; mesh.renderOrder = -10;
    return mesh;
  }
