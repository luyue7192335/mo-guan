// 点作品飞过去：算出"站在画正前方"的镜头位置，平滑飞过去；显示作品信息卡。

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { artworkPose } from '../scene/wallMath.js';

// 镜头应该停在哪：画中心正前方，高度与画中心齐平，正对着画。
// 距离按画的大小和视野角度算，保证整幅画（加一点留白）刚好进入画面。
export function computeFocusPose(artwork, wall, camera) {
  const { position: center, facing } = artworkPose(artwork, wall);
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const fitHeight = (artwork.height * CONFIG.focusMargin) / 2 / Math.tan(halfFov);
  const fitWidth = (artwork.width * CONFIG.focusMargin) / 2 / (Math.tan(halfFov) * camera.aspect);
  const distance = Math.max(fitHeight, fitWidth, CONFIG.focusMinDistance);

  // 镜头比画中心低一点、视线保持水平 → 画在屏幕上偏上一点，给底部的信息卡让位
  const visibleHeight = 2 * distance * Math.tan(halfFov);
  const lift = visibleHeight * 0.08;
  const position = center.clone().addScaledVector(facing, distance);
  position.y -= lift;
  const lookAt = center.clone();
  lookAt.y -= lift;
  const quaternion = lookQuaternion(position, lookAt);
  return { position, quaternion };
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

// —— 作品信息卡 ——
const card = document.getElementById('info-card');
const cardTitle = document.getElementById('info-title');
const cardNote = document.getElementById('info-note');

export function showInfoCard(artwork) {
  cardTitle.textContent = artwork.title || '无题';
  cardNote.textContent = artwork.note || '';
  card.classList.remove('hidden');
}

export function hideInfoCard() {
  card.classList.add('hidden');
}
