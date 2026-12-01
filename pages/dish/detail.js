import { callCloud } from '~/api/cloud';

Page({
  data: {
    id: '',
    readonly: false,
    copying: false,
    loading: true,
    dish: null,
    ingredientGroups: [],
    stepViews: [],
  },

  onLoad(query) {
    this.setData({
      id: query.id || '',
      readonly: query.readonly === '1',
    });
  },

  onShow() {
    if (this.data.id) {
      this.loadDetail();
    }
  },

  async loadDetail() {
    this.setData({ loading: true });
    try {
      const res = this.data.readonly
        ? await callCloud('explore', { action: 'getDish', id: this.data.id })
        : await callCloud('dish', { action: 'get', id: this.data.id });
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
      const groupMap = {};
      const groupOrder = [];
      dish.ingredients.forEach((ing) => {
        const key = ing.groupId || ing.groupName || '其他';
        if (!groupMap[key]) {
          groupMap[key] = {
            groupId: ing.groupId || '',
            groupName: ing.groupName || '其他',
            items: [],
          };
          groupOrder.push(key);
        }
        groupMap[key].items.push(ing);
      });
      const ingredientGroups = groupOrder.map((key) => groupMap[key]);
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
      this.setData({ dish, ingredientGroups, stepViews, loading: false });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  goEdit() {
    wx.navigateTo({ url: `/pages/dish/edit?id=${this.data.id}` });
  },

  async copyDish() {
    if (this.data.copying) return;
    const name = (this.data.dish && this.data.dish.name) || '这道菜';
    const { confirm } = await wx.showModal({
      title: '复制菜品',
      content: `把「${name}」复制到你的菜谱？会放进同名大类。`,
    });
    if (!confirm) return;

    this.setData({ copying: true });
    wx.showLoading({ title: '复制中', mask: true });
    try {
      let res = await callCloud('explore', { action: 'copyDish', id: this.data.id });
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '复制失败');
      }
      if (res.data && res.data.exists) {
        wx.hideLoading();
        this.setData({ copying: false });
        const { confirm: overwrite } = await wx.showModal({
          title: '已有同名菜',
          content: `你已经有「${name}」，是否覆盖原来的菜？`,
          confirmText: '覆盖',
          cancelText: '取消',
        });
        if (!overwrite) return;
        this.setData({ copying: true });
        wx.showLoading({ title: '覆盖中', mask: true });
        res = await callCloud('explore', { action: 'copyDish', id: this.data.id, force: true });
        if (!res || res.success === false) {
          throw new Error((res && res.message) || '覆盖失败');
        }
      }
      wx.hideLoading();
      wx.showToast({
        title: res.data && res.data.overwritten ? '已覆盖原菜谱' : `已复制到${(res.data && res.data.categoryName) || '菜谱'}`,
        icon: 'none',
      });
    } catch (e) {
      wx.hideLoading();
      wx.showModal({
        title: '复制失败',
        content: (e && e.message) || '复制失败',
        showCancel: false,
      });
    } finally {
      this.setData({ copying: false });
    }
  },
});
