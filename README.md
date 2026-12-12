# 随译 · 划词翻译 0.3.1

**划词即译，阅读继续。**

仓库名称：`suiyi-translate`。面向英文阅读的轻量划词翻译浏览器扩展。

选中英文，鼠标松开处自动出现「译」图标。整句保留在左侧，点击英文单词在右侧展开中文词义和英美音标。默认使用免费 Google Translate 在线语音，语速自动保存。

构建后，将 `dist` 目录作为已解压扩展加载到 Chrome。工具栏图标打开设置，无需逐站启用。

- 正向、反向及跨行选句，翻译图标都跟随鼠标松开位置。
- 翻译窗口紧邻选区；点击窗口外关闭，窗口内可连续查词、复制、调速。
- 右侧中文词义与左侧句子译文均为 15px、常规字重，英文详解和例句按需展开。
- Google Translate 免费网页语音支持中英文；播放器调速并保持音调，可在设置中改用系统本地语音。Google 语音不可用时明确提示，不悄悄换音色。
- 翻译和词典继续使用免费来源。无计费账号、无密钥、无订阅、无付费回退。

[安装与使用](docs/installation.md) · [0.3.1 安装包](releases/suiyi-translate-0.3.1.zip) · [验收记录](docs/acceptance.md) · [技术变更](docs/changes-0.3.1.md)

## 开发

Node.js 22.12+：

```bash
npm ci
npm run typecheck
npm run test
npm run build
```

`npm run preview` 启动本地验收页；`npm run smoke` 调用真实免费翻译、词典及 Google 中英文语音，更新 [验证结果](docs/provider-smoke.json)。自动测试不访问外网。

已完成 macOS Chrome 实测、自动测试及 9 项真实接口检查。支持普通 HTTP/HTTPS 顶层网页；免费在线服务会受网络、限流和额度影响。边界见[验收记录](docs/acceptance.md)。
