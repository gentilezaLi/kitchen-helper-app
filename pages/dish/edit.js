import { callCloud, uploadFile } from '~/api/cloud';

function genId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

/** 按配菜库分类分组展示 */
function buildIngredientGroups(ingredients = []) {
  const map = {};
  const order = [];
  ingredients.forEach((item) => {
    const key = item.groupId || item.groupName || '其他';
    if (!map[key]) {
      map[key] = {
        groupId: item.groupId || '',
        groupName: item.groupName || '其他',
        items: [],
      };
      order.push(key);
    }
    map[key].items.push(item);
  });
  return order.map((key) => map[key]);
}

Page({
  data: {
    id: '',
    categoryId: '',
    categoryName: '',
    loading: false,
    saving: false,
    name: '',
    coverFileId: '',
    coverFiles: [],
    ingredients: [],
    ingredientGroups: [],
    steps: [],
    pantryVisible: false,
    pantryLoading: false,
    pantrySections: [],
    selectedPantryIds: [],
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
        ingredients: [],
        ingredientGroups: [],
        steps: [{ id: genId('step'), order: 1, content: '', ingredientIds: [] }],
      });
    }
  },

  syncIngredientGroups(ingredients) {
    const list = ingredients || this.data.ingredients || [];
    this.setData({
      ingredients: list,
      ingredientGroups: buildIngredientGroups(list),
    });
  },

  async loadDish(id) {
    this.setData({ loading: true });
    try {
      const res = await callCloud('dish', { action: 'get', id });
      const dish = res.data;
      const coverFiles = dish.coverFileId
        ? [{ url: dish.coverFileId, name: 'cover', type: 'image', status: 'done' }]
        : [];
      const ingredients = (dish.ingredients || []).filter((item) => item && item.name);
      const steps =
        dish.steps && dish.steps.length
          ? dish.steps
          : [{ id: genId('step'), order: 1, content: '', ingredientIds: [] }];
      this.setData({
        loading: false,
        categoryId: dish.categoryId,
        name: dish.name,
        coverFileId: dish.coverFileId || '',
        coverFiles,
        steps,
      });
      this.syncIngredientGroups(ingredients);
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  onNameChange(e) {
    this.setData({ name: e.detail.value });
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

  async openPantryPicker() {
    this.setData({ pantryVisible: true, pantryLoading: true });
    try {
      const res = await callCloud('pantry', { action: 'listAll' });
      if (!res || res.success === false || !Array.isArray(res.data)) {
        throw new Error((res && res.message) || '配菜库加载失败，请确认 pantry 云函数已部署');
      }

      const selectedSet = {};
      (this.data.ingredients || []).forEach((ing) => {
        if (ing.pantryItemId) selectedSet[ing.pantryItemId] = true;
        else if (ing.name) selectedSet[`name:${ing.name}`] = true;
      });

      const pantrySections = res.data.map((group) => ({
        groupId: group._id,
        groupName: group.name,
        items: (group.items || []).map((item) => {
          const selected = !!(selectedSet[item._id] || selectedSet[`name:${item.name}`]);
          return {
            id: item._id,
            name: item.name,
            groupId: group._id,
            groupName: group.name,
            selected,
          };
        }),
      }));

      const selectedPantryIds = [];
      pantrySections.forEach((section) => {
        section.items.forEach((item) => {
          if (item.selected) selectedPantryIds.push(item.id);
        });
      });

      this.setData({
        pantrySections,
        selectedPantryIds,
        pantryLoading: false,
      });
    } catch (e) {
      this.setData({ pantryLoading: false, pantryVisible: false });
      wx.showModal({
        title: '打开失败',
        content: e.message || '请先部署 pantry 云函数并创建配菜库数据',
        showCancel: false,
      });
    }
  },

  closePantryPicker() {
    this.setData({ pantryVisible: false });
  },

  onPantryVisibleChange(e) {
    this.setData({ pantryVisible: !!e.detail.visible });
  },

  togglePantryItem(e) {
    const { sectionIndex, itemIndex } = e.currentTarget.dataset;
    const key = `pantrySections[${sectionIndex}].items[${itemIndex}].selected`;
    const current = this.data.pantrySections[sectionIndex].items[itemIndex].selected;
    this.setData({ [key]: !current }, () => {
      const selectedPantryIds = [];
      this.data.pantrySections.forEach((section) => {
        section.items.forEach((item) => {
          if (item.selected) selectedPantryIds.push(item.id);
        });
      });
      this.setData({ selectedPantryIds });
    });
  },

  confirmPantryPicker() {
    const oldMap = {};
    (this.data.ingredients || []).forEach((ing) => {
      if (ing.pantryItemId) oldMap[ing.pantryItemId] = ing;
      else if (ing.name) oldMap[`name:${ing.name}`] = ing;
    });

    const next = [];
    this.data.pantrySections.forEach((section) => {
      section.items.forEach((item) => {
        if (!item.selected) return;
        const prev = oldMap[item.id] || oldMap[`name:${item.name}`];
        next.push({
          id: (prev && prev.id) || genId('ing'),
          name: item.name,
          amount: '',
          unit: '',
          sort: next.length,
          groupId: item.groupId,
          groupName: item.groupName,
          pantryItemId: item.id,
        });
      });
    });

    const keepIds = {};
    next.forEach((item) => {
      keepIds[item.id] = true;
    });
    const steps = (this.data.steps || []).map((step) => ({
      ...step,
      ingredientIds: (step.ingredientIds || []).filter((id) => keepIds[id]),
    }));

    this.setData({ pantryVisible: false, steps });
    this.syncIngredientGroups(next);
  },

  onStepContentChange(e) {
    const { index } = e.currentTarget.dataset;
    this.setData({ [`steps[${index}].content`]: e.detail.value });
  },

  toggleStepIngredient(e) {
    const { stepIndex, ingId } = e.currentTarget.dataset;
    const index = Number(stepIndex);
    const step = this.data.steps[index];
    if (!step || !ingId) return;
    const ids = (step.ingredientIds || []).slice();
    const pos = ids.indexOf(ingId);
    if (pos > -1) ids.splice(pos, 1);
    else ids.push(ingId);
    this.setData({ [`steps[${index}].ingredientIds`]: ids });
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
    const { id, categoryId, name, coverFileId, ingredients, steps, saving } = this.data;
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
      remark: '',
      coverFileId,
      ingredients: (ingredients || []).filter((item) => item.name),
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
