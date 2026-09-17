import { callCloud } from '~/api/cloud';

Page({
  data: {
    loading: true,
    categories: [],
    isLogin: false,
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
      this.setData({ loading: false, categories: [] });
    }
  },

  formatError(err) {
    if (!err) return '操作失败';
    const msg = err.message || err.errMsg || '';
    if (msg.includes('FUNCTION_NOT_FOUND') || msg.includes('FunctionName')) {
      return '云函数 category 未部署，请右键上传';
    }
    return msg.slice(0, 80) || '操作失败';
  },

  async loadCategories() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('category', { action: 'list' });
      console.log('category list 返回', res);
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '加载大类失败');
      }
      // 默认模板没有 data 数组
      if (!Array.isArray(res.data)) {
        throw new Error('category 云函数未更新，请重新「上传并部署：云端安装依赖」');
      }
      this.setData({ categories: res.data, loading: false });
    } catch (e) {
      console.error('加载大类失败', e);
      this.setData({ loading: false, categories: [] });
      wx.showModal({
        title: '加载失败',
        content: this.formatError(e),
        showCancel: false,
      });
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
      formVisible: true,
      formMode: 'create',
      editingId: '',
      inputName: '',
    });
  },

  openRename(e) {
    const { id, name } = e.currentTarget.dataset;
    this.setData({
      formVisible: true,
      formMode: 'rename',
      editingId: id,
      inputName: name || '',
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
      console.log('category save 返回', res);

      if (!res || res.success === false) {
        throw new Error((res && res.message) || '保存失败');
      }
      if (formMode === 'create' && !(res.data && res.data._id)) {
        throw new Error('创建失败：请重新上传 category 云函数（云端安装依赖）');
      }

      wx.hideLoading();
      wx.showToast({ title: '已保存' });
      this.setData({ formVisible: false, inputName: '', submitting: false });
      this.loadCategories();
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
      wx.showModal({
        title: '删除失败',
        content: this.formatError(err),
        showCancel: false,
      });
    }
  },
});
