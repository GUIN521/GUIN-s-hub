// Chinese labels for values that are stored in English in the database. label() falls back to the raw value.
export const POST_STATUS = { draft: '草稿', published: '已发布', unpublished: '已下架' };
export const SKILL_LEVEL = { learning: '学习中', familiar: '熟悉', proficient: '掌握' };
export const EXPERIENCE_KIND = { education: '学业', club: '社团', competition: '比赛', self: '自学' };
// The last two aliases cover older build records written before the trigger names were aligned.
export const BUILD_TRIGGER = { publish: '发布文章', unpublish: '下架文章', manual: '手动触发', published: '发布文章', unpublished: '下架文章' };
export const BUILD_STATUS = { pending: '等待中', running: '进行中', success: '成功', failed: '失败', none: '还没有记录' };
export const BUCKETS = { 'post-images': '文章图片', covers: '封面图', avatars: '头像' };
export const label = (map, v) => map[v] || String(v ?? '');
// Options for a <select> built from one of the maps above: [[storedValue, chineseLabel], …].
export const pairs = (map) => Object.entries(map);
// Field builder shared by the hand-written forms (settings / profile / editor). wide = span the whole form row.
export const fld = (lb, control, hint, wide) => '<label class="field' + (wide ? ' wide' : '') + '"><span>' + lb + '</span>' + control + (hint ? '<small class="hint">' + hint + '</small>' : '') + '</label>';
