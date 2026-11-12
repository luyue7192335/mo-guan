// 把鼠标在屏幕上的位置，换算成"地面上的坐标"（平面图上的 x、z，单位米）。
// 做法：从相机穿过鼠标位置射出一条线，看它在哪里碰到 y = 0 的地平面。
// M2b 起还会加"鼠标指着哪面墙、墙上哪一点"。

import * as THREE from 'three';

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

// 返回 { x, z }；如果视线没有碰到地面（比如看向天空），返回 null
export function groundPointAt(clientX, clientY, camera, canvas) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
  return { x: hit.x, z: hit.z };
}
