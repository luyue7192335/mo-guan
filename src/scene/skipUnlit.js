// ============================================================
//  scene/skipUnlit.js —— 照不到的灯就不算（提速，画面不变）
//
//  Three.js 默认对屏幕上每个像素把所有灯都完整算一遍，哪怕那盏灯根本照不到这里。
//  每幅画一盏射灯，画一多就很慢。
//
//  两种情况下结果必然是 0，可以直接跳过：
//    · 射灯：这个点在光锥外面（directLight.visible 是 false）
//    · 任何灯：表面背对着光（法线和光的方向夹角超过 90°）
//  跳过的都是"算出来也是 0"的部分，所以亮度、颜色和原来一样。
//
//  做法：换掉 Three.js 自带着色器里"逐盏算射灯 / 平行光"的两段。
//  原来的写法会把每盏灯的代码展开成一份，灯多时显卡编译也很慢；这里写成普通循环。
//  注意：这两段不支持阴影和射灯投影贴图（项目里都没用）。以后要开阴影，得先去掉这个文件。
//
//  要在任何材质第一次画出来之前执行，所以 main.js 一开始就引入它。
// ============================================================

import * as THREE from 'three';

const CHUNK = 'lights_fragment_begin';

const loop = (type, count, list, read) => /* glsl */ `
#if ( ${count} > 0 ) && defined( RE_Direct )
	for ( int i = 0; i < ${count}; i ++ ) {
		${type} oneLight = ${list}[ i ];
		${read}
		if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) {
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
#endif
`;

const SPOT = loop('SpotLight', 'NUM_SPOT_LIGHTS', 'spotLights', 'getSpotLightInfo( oneLight, geometryPosition, directLight );');
const DIRECTIONAL = loop('DirectionalLight', 'NUM_DIR_LIGHTS', 'directionalLights', 'getDirectionalLightInfo( oneLight, directLight );');

// 原来的两段：从 "#if ( NUM_xxx > 0 )" 到展开循环结束后的 "#endif"
const block = (count) => new RegExp(`#if \\( ${count} > 0 \\) && defined\\( RE_Direct \\)[\\s\\S]*?#pragma unroll_loop_end\\s*#endif`);

const source = THREE.ShaderChunk[CHUNK];
if (block('NUM_SPOT_LIGHTS').test(source) && block('NUM_DIR_LIGHTS').test(source)) {
  THREE.ShaderChunk[CHUNK] = source
    .replace(block('NUM_SPOT_LIGHTS'), SPOT)
    .replace(block('NUM_DIR_LIGHTS'), DIRECTIONAL);
} else {
  // 换了 Three.js 版本、写法变了：不改，只是慢一些，画面仍然正确
  console.warn('skipUnlit: 没找到要改的着色器代码，跳过提速');
}
