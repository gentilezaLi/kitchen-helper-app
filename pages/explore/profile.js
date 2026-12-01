import { callCloud } from '~/api/cloud';

function sortCategories(list = []) {
  return list.slice().sort((a, b) => {
    const aHome = a.name === '家常菜' ? 0 : 1;
    const bHome = b.name === '家常菜' ? 0 : 1;
    if (aHome !== bHome) return aHome - bHome;
    return (a.sort || 0) - (b.sort || 0);
  });
}

Page({
  data: {
    targetOpenid: '',
    nickName: '',
    tab: 'menu',
    loading: true,
    categories: [],
    dishes: [],
    activeCategoryId: '',
    activeCategoryName: '',
    pantry: [],
    activeGroupId: '',
    activeGroupName: '',
    copying: false,
  },

  onLoad(query) {
    const nickName = decodeURIComponent(query.name || '厨房达人');
    this.setData({
      targetOpenid: query.openid || '',
      nickName,
    });
    wx.setNavigationBarTitle({ title: nickName });
  },

  onShow() {
    if (this.data.targetOpenid) {
      this.loadAll();
    }
  },

  formatError(err) {
    const msg = (err && (err.message || err.errMsg)) || '';
    if (msg.includes('FUNCTION_NOT_FOUND') || msg.includes('FunctionName')) {
      return '云函数 explore 未部署，请右键上传并部署';
    }
    return msg.slice(0, 80) || '操作失败';
  },

  async loadAll() {
    this.setData({ loading: true });
    try {
      const [menuRes, pantryRes] = await Promise.all([
        callCloud('explore', { action: 'getMenu', targetOpenid: this.data.targetOpenid }),
        callCloud('explore', { action: 'getPantry', targetOpenid: this.data.targetOpenid }),
      ]);
      if (!menuRes || menuRes.success === false) {
        throw new Error((menuRes && menuRes.message) || '菜谱加载失败');
      }
      if (!pantryRes || pantryRes.success === false) {
        throw new Error((pantryRes && pantryRes.message) || '配菜库加载失败');
      }

      const categories = sortCategories((menuRes.data && menuRes.data.categories) || []);
      const allDishes = (menuRes.data && menuRes.data.dishes) || [];
      const activeCategoryId = categories[0] ? categories[0]._id : '';
      const active = categories.find((item) => item._id === activeCategoryId);
      const pantry = pantryRes.data || [];
      const activeGroupId = pantry[0] ? pantry[0]._id : '';
      const activeGroup = pantry.find((item) => item._id === activeGroupId);

      this.setData({
        loading: false,
        categories,
        dishes: allDishes
          .filter((dish) => dish.categoryId === activeCategoryId)
          .map((dish) => ({
            ...dish,
            ingredients: dish.ingredients || [],
            steps: dish.steps || [],
          })),
        allDishes,
        activeCategoryId,
        activeCategoryName: active ? active.name : '',
        pantry,
        activeGroupId,
        activeGroupName: activeGroup ? activeGroup.name : '',
        activeItems: activeGroup ? activeGroup.items || [] : [],
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showModal({
        title: '加载失败',
        content: this.formatError(e),
        showCancel: false,
      });
    }
  },

  switchTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  onCategoryChange(e) {
    const id = e.currentTarget.dataset.id;
    const active = (this.data.categories || []).find((item) => item._id === id);
    const dishes = (this.data.allDishes || [])
      .filter((dish) => dish.categoryId === id)
      .map((dish) => ({
        ...dish,
        ingredients: dish.ingredients || [],
        steps: dish.steps || [],
      }));
    this.setData({
      activeCategoryId: id,
      activeCategoryName: active ? active.name : '',
      dishes,
    });
  },

  onGroupChange(e) {
    const id = e.currentTarget.dataset.id;
    const active = (this.data.pantry || []).find((item) => item._id === id);
    this.setData({
      activeGroupId: id,
      activeGroupName: active ? active.name : '',
      activeItems: active ? active.items || [] : [],
    });
  },

  openDish(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/dish/detail?id=${id}&readonly=1` });
  },

  async copyPantry() {
    if (this.data.copying) return;
    const { confirm } = await wx.showModal({
      title: '复制配菜库',
      content: `把「${this.data.nickName}」的配菜库合并到你的配菜库？同名项会跳过。`,
    });
    if (!confirm) return;
    this.setData({ copying: true });
    wx.showLoading({ title: '复制中', mask: true });
    try {
      const res = await callCloud('explore', {
        action: 'copyPantry',
        targetOpenid: this.data.targetOpenid,
      });
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '复制失败');
      }
      const added = (res.data && res.data.addedItems) || 0;
      wx.hideLoading();
      wx.showToast({ title: added ? `已复制 ${added} 项` : '没有新的可复制项', icon: 'none' });
    } catch (e) {
      wx.hideLoading();
      wx.showModal({
        title: '复制失败',
        content: this.formatError(e),
        showCancel: false,
      });
    } finally {
      this.setData({ copying: false });
    }
  },
});
