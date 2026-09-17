const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

/**
 * 云函数写入时手动带 openid 字段做业务查询。
 * _openid 为系统字段，部分环境写入会失败，故用 openid 冗余一份。
 */
async function ensureUser(openid, nickName, avatarUrl) {
  const users = db.collection('users');
  const now = Date.now();
  const exist = await users.where({ openid }).limit(1).get();

  if (exist.data.length) {
    const doc = exist.data[0];
    const patch = { updatedAt: now };
    if (nickName) patch.nickName = nickName;
    if (avatarUrl) patch.avatarUrl = avatarUrl;
    await users.doc(doc._id).update({ data: patch });
    return { ...doc, ...patch, openid };
  }

  const data = {
    openid,
    nickName: nickName || '厨房达人',
    avatarUrl: avatarUrl || '',
    createdAt: now,
    updatedAt: now,
  };
  const addRes = await users.add({ data });
  return { _id: addRes._id, ...data };
}

async function ensureDefaultCategories(openid) {
  const categories = db.collection('categories');
  const catCount = await categories.where({ openid }).count();
  if (catCount.total > 0) return;

  const now = Date.now();
  const seeds = ['家常菜', '凉菜'];
  await Promise.all(
    seeds.map((name, index) =>
      categories.add({
        data: {
          openid,
          name,
          sort: index,
          createdAt: now,
        },
      }),
    ),
  );
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  if (!openid) {
    return { success: false, message: '无法获取 openid，请在小程序端调用云函数' };
  }

  const nickName = event.nickName || '';
  const avatarUrl = event.avatarUrl || '';

  try {
    const user = await ensureUser(openid, nickName, avatarUrl);
    await ensureDefaultCategories(openid);

    return {
      success: true,
      data: {
        openid,
        nickName: user.nickName,
        avatarUrl: user.avatarUrl || '',
      },
      // 兼容排查：也放一份顶层字段
      openid,
      nickName: user.nickName,
      avatarUrl: user.avatarUrl || '',
    };
  } catch (err) {
    console.error('login cloud function error', err);
    return {
      success: false,
      message: (err && (err.message || err.errMsg)) || '登录云函数执行失败',
    };
  }
};
