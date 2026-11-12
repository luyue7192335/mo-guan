// ============================================================
//  config.js —— 可调参数集中地
//  改完保存，浏览器刷新就能看到效果。单位：米、秒。
// ============================================================

export const CONFIG = {
  startMode: 'build',       // 打开网页时进入哪个模式：'build' 建筑 / 'exhibit' 展览

  // —— 建筑默认值 ——
  wallHeight: 3.2,          // 新墙默认高度（米）
  wallThickness: 0.06,       // 新墙默认厚度（米）
  gridSnap: 0.5,            // 网格吸附间距（米）（M2 用）
  endpointSnap: 0.3,        // 吸附到墙端点的距离（米）（M2 用）
  artDefaultWidth: 1.0,     // 新作品默认宽度（米）（M3 用）
  artCenterHeight: 1.5,     // 新作品中心离地高度（米）
  baseboardHeight: 0.06,    // 踢脚线高度（米）
  frameWidth: 0.02,         // 画框边宽（米）

  // —— 展览模式手感：俯瞰 ——
  overviewPanSpeed: 6,      // 俯瞰时 WASD 平移速度（米/秒），拉得越远会自动越快
  overviewMinDistance: 4,   // 最多拉多近（米）
  overviewMaxDistance: 45,  // 最多拉多远（米）
  overviewMinPitch: 25,     // 俯瞰最低仰角（度）：越小越接近平视
  overviewMaxPitch: 89,     // 俯瞰最高仰角（度）：90 = 正上方往下看
  zoomSensitivity: 0.0012,  // 滚轮缩放灵敏度

  // —— 展览模式手感：第一人称 ——
  eyeHeight: 1.6,           // 视线高度（米）
  walkSpeed: 2.5,           // 走路速度（米/秒）
  runMultiplier: 2,         // 按 Shift 时的倍数
  lookSensitivity: 0.003,   // 转视角灵敏度
  bodyRadius: 0.3,          // 把人看成多大的圆（米），用于不穿墙
  fieldOfView: 60,          // 视野角度（度）

  // —— 聚焦作品 ——
  focusDuration: 0.8,       // 飞到作品前的动画时长（秒）
  focusMargin: 1.25,        // 画在画面里留多少边：1 = 刚好塞满，越大留白越多
  focusMinDistance: 1.0,    // 离画最近多少米

  // —— 颜色 ——
  background: '#141414',    // 展览模式的天：虚无的黑
  buildBackground: '#1d1d21', // 建筑模式的背景：深灰，网格才看得清
  wallColor: '#ecebe7',     // 墙：柔和的白
  baseboardColor: '#2a2a2a',// 踢脚线
  floorColor: '#8f8d89',    // 地面：浅灰（磨石/自流平那种）
  gridColor: '#36363d',     // 网格细线（1m）
  gridMajorColor: '#55555f',// 网格粗线（5m）

  // —— 地面反光（磨砂）——
  floorRoughness: 0.65,     // 地面本身的粗糙度：0 = 镜面，1 = 完全哑光
  floorReflection: 0.32,    // 倒影有多亮：0 = 关掉倒影
  floorReflectionBlur: 12,  // 倒影有多糊（"磨砂"程度）：0 = 像镜子一样清楚
  floorReflectionQuality: 0.4, // 倒影的清晰度（相对屏幕分辨率）：调低更省电脑

  // —— 灯光 ——
  buildLightIntensity: 2.4, // 建筑模式的均匀亮光（只为画图看得清，和展览灯光无关）

  // 以下是展览模式的画廊灯光
  // 思路：墙和画亮，地面暗。地面主要靠墙和画的"倒影"发亮
  ambientIntensity: 0.05,   // 整体的微弱环境光：越大地面越亮、越"平"
  wallWashIntensity: 0.2,   // 洗墙光：从四周几乎水平照向墙面，所以只照亮墙、不怎么照地面
  wallWashTilt: 0.1,       // 洗墙光往下斜多少：0 = 完全水平（地面全黑），越大地面越亮
  artSpotlights: true,      // 每幅画上方一盏射灯
  artSpotIntensity: 12,     // 射灯亮度
  artSpotDistance: 2.5,     // 射灯离墙多远（米），装在墙顶高度
  artSpotSoftness: 0.99,     // 光斑边缘多柔：0 = 硬边，1 = 很柔
};
