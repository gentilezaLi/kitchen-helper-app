import { callCloud } from '~/api/cloud';

Page({
  data: {
    avatarUrl: '',
    nickName: '',
    submitting: false,
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    this.setData({ avatarUrl });
  },

  onNickNameInput(e) {
    this.setData({ nickName: e.detail.value });
  },

  onNickNameBlur(e) {
    this.setData({ nickName: e.detail.value });
  },

  formatError(err) {
    if (!err) return '登录失败';
    if (typeof err === 'string') return err;
    const msg = err.message || err.errMsg || err.msg || '';
    if (msg.includes('FUNCTION_NOT_FOUND') || msg.includes('FunctionName')) {
      return '云函数 login 未部署，请先上传';
    }
    if (msg.includes('env check invalid') || msg.includes('Environment')) {
      return '云环境 ID 不对，请检查 config.js';
    }
    if (msg.includes('not found collection') || msg.includes('Db or Table not exist')) {
      return '请先创建 users / categories 集合';
    }
    return msg.slice(0, 80) || '登录失败，请看调试器 Console';
  },

  /** 兼容我们自己的返回，以及微信默认云函数模板返回 */
  normalizeLoginResult(res) {
    if (!res || typeof res !== 'object') return null;
    if (res.data && res.data.openid) {
      return {
        openid: res.data.openid,
        nickName: res.data.nickName || '厨房达人',
        avatarUrl: res.data.avatarUrl || '',
      };
    }
    if (res.openid) {
      return {
        openid: res.openid,
        nickName: (res.nickName || this.data.nickName || '').trim() || '厨房达人',
        avatarUrl: res.avatarUrl || '',
      };
    }
    return null;
  },

  async uploadAvatar(localPath) {
    try {
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath: `avatars/${Date.now()}.jpg`,
        filePath: localPath,
      });
      return uploadRes.fileID;
    } catch (e) {
      console.warn('头像上传失败，继续登录', e);
      return '';
    }
  },

  async onLogin() {
    if (this.data.submitting) return;
    const { avatarUrl, nickName } = this.data;
    this.setData({ submitting: true });
    wx.showLoading({ title: '登录中', mask: true });

    try {
      if (!wx.cloud) {
        throw new Error('当前基础库不支持云开发');
      }

      let finalAvatar = '';
      if (avatarUrl && avatarUrl.startsWith('cloud://')) {
        finalAvatar = avatarUrl;
      } else if (avatarUrl) {
        finalAvatar = await this.uploadAvatar(avatarUrl);
      }

      const res = await callCloud('login', {
        nickName: (nickName || '').trim() || '厨房达人',
        avatarUrl: finalAvatar || '',
      });
      console.log('login 云函数返回', res);

      const user = this.normalizeLoginResult(res);
      if (!user) {
        throw new Error(
          `返回异常: ${JSON.stringify(res).slice(0, 120)}。请右键 cloudfunctions/login 重新「上传并部署：云端安装依赖」`,
        );
      }

      wx.setStorageSync('openid', user.openid);
      wx.setStorageSync('userInfo', {
        nickName: user.nickName,
        avatarUrl: user.avatarUrl || finalAvatar || '',
      });

      const app = getApp();
      app.globalData.userInfo = {
        nickName: user.nickName,
        avatarUrl: user.avatarUrl || finalAvatar || '',
        openid: user.openid,
      };

      wx.hideLoading();
      wx.showToast({ title: '登录成功' });
      setTimeout(() => {
        wx.navigateBack({
          fail: () => wx.switchTab({ url: '/pages/home/index' }),
        });
      }, 400);
    } catch (e) {
      console.error('登录失败详情', e);
      wx.hideLoading();
      this.setData({ submitting: false });
      wx.showModal({
        title: '登录失败',
        content: this.formatError(e),
        showCancel: false,
      });
    }
  },
});
