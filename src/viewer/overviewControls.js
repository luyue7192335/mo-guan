// 俯瞰视角：像模拟经营游戏那样，从斜上方看着一个"注视点"。
//   WASD / 方向键 —— 平移注视点
//   按住右键拖动   —— 绕注视点旋转
//   滚轮           —— 拉近 / 拉远

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { lookQuaternion } from './focus.js';

const DEG = Math.PI / 180;

export class OverviewControls {
  constructor() {
    this.target = { x: 0, z: 0 }; // 注视点（地面上）
    this.yaw = 0;                 // 水平方向角：0 = 从南往北看
    this.pitch = 50 * DEG;        // 仰角：越大越接近正上方
    this.distance = 15;           // 镜头离注视点多远
  }

  // 让整个展厅都进入画面
  frame(bounds) {
    this.target.x = (bounds.minX + bounds.maxX) / 2;
    this.target.z = (bounds.minZ + bounds.maxZ) / 2;
    // 窗口窄的时候（比如竖屏），左右方向更容易装不下，要退得更远
    const aspect = Math.min(window.innerWidth / window.innerHeight, 1.6);
    const width = bounds.maxX - bounds.minX;
    const depth = bounds.maxZ - bounds.minZ;
    const size = Math.max(width, depth, (width / aspect) * 1.1);
    this.distance = THREE.MathUtils.clamp(size * 1.35, CONFIG.overviewMinDistance, CONFIG.overviewMaxDistance);
  }

  rotate(dx, dy) {
    this.yaw -= dx * CONFIG.lookSensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + dy * CONFIG.lookSensitivity,
      CONFIG.overviewMinPitch * DEG,
      CONFIG.overviewMaxPitch * DEG,
    );
  }

  zoom(wheelDelta) {
    this.distance = THREE.MathUtils.clamp(
      this.distance * Math.exp(wheelDelta * CONFIG.zoomSensitivity),
      CONFIG.overviewMinDistance,
      CONFIG.overviewMaxDistance,
    );
  }

  // 用鼠标拖动平移：dx、dy 是鼠标移动了多少像素，metersPerPixel 是一个像素等于地上多少米
  // 效果是"抓住地面拖着走"：鼠标往右拖，展厅往右动
  pan(dx, dy, metersPerPixel) {
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    // 斜着看时，屏幕上下方向对应地面上更长的距离
    const depthScale = 1 / Math.max(Math.sin(this.pitch), 0.3);
    this.target.x += -rx * dx * metersPerPixel + fx * dy * metersPerPixel * depthScale;
    this.target.z += -rz * dx * metersPerPixel + fz * dy * metersPerPixel * depthScale;
  }

  // 复制另一个俯瞰相机的参数（建筑 ↔ 展览切换时，视角接得上）
  copyFrom(other) {
    this.target.x = other.target.x;
    this.target.z = other.target.z;
    this.yaw = other.yaw;
    this.pitch = other.pitch;
    this.distance = other.distance;
  }

  // move：{ forward, right } 各为 -1 / 0 / 1
  update(dt, move, fast) {
    // 拉得越远，平移越快，手感才一致
    const speed = CONFIG.overviewPanSpeed * (this.distance / 15) * (fast ? CONFIG.runMultiplier : 1);
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    this.target.x += (fx * move.forward + rx * move.right) * speed * dt;
    this.target.z += (fz * move.forward + rz * move.right) * speed * dt;
  }

  // 根据当前参数算出镜头位置与朝向
  getPose() {
    const flat = Math.cos(this.pitch) * this.distance;
    const position = new THREE.Vector3(
      this.target.x + Math.sin(this.yaw) * flat,
      Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * flat,
    );
    const lookAt = new THREE.Vector3(this.target.x, 0, this.target.z);
    return { position, quaternion: lookQuaternion(position, lookAt) };
  }

  apply(camera) {
    const pose = this.getPose();
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
  }
}
