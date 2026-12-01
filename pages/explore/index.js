import { callCloud } from '~/api/cloud';

Page({
  data: {
    isLogin: false,
    loading: true,
    users: [],
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ value: 'explore' });
    }
    const isLogin = !!wx.getStorageSync('openid');
    this.setData({ isLogin });
    if (isLogin) {
      this.loadUsers();
    } else {
      this.setData({ loading: false, users: [] });
    }
  },

  formatError(err) {
    const msg = (err && (err.message || err.errMsg)) || '';
    if (msg.includes('FUNCTION_NOT_FOUND') || msg.includes('FunctionName')) {
      return '云函数 explore 未部署，请右键上传并部署';
    }
    return msg.slice(0, 80) || '加载失败';
  },

  async loadUsers() {
    this.setData({ loading: true });
    try {
      const res = await callCloud('explore', { action: 'listUsers' });
      if (!res || res.success === false || !Array.isArray(res.data)) {
        throw new Error((res && res.message) || '加载失败');
      }
      this.setData({ users: res.data, loading: false });
    } catch (e) {
      this.setData({ loading: false, users: [] });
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

  openUser(e) {
    const { openid, name } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/explore/profile?openid=${openid}&name=${encodeURIComponent(name || '')}`,
    });
  },
});
