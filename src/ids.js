// 生成 f_1 / w_2 / a_3 这样的编号。
// 每种前缀各自计数；读入已有数据时调用 syncIds，避免新编号和旧的撞车。

const counters = {};

export function newId(prefix) {
  counters[prefix] = (counters[prefix] || 0) + 1;
  return `${prefix}_${counters[prefix]}`;
}

// 扫一遍数据里已有的编号，把计数器调到最大值
export function syncIds(data) {
  const all = [...data.floors, ...data.walls, ...data.artworks];
  for (const item of all) {
    const [prefix, num] = item.id.split('_');
    counters[prefix] = Math.max(counters[prefix] || 0, Number(num) || 0);
  }
}
