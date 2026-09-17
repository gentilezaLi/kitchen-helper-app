import useToastBehavior from '~/behaviors/useToast';

Page({
  behaviors: [useToastBehavior],
  data: {
    isLogin: false,
  },

  onShow() {
    this.setData({ isLogin: !!wx.getStorageSync('openid') });
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出？菜谱数据仍保存在云端。',
      success: (res) => {
        if (!res.confirm) return;
        wx.removeStorageSync('openid');
        wx.removeStorageSync('userInfo');
        const app = getApp();
        app.globalData.userInfo = null;
        wx.showToast({ title: '已退出' });
        this.setData({ isLogin: false });
      },
    });
  },
});
