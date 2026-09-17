import { callCloud, uploadFile } from '~/api/cloud';

function genId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

Page({
  data: {
    id: '',
    categoryId: '',
    categoryName: '',
    loading: false,
    saving: false,
    name: '',
    remark: '',
    coverFileId: '',
    coverFiles: [],
    ingredients: [],
    steps: [],
  },

  async onLoad(query) {
    const id = query.id || '';
    const categoryId = query.categoryId || '';
    const categoryName = decodeURIComponent(query.categoryName || '');
    this.setData({ id, categoryId, categoryName });

    if (id) {
      wx.setNavigationBarTitle({ title: '编辑菜品' });
      await this.loadDish(id);
    } else {
      wx.setNavigationBarTitle({ title: '新建菜品' });
      this.setData({
        ingredients: [{ id: genId('ing'), name: '', amount: '', unit: '', sort: 0 }],
        steps: [{ id: genId('step'), order: 1, content: '', ingredientIds: [] }],
      });
    }
  },

  async loadDish(id) {
    this.setData({ loading: true });
    try {
      const res = await callCloud('dish', { action: 'get', id });
      const dish = res.data;
      const coverFiles = dish.coverFileId
        ? [{ url: dish.coverFileId, name: 'cover', type: 'image', status: 'done' }]
        : [];
      this.setData({
        loading: false,
        categoryId: dish.categoryId,
        name: dish.name,
        remark: dish.remark || '',
        coverFileId: dish.coverFileId || '',
        coverFiles,
        ingredients: dish.ingredients && dish.ingredients.length
          ? dish.ingredients
          : [{ id: genId('ing'), name: '', amount: '', unit: '', sort: 0 }],
        steps: dish.steps && dish.steps.length
          ? dish.steps
          : [{ id: genId('step'), order: 1, content: '', ingredientIds: [] }],
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  onNameChange(e) {
    this.setData({ name: e.detail.value });
  },

  onRemarkChange(e) {
    this.setData({ remark: e.detail.value });
  },

  async onCoverAdd(e) {
    const { files } = e.detail;
    const file = files[files.length - 1];
    if (!file || !file.url) return;
    wx.showLoading({ title: '上传中' });
    try {
      const ext = (file.url.match(/\.\w+$/) || ['.jpg'])[0];
      const cloudPath = `covers/${Date.now()}${ext}`;
      const fileID = await uploadFile(cloudPath, file.url);
      this.setData({
        coverFileId: fileID,
        coverFiles: [{ url: fileID, name: 'cover', type: 'image', status: 'done' }],
      });
      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '上传失败', icon: 'none' });
    }
  },

  onCoverRemove() {
    this.setData({ coverFileId: '', coverFiles: [] });
  },

  onIngFieldChange(e) {
    const { index, field } = e.currentTarget.dataset;
    const value = e.detail.value;
    const key = `ingredients[${index}].${field}`;
    this.setData({ [key]: value });
  },

  addIngredient() {
    const ingredients = this.data.ingredients.concat({
      id: genId('ing'),
      name: '',
      amount: '',
      unit: '',
      sort: this.data.ingredients.length,
    });
    this.setData({ ingredients });
  },

  removeIngredient(e) {
    const { index } = e.currentTarget.dataset;
    const removed = this.data.ingredients[index];
    const ingredients = this.data.ingredients.filter((_, i) => i !== index);
    const steps = this.data.steps.map((step) => ({
      ...step,
      ingredientIds: (step.ingredientIds || []).filter((id) => id !== removed.id),
    }));
    this.setData({
      ingredients: ingredients.length
        ? ingredients
        : [{ id: genId('ing'), name: '', amount: '', unit: '', sort: 0 }],
      steps,
    });
  },

  onStepContentChange(e) {
    const { index } = e.currentTarget.dataset;
    this.setData({ [`steps[${index}].content`]: e.detail.value });
  },

  onStepIngChange(e) {
    const { index } = e.currentTarget.dataset;
    this.setData({ [`steps[${index}].ingredientIds`]: e.detail.value });
  },

  addStep() {
    const steps = this.data.steps.concat({
      id: genId('step'),
      order: this.data.steps.length + 1,
      content: '',
      ingredientIds: [],
    });
    this.setData({ steps });
  },

  removeStep(e) {
    const { index } = e.currentTarget.dataset;
    let steps = this.data.steps.filter((_, i) => i !== index);
    steps = steps.map((step, i) => ({ ...step, order: i + 1 }));
    this.setData({
      steps: steps.length
        ? steps
        : [{ id: genId('step'), order: 1, content: '', ingredientIds: [] }],
    });
  },

  async onSave() {
    const { id, categoryId, name, remark, coverFileId, ingredients, steps, saving } = this.data;
    if (saving) return;
    if (!(name || '').trim()) {
      wx.showToast({ title: '请填写菜名', icon: 'none' });
      return;
    }
    if (!categoryId && !id) {
      wx.showToast({ title: '缺少大类', icon: 'none' });
      return;
    }

    this.setData({ saving: true });
    const payload = {
      name: name.trim(),
      remark,
      coverFileId,
      ingredients,
      steps,
    };

    try {
      if (id) {
        await callCloud('dish', { action: 'update', id, ...payload });
      } else {
        await callCloud('dish', { action: 'create', categoryId, ...payload });
      }
      wx.showToast({ title: '已保存' });
      setTimeout(() => wx.navigateBack(), 500);
    } catch (e) {
      wx.showToast({ title: e.message || '保存失败', icon: 'none' });
      this.setData({ saving: false });
    }
  },
});
