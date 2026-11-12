// 第一人称：在展厅里走。
//   WASD / 方向键 —— 前后左右走（Shift 走快一点）
//   按住右键拖动   —— 转头看四周
// 不穿墙交给 collision.js。

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { resolveCollisions } from './collision.js';

export class WalkControls {
  constructor() {
    this.position = { x: 0, z: 0 }; // 脚下的位置（平面）
    this.yaw = 0;                   // 水平朝向：0 = 面向北（-z）
    this.pitch = 0;                 // 抬头/低头
  }

  rotate(dx, dy) {
    this.yaw -= dx * CONFIG.lookSensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * CONFIG.lookSensitivity, -1.3, 1.3);
  }

  // move：{ forward, right } 各为 -1 / 0 / 1
  update(dt, move, fast, walls) {
    let { forward, right } = move;
    const len = Math.hypot(forward, right);
    if (len > 0) {
      forward /= len; // 斜着走不会更快
      right /= len;
      const speed = CONFIG.walkSpeed * (fast ? CONFIG.runMultiplier : 1);
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      this.position.x += (fx * forward + rx * right) * speed * dt;
      this.position.z += (fz * forward + rz * right) * speed * dt;
    }
    resolveCollisions(this.position, walls, CONFIG.bodyRadius);
  }

  // 从当前镜头"落地"：取镜头的水平位置和朝向，视线放平
  setFromCamera(camera) {
    this.position.x = camera.position.x;
    this.position.z = camera.position.z;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = 0;
  }

  getPose() {
    const position = new THREE.Vector3(this.position.x, CONFIG.eyeHeight, this.position.z);
    const quaternion = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'),
    );
    return { position, quaternion };
  }

  apply(camera) {
    const pose = this.getPose();
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
  }
}
