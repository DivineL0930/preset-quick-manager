直接复制下面这段内容，在你的 GitHub 仓库页面点击 **Add file** → **Create new file**，文件名填 `README.md`，粘贴进去后点击右上角 **Commit changes** 即可。

```markdown
# 预设快速查看与清理器 (Preset Quick Manager)

一款适用于 SillyTavern（酒馆 / TauriTavern）的轻量级前端扩展，用于快速浏览、核对和批量清理各类预设。

## ✨ 主要功能

- **多类型预设支持**：支持切换管理聊天补全（Chat Completion）、文本补全（Text Completion）、指令模式（Instruct）、上下文模板（Context）以及系统提示词（System Prompt）。
- **双入口快捷访问**：同时在 **对话补全预设区** 下方和 **扩展面板** 中显示，两边操作自动同步，无需来回切页面。
- **快速内容预览**：
  - 点击预设名称或右侧眼睛图标，无需切换当前预设即可直接弹窗查看内容。
  - 聊天补全预设自动解析温度、Top P、上下文上限等核心参数，并按顺序折叠列出所有提示词条目及开/关状态。
  - 支持一键切换查看原始 JSON，并支持一键复制。
- **单删与批量清理**：支持关键词搜索筛选、全选/取消全选，可在预览弹窗内直接删除当前预设，也可在列表内批量删除（带二次确认与“当前使用”防误删提醒）。
- **移动端适配**：优化了手机端弹窗安全区与显示高度，并兼容各类自定义美化主题。

## 📦 安装方法

### 方法一：酒馆内一键安装（推荐）
1. 打开 SillyTavern，点击顶部导航栏的 **扩展（积木/拼图图标）**。
2. 点击 **安装扩展（Install Extension）**。
3. 粘贴以下仓库链接并点击安装：
   ```text
   [https://github.com/DivineL0930/preset-quick-manager](https://github.com/DivineL0930/preset-quick-manager)

```

4. 安装完成后刷新页面即可使用。

### 方法二：手动安装

1. 点击页面右上角绿色 **Code** 按钮，选择 **Download ZIP** 下载压缩包并解压。
2. 将解压后的文件夹放入酒馆目录：`SillyTavern/public/scripts/extensions/third-party/` 下（确保文件夹内直接包含 `manifest.json`、`index.js` 和 `style.css`）。
3. 重启或强制刷新酒馆页面。

## 📝 注意事项

* 删除操作会永久移除对应的预设文件且无法撤销，批量删除前请仔细核对名称。
* 如果删除了当前正在使用的预设，建议刷新一次酒馆页面以重置下拉框状态。

```

```
