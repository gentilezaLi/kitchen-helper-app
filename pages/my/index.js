import useToastBehavior from '~/behaviors/useToast';

Page({
  behaviors: [useToastBehavior],

  data: {
    isLogin: false,
    userInfo: {},
    settingList: [
      { name: '广告', icon: 'discount', type: 'ad', url: '/pages/ad/hotel' },
      { name: '设置', icon: 'setting', type: 'setting', url: '/pages/setting/index' },
    ],
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ value: 'my' });
    }
    const openid = wx.getStorageSync('openid');
    const userInfo = wx.getStorageSync('userInfo') || {};
    this.setData({
      isLogin: !!openid,
      userInfo,
    });
  },

  onLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  onEleClick(e) {
    const { name, url } = e.currentTarget.dataset.data;
    if (url) {
      wx.navigateTo({ url });
      return;
    }
    this.onShowToast('#t-toast', name);
  },
});
