const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const SEEDS = [
  { name: '食材', items: ['鸡肉', '猪肉', '排骨', '牛肉', '鸡蛋', '豆腐'] },
  { name: '调料', items: ['生抽', '老抽', '蚝油', '料酒', '盐', '白糖'] },
  { name: '辅料', items: ['香叶', '花椒', '大料', '桂皮', '姜', '蒜'] },
];

function ownedBy(doc, openid) {
  return doc && (doc.openid === openid || doc._openid === openid);
}

async function ensureSeeds(openid) {
  const groupsCol = db.collection('pantry_groups');
  const itemsCol = db.collection('pantry_items');
  const countRes = await groupsCol.where({ openid }).count();
  if (countRes.total > 0) return;

  const now = Date.now();
  await Promise.all(
    SEEDS.map(async (seed, index) => {
      const addRes = await groupsCol.add({
        data: {
          openid,
          name: seed.name,
          sort: index,
          createdAt: now,
        },
      });
      await Promise.all(
        seed.items.map((itemName, itemIndex) =>
          itemsCol.add({
            data: {
              openid,
              groupId: addRes._id,
              name: itemName,
              sort: itemIndex,
              createdAt: now,
            },
          }),
        ),
      );
    }),
  );
}

async function listGroups(openid) {
  await ensureSeeds(openid);
  const res = await db.collection('pantry_groups').where({ openid }).get();
  const data = (res.data || []).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  return { success: true, data };
}

async function createGroup(openid, { name }) {
  const trimmed = (name || '').trim();
  if (!trimmed) return { success: false, message: '请输入分类名称' };
  const countRes = await db.collection('pantry_groups').where({ openid }).count();
  const now = Date.now();
  const addRes = await db.collection('pantry_groups').add({
    data: { openid, name: trimmed, sort: countRes.total, createdAt: now },
  });
  return {
    success: true,
    data: { _id: addRes._id, openid, name: trimmed, sort: countRes.total, createdAt: now },
  };
}

async function updateGroup(openid, { id, name }) {
  const trimmed = (name || '').trim();
  if (!id || !trimmed) return { success: false, message: '参数不完整' };
  const doc = await db.collection('pantry_groups').doc(id).get();
  if (!ownedBy(doc.data, openid)) return { success: false, message: '无权操作' };
  await db.collection('pantry_groups').doc(id).update({ data: { name: trimmed } });
  return { success: true, data: { _id: id, name: trimmed } };
}

async function removeGroup(openid, { id }) {
  if (!id) return { success: false, message: '缺少 id' };
  const doc = await db.collection('pantry_groups').doc(id).get();
  if (!ownedBy(doc.data, openid)) return { success: false, message: '无权操作' };
  const items = await db.collection('pantry_items').where({ openid, groupId: id }).get();
  await Promise.all((items.data || []).map((item) => db.collection('pantry_items').doc(item._id).remove()));
  await db.collection('pantry_groups').doc(id).remove();
  return { success: true };
}

async function listItems(openid, { groupId }) {
  if (!groupId) return { success: false, message: '缺少 groupId' };
  const res = await db.collection('pantry_items').where({ openid, groupId }).get();
  const data = (res.data || []).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  return { success: true, data };
}

/** 一次返回全部分类及小类，供选配料弹层使用 */
async function listAll(openid) {
  await ensureSeeds(openid);
  const [groupsRes, itemsRes] = await Promise.all([
    db.collection('pantry_groups').where({ openid }).get(),
    db.collection('pantry_items').where({ openid }).get(),
  ]);
  const groups = (groupsRes.data || []).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const items = itemsRes.data || [];
  const data = groups.map((group) => ({
    ...group,
    items: items
      .filter((item) => item.groupId === group._id)
      .sort((a, b) => (a.sort || 0) - (b.sort || 0)),
  }));
  return { success: true, data };
}

async function createItem(openid, { groupId, name }) {
  const trimmed = (name || '').trim();
  if (!groupId || !trimmed) return { success: false, message: '请填写名称' };
  const group = await db.collection('pantry_groups').doc(groupId).get();
  if (!ownedBy(group.data, openid)) return { success: false, message: '分类不存在' };
  const countRes = await db.collection('pantry_items').where({ openid, groupId }).count();
  const now = Date.now();
  const addRes = await db.collection('pantry_items').add({
    data: { openid, groupId, name: trimmed, sort: countRes.total, createdAt: now },
  });
  return {
    success: true,
    data: { _id: addRes._id, openid, groupId, name: trimmed, sort: countRes.total, createdAt: now },
  };
}

async function updateItem(openid, { id, name }) {
  const trimmed = (name || '').trim();
  if (!id || !trimmed) return { success: false, message: '参数不完整' };
  const doc = await db.collection('pantry_items').doc(id).get();
  if (!ownedBy(doc.data, openid)) return { success: false, message: '无权操作' };
  await db.collection('pantry_items').doc(id).update({ data: { name: trimmed } });
  return { success: true, data: { _id: id, name: trimmed } };
}

async function removeItem(openid, { id }) {
  if (!id) return { success: false, message: '缺少 id' };
  const doc = await db.collection('pantry_items').doc(id).get();
  if (!ownedBy(doc.data, openid)) return { success: false, message: '无权操作' };
  await db.collection('pantry_items').doc(id).remove();
  return { success: true };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) return { success: false, message: '无法获取用户身份' };
  const { action } = event;

  try {
    switch (action) {
      case 'listGroups':
        return await listGroups(OPENID);
      case 'createGroup':
        return await createGroup(OPENID, event);
      case 'updateGroup':
        return await updateGroup(OPENID, event);
      case 'removeGroup':
        return await removeGroup(OPENID, event);
      case 'listItems':
        return await listItems(OPENID, event);
      case 'listAll':
        return await listAll(OPENID);
      case 'createItem':
        return await createItem(OPENID, event);
      case 'updateItem':
        return await updateItem(OPENID, event);
      case 'removeItem':
        return await removeItem(OPENID, event);
      default:
        return { success: false, message: `未知 action: ${action}` };
    }
  } catch (err) {
    console.error(err);
    return { success: false, message: (err && (err.message || err.errMsg)) || '服务器错误' };
  }
};
