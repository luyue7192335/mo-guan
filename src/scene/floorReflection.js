// ============================================================
//  floorReflection.js —— 磨砂地面上的倒影
//
//  原理（分三步）：
//  1. 用 Three.js 自带的 Reflector：每一帧在地面"下方"放一台镜像相机，
//     把整个场景倒过来拍一张照片
//  2. 把这张照片铺在地面上方 2 毫米的一层透明薄片上，
//     采样时故意在周围取很多点平均一下 → 变糊，就是"磨砂"
//  3. 这层薄片用"叠加"方式画：只会让地面变亮，不会盖住地面本身的颜色和灯光
//
//  所有地面都在 y = 0，所以整个展厅只需要拍一张倒影照片。
//  地面用 stencil 做了记号（见 materials.js），倒影只画在地面上。
// ============================================================

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { CONFIG } from '../config.js';

const FloorReflectionShader = {
  name: 'FloorReflectionShader',
  uniforms: {
    color: { value: null },        // Reflector 会填
    tDiffuse: { value: null },     // Reflector 会填：倒影照片
    textureMatrix: { value: null },// Reflector 会填
    strength: { value: 0.35 },     // 倒影亮度
    blur: { value: 6 },            // 糊的程度（像素）
    texelSize: { value: new THREE.Vector2() },
  },

  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float strength;
    uniform float blur;
    uniform vec2 texelSize;
    varying vec4 vUv;
    varying vec3 vWorldPos;

    void main() {
      vec2 uv = vUv.xy / vUv.w;

      // 磨砂：在周围两圈各取 8 个点，加上中心点，求平均
      // （第三个参数让显卡取更模糊的一层贴图，越大越糊）
      vec3 sum = texture2D(tDiffuse, uv, 1.5).rgb;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;           // 每 45° 一个点
        vec2 dir = vec2(cos(a), sin(a)) * texelSize * blur;
        sum += texture2D(tDiffuse, uv + dir, 2.5).rgb;
        sum += texture2D(tDiffuse, uv + dir * 0.45 + dir.yx * 0.3, 2.0).rgb;
      }
      vec3 reflection = sum / 17.0;

      // 越斜着看，倒影越明显（真实地面也是这样：低头看几乎没倒影，远处很亮）
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float fresnel = 0.2 + 0.8 * pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 3.0);

      gl_FragColor = vec4(reflection * color * strength * fresnel, 1.0);
      #include <colorspace_fragment>
    }
  `,
};

// 生成一层盖住所有地面的倒影薄片；没有地面或关掉倒影时返回 null
export function createFloorReflection(floors) {
  if (!floors.length || CONFIG.floorReflection <= 0) return null;

  // 所有地面的范围
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const f of floors) {
    minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x + f.width);
    minZ = Math.min(minZ, f.z); maxZ = Math.max(maxZ, f.z + f.depth);
  }

  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  const w = Math.round(window.innerWidth * pixelRatio * CONFIG.floorReflectionQuality);
  const h = Math.round(window.innerHeight * pixelRatio * CONFIG.floorReflectionQuality);

  const reflector = new Reflector(new THREE.PlaneGeometry(maxX - minX, maxZ - minZ), {
    textureWidth: w,
    textureHeight: h,
    color: '#ffffff',
    clipBias: 0.003,
    shader: FloorReflectionShader,
  });
  // Reflector 以自身的"正面"为镜面，所以要转平放（不能直接转几何体）
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set((minX + maxX) / 2, 0.002, (minZ + maxZ) / 2);

  // 倒影照片生成多层"缩小版"，着色器里取缩小版就能便宜地变糊
  const target = reflector.getRenderTarget();
  target.texture.generateMipmaps = true;
  target.texture.minFilter = THREE.LinearMipmapLinearFilter;

  const material = reflector.material;
  material.uniforms.strength.value = CONFIG.floorReflection;
  material.uniforms.blur.value = CONFIG.floorReflectionBlur;
  material.uniforms.texelSize.value.set(1 / w, 1 / h);
  material.transparent = true;
  material.blending = THREE.AdditiveBlending; // 叠加：只加亮
  material.depthWrite = false;
  // 只画在地面做了记号的地方
  material.stencilWrite = true;
  material.stencilRef = 1;
  material.stencilFunc = THREE.EqualStencilFunc;

  reflector.userData.ignorePick = true; // 不挡鼠标点画
  return reflector;
}
