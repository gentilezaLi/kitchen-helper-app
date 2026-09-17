const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function normalizeIngredients(list = []) {
  return list
    .map((item, index) => ({
      id: item.id || `ing_${Date.now()}_${index}`,
      name: (item.name || '').trim(),
      amount: (item.amount || '').trim(),
      unit: (item.unit || '').trim(),
      sort: typeof item.sort === 'number' ? item.sort : index,
      groupId: item.groupId || '',
      groupName: item.groupName || '',
      pantryItemId: item.pantryItemId || '',
    }))
    .filter((item) => item.name);
}

function normalizeSteps(list = []) {
  return list
    .map((item, index) => ({
      id: item.id || `step_${Date.now()}_${index}`,
      order: typeof item.order === 'number' ? item.order : index + 1,
      content: (item.content || '').trim(),
      ingredientIds: Array.isArray(item.ingredientIds) ? item.ingredientIds : [],
    }))
    .filter((item) => item.content);
}

function ownedBy(doc, openid) {
  return doc && (doc.openid === openid || doc._openid === openid);
}

async function list(openid, { categoryId }) {
  if (!categoryId) {
    return { success: false, message: '缺少 categoryId' };
  }
  const res = await db.collection('dishes').where({ openid, categoryId }).get();
  const data = (res.data || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { success: true, data };
}

async function get(openid, { id }) {
  if (!id) {
    return { success: false, message: '缺少 id' };
  }
  const doc = await db.collection('dishes').doc(id).get();
  if (!ownedBy(doc.data, openid)) {
    return { success: false, message: '菜品不存在' };
  }
  return { success: true, data: doc.data };
}

async function create(openid, payload) {
  const { categoryId, name, coverFileId = '', remark = '', ingredients = [], steps = [] } = payload;
  const trimmed = (name || '').trim();
  if (!categoryId || !trimmed) {
    return { success: false, message: '请填写菜名并选择大类' };
  }
  const cat = await db.collection('categories').doc(categoryId).get();
  if (!ownedBy(cat.data, openid)) {
    return { success: false, message: '大类不存在' };
  }
  const now = Date.now();
  const data = {
    openid,
    categoryId,
    name: trimmed,
    coverFileId,
    remark: (remark || '').trim(),
    ingredients: normalizeIngredients(ingredients),
    steps: normalizeSteps(steps),
    createdAt: now,
    updatedAt: now,
  };
  const addRes = await db.collection('dishes').add({ data });
  return { success: true, data: { _id: addRes._id, ...data } };
}

async function update(openid, payload) {
  const { id, name, coverFileId, remark, ingredients, steps, categoryId } = payload;
  if (!id) {
    return { success: false, message: '缺少 id' };
  }
  const doc = await db.collection('dishes').doc(id).get();
  if (!ownedBy(doc.data, openid)) {
    return { success: false, message: '无权操作' };
  }

  const patch = { updatedAt: Date.now() };
  if (name !== undefined) {
    const trimmed = (name || '').trim();
    if (!trimmed) return { success: false, message: '菜名不能为空' };
    patch.name = trimmed;
  }
  if (coverFileId !== undefined) patch.coverFileId = coverFileId;
  if (remark !== undefined) patch.remark = (remark || '').trim();
  if (ingredients !== undefined) patch.ingredients = normalizeIngredients(ingredients);
  if (steps !== undefined) patch.steps = normalizeSteps(steps);
  if (categoryId !== undefined) patch.categoryId = categoryId;

  if (coverFileId !== undefined && doc.data.coverFileId && doc.data.coverFileId !== coverFileId) {
    try {
      await cloud.deleteFile({ fileList: [doc.data.coverFileId] });
    } catch (e) {
      console.warn('delete old cover failed', e);
    }
  }

  await db.collection('dishes').doc(id).update({ data: patch });
  return { success: true, data: { _id: id, ...doc.data, ...patch } };
}

async function remove(openid, { id }) {
  if (!id) {
    return { success: false, message: '缺少 id' };
  }
  const doc = await db.collection('dishes').doc(id).get();
  if (!ownedBy(doc.data, openid)) {
    return { success: false, message: '无权操作' };
  }
  if (doc.data.coverFileId) {
    try {
      await cloud.deleteFile({ fileList: [doc.data.coverFileId] });
    } catch (e) {
      console.warn('delete cover failed', e);
    }
  }
  await db.collection('dishes').doc(id).remove();
  return { success: true };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) {
    return { success: false, message: '无法获取用户身份' };
  }
  const { action } = event;

  try {
    switch (action) {
      case 'list':
        return await list(OPENID, event);
      case 'get':
        return await get(OPENID, event);
      case 'create':
        return await create(OPENID, event);
      case 'update':
        return await update(OPENID, event);
      case 'remove':
        return await remove(OPENID, event);
      default:
        return { success: false, message: `未知 action: ${action}` };
    }
  } catch (err) {
    console.error(err);
    return { success: false, message: (err && (err.message || err.errMsg)) || '服务器错误' };
  }
};
