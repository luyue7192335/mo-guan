// ============================================================
//  editor/buildCamera.js —— 建筑模式的相机
//  两种看法：
//    透视（persp）：斜上方看，和展览模式的俯瞰一样，可以转
//    平面图（plan）：正上方往下看、没有近大远小，北朝上，最适合画墙
//  平面图用的是另一台"正交相机"（OrthographicCamera）：远近一样大，像图纸。
// ============================================================

import * as THREE from 'three';
import { OverviewControls } from '../viewer/overviewControls.js';

export class BuildCamera {
  constructor(perspCamera, orthoCamera) {
    this.persp = perspCamera;
    this.ortho = orthoCamera;
    this.orbit = new OverviewControls(); // 透视时的参数；平面图也借用它的 target 和 distance
    this.view = 'persp';
  }

  // 当前该用哪台相机来画
  get camera() {
    return this.view === 'plan' ? this.ortho : this.persp;
  }

  // 一个屏幕像素 = 地上多少米（在注视点附近）
  metersPerPixel() {
    const halfFov = THREE.MathUtils.degToRad(this.persp.fov / 2);
    return (2 * this.orbit.distance * Math.tan(halfFov)) / window.innerHeight;
  }

  rotate(dx, dy) {
    if (this.view === 'persp') this.orbit.rotate(dx, dy);
  }

  pan(dx, dy) {
    const mpp = this.metersPerPixel();
    if (this.view === 'plan') {
      // 平面图：北朝上，鼠标往右拖 → 图往右动
      this.orbit.target.x -= dx * mpp;
      this.orbit.target.z -= dy * mpp;
    } else {
      this.orbit.pan(dx, dy, mpp);
    }
  }

  zoom(delta) {
    this.orbit.zoom(delta);
  }

  frame(bounds) {
    this.orbit.frame(bounds);
  }

  // 把参数摆到相机上（每帧调用）
  apply() {
    if (this.view === 'persp') {
      this.orbit.apply(this.persp);
      return;
    }
    // 平面图：正交相机放在注视点正上方往下看；"上"方向设成北（-z）
    const halfFov = THREE.MathUtils.degToRad(this.persp.fov / 2);
    const halfH = this.orbit.distance * Math.tan(halfFov);
    const halfW = halfH * (window.innerWidth / window.innerHeight);
    const cam = this.ortho;
    cam.left = -halfW; cam.right = halfW;
    cam.top = halfH; cam.bottom = -halfH;
    cam.updateProjectionMatrix();
    cam.position.set(this.orbit.target.x, 60, this.orbit.target.z);
    cam.up.set(0, 0, -1);
    cam.lookAt(this.orbit.target.x, 0, this.orbit.target.z);
  }
}
