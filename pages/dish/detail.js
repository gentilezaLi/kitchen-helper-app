import { callCloud } from '~/api/cloud';

Page({
  data: {
    id: '',
    loading: true,
    dish: null,
    stepViews: [],
  },

  onLoad(query) {
    this.setData({ id: query.id || '' });
  },

  onShow() {
    if (this.data.id) {
      this.loadDetail();
    }
  },

  async loadDetail() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('dish', { action: 'get', id: this.data.id });
      const raw = res.data;
      const dish = {
        ...raw,
        ingredients: raw.ingredients || [],
        steps: raw.steps || [],
      };
      const ingMap = {};
      dish.ingredients.forEach((ing) => {
        ingMap[ing.id] = ing;
      });
      const stepViews = dish.steps.map((step) => ({
        ...step,
        ingredientNames: (step.ingredientIds || [])
          .map((ingId) => {
            const ing = ingMap[ingId];
            if (!ing) return '';
            return `${ing.name}${ing.amount ? ` ${ing.amount}` : ''}${ing.unit || ''}`;
          })
          .filter(Boolean),
      }));
      wx.setNavigationBarTitle({ title: dish.name || '菜品详情' });
      this.setData({ dish, stepViews, loading: false });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  goEdit() {
    wx.navigateTo({ url: `/pages/dish/edit?id=${this.data.id}` });
  },
});
