const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function list(openid) {
  const res = await db.collection('categories').where({ openid }).get();
  const data = (res.data || []).sort((a, b) => {
    if (a.sort !== b.sort) return (a.sort || 0) - (b.sort || 0);
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
  return { success: true, data };
}

async function create(openid, { name }) {
  const trimmed = (name || '').trim();
  if (!trimmed) {
    return { success: false, message: '请输入大类名称' };
  }
  const countRes = await db.collection('categories').where({ openid }).count();
  const now = Date.now();
  const addRes = await db.collection('categories').add({
    data: {
      openid,
      name: trimmed,
      sort: countRes.total,
      createdAt: now,
    },
  });
  return {
    success: true,
    data: {
      _id: addRes._id,
      openid,
      name: trimmed,
      sort: countRes.total,
      createdAt: now,
    },
  };
}

async function update(openid, { id, name }) {
  const trimmed = (name || '').trim();
  if (!id || !trimmed) {
    return { success: false, message: '参数不完整' };
  }
  const doc = await db.collection('categories').doc(id).get();
  if (!doc.data || doc.data.openid !== openid) {
    return { success: false, message: '无权操作' };
  }
  await db.collection('categories').doc(id).update({
    data: { name: trimmed },
  });
  return { success: true, data: { _id: id, name: trimmed } };
}

async function remove(openid, { id }) {
  if (!id) {
    return { success: false, message: '缺少 id' };
  }
  const doc = await db.collection('categories').doc(id).get();
  if (!doc.data || doc.data.openid !== openid) {
    return { success: false, message: '无权操作' };
  }
  const dishes = await db.collection('dishes').where({ openid, categoryId: id }).get();
  const fileIds = (dishes.data || []).map((d) => d.coverFileId).filter(Boolean);
  await Promise.all((dishes.data || []).map((d) => db.collection('dishes').doc(d._id).remove()));
  if (fileIds.length) {
    try {
      await cloud.deleteFile({ fileList: fileIds });
    } catch (e) {
      console.warn('delete cover files failed', e);
    }
  }
  await db.collection('categories').doc(id).remove();
  return { success: true };
}

exports.main = async (event = {}) => {
  try {
    const { OPENID } = cloud.getWXContext();
    if (!OPENID) {
      return { success: false, message: '无法获取用户身份' };
    }
    const { action } = event;
    switch (action) {
      case 'list':
        return await list(OPENID);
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
