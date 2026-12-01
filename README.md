# 厨房小助手

自用微信小程序：记录菜谱、配菜库，封面图与数据保存在微信云开发。

## 功能

- 微信一键登录（头像 + 昵称）
- 菜谱大类：新建 / 重命名 / 删除（首次登录预置「家常菜」「凉菜」）
- 菜品：封面、配料清单、分步说明，每步可勾选用到的配料
- 配菜库：食材 / 调料 / 辅料，小类可自行增删改
- 参考：查看其他人的菜谱和配菜库（只读），可复制单道菜或整份配菜库
- 数据按 openid 隔离，云函数读写

## 本地启动

1. 安装依赖并构建 npm

```bash
npm install
```

打开微信开发者工具 → 导入本项目 → **工具 → 构建 npm**。

2. 开通云开发

- 开发者工具顶部 **云开发** → 开通并创建环境
- 将环境 ID 填入 [`config.js`](config.js) 的 `cloudEnv`（也可留空使用默认环境）
- 在云开发控制台创建集合：`users`、`categories`、`dishes`、`pantry_groups`、`pantry_items`（权限建议仅创建者可读写；业务写入走云函数）

3. 上传云函数

右键 `cloudfunctions/login`、`category`、`dish`、`pantry`、`explore` → **上传并部署：云端安装依赖**。

4. 预览

编译后即可在模拟器/真机调试。先到「我的」完成登录，再回「菜谱」管理大类与菜品。

## 目录结构

```text
pages/
  home/           # 菜谱大类
  pantry/         # 配菜库
  explore/        # 参考他人菜谱（只读 + 复制）
  category/       # 某大类下的菜品列表
  dish/           # 详情 / 编辑（含封面上传）
  login/          # 微信一键登录
  my/             # 我的
  setting/        # 设置 / 退出登录
cloudfunctions/
  login/
  category/
  dish/
  pantry/
  explore/
api/cloud.js      # 云函数与上传封装
```

## 数据模型（dishes 内嵌）

```js
ingredients: [{ id, name, amount, unit, sort }]
steps: [{ id, order, content, ingredientIds: [] }]
```

## 技术栈

- 微信小程序 + TDesign Miniprogram
- 微信云开发（云函数 / 云数据库 / 云存储）
