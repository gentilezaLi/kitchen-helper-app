import { callCloud } from '~/api/cloud';

/** 家常菜置顶，其余保持原顺序 */
function sortCategories(list = []) {
  const copy = list.slice();
  copy.sort((a, b) => {
    const aHome = a.name === '家常菜' ? 0 : 1;
    const bHome = b.name === '家常菜' ? 0 : 1;
    if (aHome !== bHome) return aHome - bHome;
    return (a.sort || 0) - (b.sort || 0);
  });
  return copy;
}

Page({
  data: {
    loading: true,
    dishesLoading: false,
    categories: [],
    dishes: [],
    isLogin: false,
    activeCategoryId: '',
    activeCategoryName: '',
    formVisible: false,
    formMode: 'create',
    editingId: '',
    inputName: '',
    submitting: false,
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ value: 'home' });
    }
    const isLogin = !!wx.getStorageSync('openid');
    this.setData({ isLogin });
    if (isLogin) {
      this.loadCategories();
    } else {
      this.setData({
        loading: false,
        categories: [],
        dishes: [],
        activeCategoryId: '',
        activeCategoryName: '',
      });
    }
  },

  formatError(err) {
    if (!err) return '操作失败';
    const msg = err.message || err.errMsg || '';
    if (msg.includes('FUNCTION_NOT_FOUND') || msg.includes('FunctionName')) {
      return '云函数未部署，请右键上传并部署';
    }
    return msg.slice(0, 80) || '操作失败';
  },

  async loadCategories() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('category', { action: 'list' });
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '加载大类失败');
      }
      if (!Array.isArray(res.data)) {
        throw new Error('category 云函数未更新，请重新上传部署');
      }

      const categories = sortCategories(res.data);
      let { activeCategoryId } = this.data;
      const stillExists = categories.some((c) => c._id === activeCategoryId);
      if (!stillExists) {
        activeCategoryId = categories[0] ? categories[0]._id : '';
      }
      const active = categories.find((c) => c._id === activeCategoryId);
      const activeCategoryName = active ? active.name : '';

      this.setData({
        categories,
        activeCategoryId,
        activeCategoryName,
        loading: false,
      });

      if (activeCategoryId) {
        this.loadDishes(activeCategoryId);
      } else {
        this.setData({ dishes: [] });
      }
    } catch (e) {
      console.error('加载大类失败', e);
      this.setData({ loading: false, categories: [], dishes: [] });
      wx.showModal({
        title: '加载失败',
        content: this.formatError(e),
        showCancel: false,
      });
    }
  },

  async loadDishes(categoryId) {
    if (!categoryId) {
      this.setData({ dishes: [], dishesLoading: false });
      return;
    }
    this.setData({ dishesLoading: true });
    try {
      const res = await callCloud('dish', { action: 'list', categoryId });
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '加载菜品失败');
      }
      const dishes = (Array.isArray(res.data) ? res.data : []).map((item) => ({
        ...item,
        ingredients: item.ingredients || [],
        steps: item.steps || [],
      }));
      this.setData({ dishes, dishesLoading: false });
    } catch (e) {
      console.error('加载菜品失败', e);
      this.setData({ dishes: [], dishesLoading: false });
      wx.showToast({ title: this.formatError(e), icon: 'none' });
    }
  },

  onSideChange(e) {
    const id = e.currentTarget.dataset.id;
    const active = this.data.categories.find((c) => c._id === id);
    this.setData({
      activeCategoryId: id,
      activeCategoryName: active ? active.name : '',
    });
    this.loadDishes(id);
  },

  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  openCreateCategory() {
    if (!this.data.isLogin) {
      this.goLogin();
      return;
    }
    this.setData({
      formVisible: true,
      formMode: 'create',
      editingId: '',
      inputName: '',
    });
  },

  openRenameCategory() {
    const { activeCategoryId, activeCategoryName } = this.data;
    if (!activeCategoryId) return;
    this.setData({
      formVisible: true,
      formMode: 'rename',
      editingId: activeCategoryId,
      inputName: activeCategoryName || '',
    });
  },

  closeForm() {
    this.setData({ formVisible: false, inputName: '', submitting: false });
  },

  onInputChange(e) {
    const value = typeof e.detail === 'object' ? e.detail.value : e.detail;
    this.setData({ inputName: value || '' });
  },

  async submitForm() {
    if (this.data.submitting) return;
    const { formMode, inputName, editingId } = this.data;
    const name = (inputName || '').trim();
    if (!name) {
      wx.showToast({ title: '请输入名称', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '保存中', mask: true });
    try {
      let res;
      if (formMode === 'create') {
        res = await callCloud('category', { action: 'create', name });
      } else {
        res = await callCloud('category', { action: 'update', id: editingId, name });
      }
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '保存失败');
      }
      if (formMode === 'create' && !(res.data && res.data._id)) {
        throw new Error('创建失败：请重新上传 category 云函数');
      }

      wx.hideLoading();
      wx.showToast({ title: '已保存' });
      const newId = formMode === 'create' ? res.data._id : editingId;
      this.setData({
        formVisible: false,
        inputName: '',
        submitting: false,
        activeCategoryId: newId,
      });
      await this.loadCategories();
    } catch (e) {
      console.error('保存大类失败', e);
      wx.hideLoading();
      this.setData({ submitting: false });
      wx.showModal({
        title: '保存失败',
        content: this.formatError(e),
        showCancel: false,
      });
    }
  },

  async onDeleteCategory() {
    const { activeCategoryId, activeCategoryName } = this.data;
    if (!activeCategoryId) return;
    const { confirm } = await wx.showModal({
      title: '删除大类',
      content: `确定删除「${activeCategoryName}」？其下菜品也会一并删除。`,
    });
    if (!confirm) return;
    try {
      await callCloud('category', { action: 'remove', id: activeCategoryId });
      wx.showToast({ title: '已删除' });
      this.setData({ activeCategoryId: '' });
      this.loadCategories();
    } catch (err) {
      wx.showModal({
        title: '删除失败',
        content: this.formatError(err),
        showCancel: false,
      });
    }
  },

  goCreateDish() {
    const { activeCategoryId, activeCategoryName } = this.data;
    if (!activeCategoryId) {
      wx.showToast({ title: '请先选择或新建大类', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/dish/edit?categoryId=${activeCategoryId}&categoryName=${encodeURIComponent(
        activeCategoryName || '',
      )}`,
    });
  },

  goDishDetail(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/dish/detail?id=${id}` });
  },

  async onDeleteDish(e) {
    const { id, name } = e.currentTarget.dataset;
    const { confirm } = await wx.showModal({
      title: '删除菜品',
      content: `确定删除「${name}」？`,
    });
    if (!confirm) return;
    try {
      await callCloud('dish', { action: 'remove', id });
      wx.showToast({ title: '已删除' });
      this.loadDishes(this.data.activeCategoryId);
    } catch (err) {
      wx.showToast({ title: this.formatError(err), icon: 'none' });
    }
  },
});
