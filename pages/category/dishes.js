import { callCloud } from '~/api/cloud';

Page({
  data: {
    categoryId: '',
    categoryName: '',
    loading: true,
    dishes: [],
  },

  onLoad(query) {
    const categoryId = query.id || '';
    const categoryName = decodeURIComponent(query.name || '菜品');
    this.setData({ categoryId, categoryName });
    wx.setNavigationBarTitle({ title: categoryName });
  },

  onShow() {
    if (this.data.categoryId) {
      this.loadDishes();
    }
  },

  async loadDishes() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('dish', {
        action: 'list',
        categoryId: this.data.categoryId,
      });
      const dishes = (res.data || []).map((item) => ({
        ...item,
        ingredients: item.ingredients || [],
        steps: item.steps || [],
      }));
      this.setData({ dishes, loading: false });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  goCreate() {
    const { categoryId, categoryName } = this.data;
    wx.navigateTo({
      url: `/pages/dish/edit?categoryId=${categoryId}&categoryName=${encodeURIComponent(categoryName)}`,
    });
  },

  goDetail(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/dish/detail?id=${id}` });
  },

  async onDelete(e) {
    const { id, name } = e.currentTarget.dataset;
    const { confirm } = await wx.showModal({
      title: '删除菜品',
      content: `确定删除「${name}」？`,
    });
    if (!confirm) return;
    try {
      await callCloud('dish', { action: 'remove', id });
      wx.showToast({ title: '已删除' });
      this.loadDishes();
    } catch (err) {
      wx.showToast({ title: err.message || '删除失败', icon: 'none' });
    }
  },
});
