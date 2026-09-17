import { callCloud } from '~/api/cloud';

Page({
  data: {
    loading: true,
    itemsLoading: false,
    groups: [],
    items: [],
    isLogin: false,
    activeGroupId: '',
    activeGroupName: '',
    formVisible: false,
    formMode: 'createGroup',
    editingId: '',
    inputName: '',
    submitting: false,
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ value: 'pantry' });
    }
    const isLogin = !!wx.getStorageSync('openid');
    this.setData({ isLogin });
    if (isLogin) {
      this.loadGroups();
    } else {
      this.setData({
        loading: false,
        groups: [],
        items: [],
        activeGroupId: '',
        activeGroupName: '',
      });
    }
  },

  formatError(err) {
    if (!err) return '操作失败';
    const msg = err.message || err.errMsg || '';
    if (msg.includes('FUNCTION_NOT_FOUND') || msg.includes('FunctionName')) {
      return '云函数 pantry 未部署，请右键上传并部署';
    }
    return msg.slice(0, 80) || '操作失败';
  },

  async loadGroups() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('pantry', { action: 'listGroups' });
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '加载分类失败');
      }
      const groups = Array.isArray(res.data) ? res.data : [];
      let { activeGroupId } = this.data;
      const stillExists = groups.some((g) => g._id === activeGroupId);
      if (!stillExists) {
        activeGroupId = groups[0] ? groups[0]._id : '';
      }
      const active = groups.find((g) => g._id === activeGroupId);
      this.setData({
        groups,
        activeGroupId,
        activeGroupName: active ? active.name : '',
        loading: false,
      });
      if (activeGroupId) {
        this.loadItems(activeGroupId);
      } else {
        this.setData({ items: [] });
      }
    } catch (e) {
      this.setData({ loading: false, groups: [], items: [] });
      wx.showModal({
        title: '加载失败',
        content: this.formatError(e),
        showCancel: false,
      });
    }
  },

  async loadItems(groupId) {
    if (!groupId) {
      this.setData({ items: [], itemsLoading: false });
      return;
    }
    this.setData({ itemsLoading: true });
    try {
      const res = await callCloud('pantry', { action: 'listItems', groupId });
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '加载失败');
      }
      this.setData({ items: Array.isArray(res.data) ? res.data : [], itemsLoading: false });
    } catch (e) {
      this.setData({ items: [], itemsLoading: false });
      wx.showToast({ title: this.formatError(e), icon: 'none' });
    }
  },

  onSideChange(e) {
    const id = e.currentTarget.dataset.id;
    const active = this.data.groups.find((g) => g._id === id);
    this.setData({
      activeGroupId: id,
      activeGroupName: active ? active.name : '',
    });
    this.loadItems(id);
  },

  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  openCreateGroup() {
    if (!this.data.isLogin) {
      this.goLogin();
      return;
    }
    this.setData({
      formVisible: true,
      formMode: 'createGroup',
      editingId: '',
      inputName: '',
    });
  },

  openRenameGroup() {
    const { activeGroupId, activeGroupName } = this.data;
    if (!activeGroupId) return;
    this.setData({
      formVisible: true,
      formMode: 'renameGroup',
      editingId: activeGroupId,
      inputName: activeGroupName || '',
    });
  },

  openCreateItem() {
    if (!this.data.activeGroupId) {
      wx.showToast({ title: '请先选择或新建分类', icon: 'none' });
      return;
    }
    this.setData({
      formVisible: true,
      formMode: 'createItem',
      editingId: '',
      inputName: '',
    });
  },

  openRenameItem(e) {
    const { id, name } = e.currentTarget.dataset;
    this.setData({
      formVisible: true,
      formMode: 'renameItem',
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
    const { formMode, inputName, editingId, activeGroupId } = this.data;
    const name = (inputName || '').trim();
    if (!name) {
      wx.showToast({ title: '请输入名称', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '保存中', mask: true });
    try {
      let res;
      if (formMode === 'createGroup') {
        res = await callCloud('pantry', { action: 'createGroup', name });
      } else if (formMode === 'renameGroup') {
        res = await callCloud('pantry', { action: 'updateGroup', id: editingId, name });
      } else if (formMode === 'createItem') {
        res = await callCloud('pantry', { action: 'createItem', groupId: activeGroupId, name });
      } else {
        res = await callCloud('pantry', { action: 'updateItem', id: editingId, name });
      }
      if (!res || res.success === false) {
        throw new Error((res && res.message) || '保存失败');
      }
      wx.hideLoading();
      wx.showToast({ title: '已保存' });
      const nextGroupId = formMode === 'createGroup' && res.data ? res.data._id : activeGroupId;
      this.setData({
        formVisible: false,
        inputName: '',
        submitting: false,
        activeGroupId: nextGroupId,
      });
      if (formMode === 'createGroup' || formMode === 'renameGroup') {
        await this.loadGroups();
      } else {
        await this.loadItems(nextGroupId);
      }
    } catch (e) {
      wx.hideLoading();
      this.setData({ submitting: false });
      wx.showModal({
        title: '保存失败',
        content: this.formatError(e),
        showCancel: false,
      });
    }
  },

  async onDeleteGroup() {
    const { activeGroupId, activeGroupName } = this.data;
    if (!activeGroupId) return;
    const { confirm } = await wx.showModal({
      title: '删除分类',
      content: `确定删除「${activeGroupName}」？其下小类也会一并删除。`,
    });
    if (!confirm) return;
    try {
      await callCloud('pantry', { action: 'removeGroup', id: activeGroupId });
      wx.showToast({ title: '已删除' });
      this.setData({ activeGroupId: '' });
      this.loadGroups();
    } catch (err) {
      wx.showModal({
        title: '删除失败',
        content: this.formatError(err),
        showCancel: false,
      });
    }
  },

  async onDeleteItem(e) {
    const { id, name } = e.currentTarget.dataset;
    const { confirm } = await wx.showModal({
      title: '删除小类',
      content: `确定删除「${name}」？`,
    });
    if (!confirm) return;
    try {
      await callCloud('pantry', { action: 'removeItem', id });
      wx.showToast({ title: '已删除' });
      this.loadItems(this.data.activeGroupId);
    } catch (err) {
      wx.showToast({ title: this.formatError(err), icon: 'none' });
    }
  },
});
