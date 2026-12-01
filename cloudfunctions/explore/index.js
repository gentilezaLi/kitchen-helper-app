const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function ownerOf(doc) {
  return (doc && (doc.openid || doc._openid)) || '';
}

function sortBy(list, key) {
  return (list || []).slice().sort((a, b) => (a[key] || 0) - (b[key] || 0));
}

/** 他人上传的云文件默认不可读，换成临时链接后当前用户才能看到 */
async function toTempUrlMap(fileIds) {
  const ids = [...new Set((fileIds || []).filter((id) => typeof id === 'string' && id.indexOf('cloud://') === 0))];
  const map = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const res = await cloud.getTempFileURL({ fileList: chunk });
    (res.fileList || []).forEach((item) => {
      if (item.tempFileURL) map[item.fileID] = item.tempFileURL;
    });
  }
  return map;
}

function withCoverUrl(dish, urlMap) {
  return {
    ...dish,
    coverUrl: urlMap[dish.coverFileId] || '',
  };
}

async function listUsers(openid) {
  const [usersRes, dishesRes] = await Promise.all([
    db.collection('users').limit(100).get(),
    db.collection('dishes').limit(100).get(),
  ]);
  const dishCount = {};
  (dishesRes.data || []).forEach((dish) => {
    const owner = ownerOf(dish);
    if (!owner) return;
    dishCount[owner] = (dishCount[owner] || 0) + 1;
  });
  const data = (usersRes.data || [])
    .filter((user) => ownerOf(user) && ownerOf(user) !== openid)
    .map((user) => ({
      openid: ownerOf(user),
      nickName: user.nickName || '厨房达人',
      avatarUrl: user.avatarUrl || '',
      dishCount: dishCount[ownerOf(user)] || 0,
    }));
  const urlMap = await toTempUrlMap(data.map((user) => user.avatarUrl));
  return {
    success: true,
    data: data.map((user) => ({
      ...user,
      avatarUrl: urlMap[user.avatarUrl] || user.avatarUrl,
    })),
  };
}

async function getMenu(targetOpenid) {
  if (!targetOpenid) return { success: false, message: '缺少用户' };
  const [catRes, dishRes] = await Promise.all([
    db.collection('categories').where({ openid: targetOpenid }).limit(100).get(),
    db.collection('dishes').where({ openid: targetOpenid }).limit(100).get(),
  ]);
  const categories = sortBy(catRes.data, 'sort');
  const dishes = (dishRes.data || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const urlMap = await toTempUrlMap(dishes.map((dish) => dish.coverFileId));
  return { success: true, data: { categories, dishes: dishes.map((dish) => withCoverUrl(dish, urlMap)) } };
}

async function getPantry(targetOpenid) {
  if (!targetOpenid) return { success: false, message: '缺少用户' };
  const [groupRes, itemRes] = await Promise.all([
    db.collection('pantry_groups').where({ openid: targetOpenid }).limit(100).get(),
    db.collection('pantry_items').where({ openid: targetOpenid }).limit(100).get(),
  ]);
  const groups = sortBy(groupRes.data, 'sort');
  const items = itemRes.data || [];
  const data = groups.map((group) => ({
    ...group,
    items: items.filter((item) => item.groupId === group._id).sort((a, b) => (a.sort || 0) - (b.sort || 0)),
  }));
  return { success: true, data };
}

async function getDish(id) {
  if (!id) return { success: false, message: '缺少菜品' };
  const doc = await db.collection('dishes').doc(id).get();
  if (!doc.data) return { success: false, message: '菜品不存在' };
  const urlMap = await toTempUrlMap([doc.data.coverFileId]);
  return { success: true, data: withCoverUrl(doc.data, urlMap) };
}

function cloneIngredients(list = []) {
  const idMap = {};
  const ingredients = list.map((item, index) => {
    const id = `ing_${Date.now()}_${index}_${Math.floor(Math.random() * 1000)}`;
    if (item.id) idMap[item.id] = id;
    return {
      id,
      name: item.name || '',
      amount: item.amount || '',
      unit: item.unit || '',
      sort: index,
      groupId: '',
      groupName: item.groupName || '',
      pantryItemId: '',
    };
  });
  return { ingredients, idMap };
}

async function ensureMyCategory(openid, name) {
  const trimmed = (name || '').trim() || '参考菜谱';
  const exist = await db.collection('categories').where({ openid, name: trimmed }).limit(1).get();
  if (exist.data.length) return exist.data[0]._id;
  const countRes = await db.collection('categories').where({ openid }).count();
  const addRes = await db.collection('categories').add({
    data: {
      openid,
      name: trimmed,
      sort: countRes.total,
      createdAt: Date.now(),
    },
  });
  return addRes._id;
}

async function copyCoverFile(fileID) {
  if (!fileID || fileID.indexOf('cloud://') !== 0) return '';
  try {
    const downloaded = await cloud.downloadFile({ fileID });
    const matched = fileID.match(/\.\w+$/);
    const ext = matched ? matched[0] : '.jpg';
    const uploaded = await cloud.uploadFile({
      cloudPath: `covers/copy_${Date.now()}${ext}`,
      fileContent: downloaded.fileContent,
    });
    return uploaded.fileID || '';
  } catch (e) {
    console.warn('copy cover failed', e);
    return '';
  }
}

async function findMyDishesByName(openid, name) {
  const target = (name || '').trim();
  if (!target) return [];
  const res = await db.collection('dishes').where({ openid }).limit(100).get();
  return (res.data || []).filter((item) => (item.name || '').trim() === target);
}

async function copyDish(openid, { id, force }) {
  if (!id) return { success: false, message: '缺少菜品' };
  const doc = await db.collection('dishes').doc(id).get();
  const dish = doc.data;
  if (!dish) return { success: false, message: '菜品不存在' };
  if (ownerOf(dish) === openid) return { success: false, message: '这是你自己的菜' };

  const sameName = await findMyDishesByName(openid, dish.name);
  if (sameName.length && !force) {
    return {
      success: true,
      data: { exists: true, name: dish.name, count: sameName.length },
    };
  }

  let categoryName = '参考菜谱';
  if (dish.categoryId) {
    try {
      const cat = await db.collection('categories').doc(dish.categoryId).get();
      if (cat.data && cat.data.name) categoryName = cat.data.name;
    } catch (e) {
      categoryName = '参考菜谱';
    }
  }
  const categoryId = await ensureMyCategory(openid, categoryName);
  const coverFileId = await copyCoverFile(dish.coverFileId);
  const { ingredients, idMap } = cloneIngredients(dish.ingredients || []);
  const steps = (dish.steps || []).map((step, index) => ({
    id: `step_${Date.now()}_${index}`,
    order: index + 1,
    content: step.content || '',
    ingredientIds: (step.ingredientIds || []).map((ingId) => idMap[ingId]).filter(Boolean),
  }));
  const now = Date.now();
  const fields = {
    categoryId,
    name: (dish.name || '').trim(),
    coverFileId,
    remark: dish.remark || '',
    ingredients,
    steps,
    updatedAt: now,
    copiedFrom: dish._id,
  };

  if (sameName.length) {
    const keep = sameName[0];
    const oldCovers = sameName.map((item) => item.coverFileId).filter((fileId) => fileId && fileId !== coverFileId);
    await db.collection('dishes').doc(keep._id).update({ data: fields });
    await Promise.all(sameName.slice(1).map((item) => db.collection('dishes').doc(item._id).remove()));
    if (oldCovers.length) {
      try {
        await cloud.deleteFile({ fileList: oldCovers });
      } catch (e) {
        console.warn('delete old covers failed', e);
      }
    }
    return {
      success: true,
      data: { overwritten: true, _id: keep._id, name: fields.name, categoryName },
    };
  }

  const addRes = await db.collection('dishes').add({
    data: {
      openid,
      ...fields,
      createdAt: now,
    },
  });
  return { success: true, data: { _id: addRes._id, name: fields.name, categoryName } };
}

async function copyPantry(openid, { targetOpenid }) {
  if (!targetOpenid) return { success: false, message: '缺少用户' };
  if (targetOpenid === openid) return { success: false, message: '不能复制自己的配菜库' };

  const [targetGroupsRes, targetItemsRes, myGroupsRes, myItemsRes] = await Promise.all([
    db.collection('pantry_groups').where({ openid: targetOpenid }).limit(100).get(),
    db.collection('pantry_items').where({ openid: targetOpenid }).limit(100).get(),
    db.collection('pantry_groups').where({ openid }).limit(100).get(),
    db.collection('pantry_items').where({ openid }).limit(100).get(),
  ]);

  const myGroups = myGroupsRes.data || [];
  const myItems = myItemsRes.data || [];
  const groupIdByName = {};
  myGroups.forEach((group) => {
    groupIdByName[group.name] = group._id;
  });

  let addedGroups = 0;
  let addedItems = 0;
  const now = Date.now();
  const targetGroups = sortBy(targetGroupsRes.data, 'sort');

  for (let i = 0; i < targetGroups.length; i += 1) {
    const group = targetGroups[i];
    let myGroupId = groupIdByName[group.name];
    if (!myGroupId) {
      const addRes = await db.collection('pantry_groups').add({
        data: {
          openid,
          name: group.name,
          sort: myGroups.length + addedGroups,
          createdAt: now,
        },
      });
      myGroupId = addRes._id;
      groupIdByName[group.name] = myGroupId;
      addedGroups += 1;
    }

    const existNames = {};
    myItems
      .filter((item) => item.groupId === myGroupId)
      .forEach((item) => {
        existNames[item.name] = true;
      });
    const incoming = (targetItemsRes.data || [])
      .filter((item) => item.groupId === group._id)
      .sort((a, b) => (a.sort || 0) - (b.sort || 0));
    for (let j = 0; j < incoming.length; j += 1) {
      const item = incoming[j];
      if (!item.name || existNames[item.name]) continue;
      await db.collection('pantry_items').add({
        data: {
          openid,
          groupId: myGroupId,
          name: item.name,
          sort: Object.keys(existNames).length,
          createdAt: now,
        },
      });
      existNames[item.name] = true;
      addedItems += 1;
    }
  }

  return { success: true, data: { addedGroups, addedItems } };
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) return { success: false, message: '无法获取用户身份' };
  const { action } = event;

  try {
    switch (action) {
      case 'listUsers':
        return await listUsers(OPENID);
      case 'getMenu':
        return await getMenu(event.targetOpenid);
      case 'getPantry':
        return await getPantry(event.targetOpenid);
      case 'getDish':
        return await getDish(event.id);
      case 'copyDish':
        return await copyDish(OPENID, event);
      case 'copyPantry':
        return await copyPantry(OPENID, event);
      default:
        return { success: false, message: `未知 action: ${action}` };
    }
  } catch (err) {
    console.error(err);
    return { success: false, message: (err && (err.message || err.errMsg)) || '服务器错误' };
  }
};
