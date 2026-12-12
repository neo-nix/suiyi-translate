# 0.3.0 技术实施变更

日期：2026-12-12（Asia/Shanghai）。本版落实新的 Google 音色、点击外部关闭、中文字号和鼠标末端图标位置需求。新的在线语音需求替代旧方案“仅本地语音”的约束，零费用约束继续生效。

## 免费 Google 语音

- `providers/google-tts.ts` 构造固定 `https://translate.google.com/translate_tts` URL，仅使用 `client=tw-ob`、`ie=UTF-8`、`tl=en/zh-CN`、`q`，不使用 key、账户或收费 Cloud TTS。
- 请求不带 Cookie 或网页 referrer，禁止重定向；只接受 audio 内容，限制音频大小，验证/限流页面不会当音频播放。失败明确提示，可在设置手动切换系统声音。
- `speechChunks` 将长文本按句读/空白分为至多 180 个 Unicode 字符一段。播放器按序播放，取消会中断下载并丢弃迟到结果；停止会暂停、清空音源并释放 Blob URL。
- Chrome MV3 使用 AUDIO_PLAYBACK offscreen 文档，避免阅读网页的 media-src CSP 阻止 Blob 音频。新增 offscreen 权限，仅用于用户主动朗读。
- `GooglePlayer` 设置 HTMLAudioElement.playbackRate 和 preservesPitch=true；实时修改速度，不为每次调速重发 Google 请求。
- 后台按扩展会话、文档和播放编号隔离控制。旧窗口的停止命令不会中断另一个窗口或新一轮播放；创建播放器期间关闭窗口也不会迟到开播。
- 设置新增 speechSource，默认 google，可选 local。升级保留原有语速与主题。local 使用原先的系统本地语音过滤。

## 交互修正

- `ReadingController` 用捕获阶段 pointerdown 判断窗口外点击，依据 composedPath 识别 Shadow DOM 内部、翻译图标；外部点击关闭并取消查询/朗读。destroy 移除监听器。
- `.compact-text` 改为 15px、line-height 1.9、font-weight 400，与句子中文译文一致。
- `SelectionTrigger` 的图标坐标直接来自鼠标 pointerup 的 clientX/clientY，加少量间距并限制在视口内。选区矩形仍用于翻译窗口定位。键盘选区使用 Selection.focusNode/focusOffset 的光标矩形。
- 清理旧内容脚本时允许 chrome.runtime 已失效，修复扩展重载后的 onMessage 清理异常。

## 验证

TypeScript、104 项自动测试、四个 Vite 构建和 9 项真实接口检查通过。Chrome 实际验证正向与反向跨行图标位置、窗口外关闭、窗口内查词、中文排版、Google 原文朗读、中文译文播放操作、语速跨设置页刷新保存。声音准确率没有做声学评估。

详见 [验收记录](acceptance.md) 和 [提供方验证](provider-validation.md)。
