import { callCloud } from '~/api/cloud';

Page({
  data: {
    loading: true,
    categories: [],
    dialogVisible: false,
    dialogMode: 'create',
    editingId: '',
    inputName: '',
    isLogin: false,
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
      this.setData({ loading: false, categories: [] });
    }
  },

  async loadCategories() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('category', { action: 'list' });
      this.setData({ categories: res.data || [], loading: false });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  openCreate() {
    if (!this.data.isLogin) {
      this.goLogin();
      return;
    }
    this.setData({
      dialogVisible: true,
      dialogMode: 'create',
      editingId: '',
      inputName: '',
    });
  },

  openRename(e) {
    const { id, name } = e.currentTarget.dataset;
    this.setData({
      dialogVisible: true,
      dialogMode: 'rename',
      editingId: id,
      inputName: name,
    });
  },

  onInputChange(e) {
    this.setData({ inputName: e.detail.value });
  },

  closeDialog() {
    this.setData({ dialogVisible: false });
  },

  async confirmDialog() {
    const { dialogMode, inputName, editingId } = this.data;
    const name = (inputName || '').trim();
    if (!name) {
      wx.showToast({ title: '请输入名称', icon: 'none' });
      return;
    }
    try {
      if (dialogMode === 'create') {
        await callCloud('category', { action: 'create', name });
      } else {
        await callCloud('category', { action: 'update', id: editingId, name });
      }
      this.setData({ dialogVisible: false });
      this.loadCategories();
    } catch (e) {
      wx.showToast({ title: e.message || '操作失败', icon: 'none' });
    }
  },

  onCategoryTap(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/category/dishes?id=${id}&name=${encodeURIComponent(name)}`,
    });
  },

  async onDelete(e) {
    const { id, name } = e.currentTarget.dataset;
    const { confirm } = await wx.showModal({
      title: '删除大类',
      content: `确定删除「${name}」？其下菜品也会一并删除。`,
    });
    if (!confirm) return;
    try {
      await callCloud('category', { action: 'remove', id });
      wx.showToast({ title: '已删除' });
      this.loadCategories();
    } catch (err) {
      wx.showToast({ title: err.message || '删除失败', icon: 'none' });
    }
  },
});
