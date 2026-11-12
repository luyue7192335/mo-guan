// 点作品飞过去：算出"站在画正前方"的镜头位置，平滑飞过去。
// （作品信息面板在 ui/shell.js 里）

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { artworkPose } from '../scene/wallMath.js';

// 镜头应该停在哪：画的正前方，视线水平、正对着画。
// insets：屏幕四边被界面挡住多少像素 { top, right, bottom, left }。
// 画会被放进"没被挡住的那块区域"的正中间，大小刚好塞进去（加 focusMargin 的留白）。
export function computeFocusPose(artwork, wall, camera, insets) {
  const { position: center, facing } = artworkPose(artwork, wall);
  const W = window.innerWidth;
  const H = window.innerHeight;
  const freeW = Math.max(W - insets.left - insets.right, W * 0.2);
  const freeH = Math.max(H - insets.top - insets.bottom, H * 0.2);

  // 1. 距离：画要塞进空出来的那块区域
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tanH = tanV * camera.aspect;
  const fitHeight = (artwork.height * CONFIG.focusMargin) / 2 / (tanV * (freeH / H));
  const fitWidth = (artwork.width * CONFIG.focusMargin) / 2 / (tanH * (freeW / W));
  const distance = Math.max(fitHeight, fitWidth, CONFIG.focusMinDistance);

  // 2. 平移：空区域的中心离屏幕中心偏了多少像素，镜头就往反方向挪多少
  const offsetX = insets.left + freeW / 2 - W / 2; // 正数 = 空区域偏右
  const offsetY = insets.top + freeH / 2 - H / 2;  // 正数 = 空区域偏下
  const metersPerPixel = (2 * distance * tanV) / H;
  const right = new THREE.Vector3(facing.z, 0, -facing.x); // 站在画前时，自己的右手方向

  const position = center.clone()
    .addScaledVector(facing, distance)
    .addScaledVector(right, -offsetX * metersPerPixel);
  position.y += offsetY * metersPerPixel;

  // 视线保持水平、正对墙面（不斜着看）
  const lookAt = position.clone().sub(facing);
  return { position, quaternion: lookQuaternion(position, lookAt) };
}

// 从 from 看向 to 的朝向（四元数）
export function lookQuaternion(from, to) {
  const m = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

// 一段镜头飞行：从当前位置/朝向，在 duration 秒内飞到目标。先快后慢。
export class CameraFlight {
  constructor(camera, target, duration, onDone) {
    this.camera = camera;
    this.fromPos = camera.position.clone();
    this.fromQuat = camera.quaternion.clone();
    this.toPos = target.position.clone();
    this.toQuat = target.quaternion.clone();
    this.duration = Math.max(duration, 0.001);
    this.elapsed = 0;
    this.onDone = onDone;
    this.done = false;
  }

  update(dt) {
    if (this.done) return;
    this.elapsed += dt;
    const t = Math.min(this.elapsed / this.duration, 1);
    const e = 1 - Math.pow(1 - t, 3); // easeOutCubic：先快后慢
    this.camera.position.lerpVectors(this.fromPos, this.toPos, e);
    this.camera.quaternion.slerpQuaternions(this.fromQuat, this.toQuat, e);
    if (t >= 1) {
      this.done = true;
      this.onDone?.();
    }
  }
}
