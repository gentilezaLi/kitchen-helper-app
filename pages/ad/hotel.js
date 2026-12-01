import { AD_HOTELS } from '~/mock/adHotels';

Page({
  data: {
    walk10: true,
    nightOnly: true,
    hotels: [],
    dialogVisible: false,
    current: null,
    confirmBtn: {
      content: '确认下单',
      variant: 'base',
      theme: 'primary',
    },
    cancelBtn: {
      content: '取消',
      variant: 'outline',
      theme: 'default',
    },
  },

  onLoad() {
    this.applyFilter();
  },

  applyFilter() {
    const { walk10, nightOnly } = this.data;
    const hotels = AD_HOTELS.filter((item) => {
      if (walk10 && item.walkMin > 10) return false;
      if (nightOnly && !item.nightOnly) return false;
      return true;
    });
    this.setData({ hotels });
  },

  toggleWalk() {
    this.setData({ walk10: !this.data.walk10 }, () => this.applyFilter());
  },

  toggleNight() {
    this.setData({ nightOnly: !this.data.nightOnly }, () => this.applyFilter());
  },

  openLock(e) {
    const { id } = e.currentTarget.dataset;
    const current = AD_HOTELS.find((item) => item.id === id) || null;
    this.setData({ current, dialogVisible: true });
  },

  closeDialog() {
    this.setData({ dialogVisible: false });
  },

  onDialogVisibleChange(e) {
    this.setData({ dialogVisible: !!e.detail.visible });
  },

  confirmLock() {
    const hotel = this.data.current;
    this.setData({ dialogVisible: false });
    if (!hotel) return;

    wx.navigateToMiniProgram({
      appId: 'wxde8ac0a21135c07d',
      path: 'index/pages/h5/h5?f_token=1&weburl=' + encodeURIComponent(hotel.meituanUrl),
      fail: () => {
        wx.setClipboardData({
          data: hotel.meituanUrl,
          success: () => {
            wx.showToast({
              title: '已复制美团下单链接',
              icon: 'none',
            });
          },
        });
      },
    });
  },
});
