# 0.2.0 技术实施变更（历史）

现行版本新增 Google 音色与关闭/图标交互，见 [0.3.0 技术变更](changes-0.3.0.md)。

日期：2026-12-12（Asia/Shanghai）。本文件是现行实现说明，替代原 0.1.0 方案中的手动激活、站点授权、释义展示和窗口定位设计。原方案保留作历史记录。

## 需求与实现

| 用户需求 | 实现与关键文件 |
| --- | --- |
| 普通网页选中英文自动出现图标 | Manifest 静态 content_scripts 覆盖 HTTP/HTTPS 顶层页；SelectionTrigger 在 pointerup 后显示 32px 图标，点击才构造控制器及请求网络。支持键盘选区。 |
| 取消逐站启用限制 | 删除 enabledOrigins、站点开关及可选权限流程；安装/启动时注入已有普通标签，迁移时注销 margin-site-* 历史动态脚本；保留语速及主题。 |
| 中文单词释义与音标 | youdao.ts 解析 ec 词典的中文词性、简明释义及英美音标；按明确词形映射处理 maps 等；plumbing 保留名词。 |
| 保留整句，单词旁展开 | 左侧句子状态独立，右侧词卡与查询历史独立；展开英文详解才调用 Free Dictionary，例句单独标注；详细释义可递进查词。 |
| 窗口紧贴选区 | position.ts 快照选区最近一行矩形，优先下方，底部不足则上方，10px 间距；水平夹在视口内，剩余空间限制窗口高度；ResizeObserver 随内容变化重新计算。 |
| 零费用且整句可用 | Google 网页无密钥适配器；失败/约 3 秒不可达时使用 MyMemory 匿名免费查询，UTF-8 分段不超过 480 字节；额度错误明确提示。无付费账号或服务。 |
| 保存语速 | 继续使用 chrome.storage.local，同一配置正常重启后读取；本地语音过滤 localService=true。 |

## 请求路径

内容脚本 → 校验过的运行时消息 → 后台请求管理/缓存 → 固定免费服务路径。

- Google：`https://translate.googleapis.com/translate_a/single`，固定 `client=gtx`，无 key。
- MyMemory：`https://api.mymemory.translated.net/get`，仅 `q`、`langpair=en|zh-CN`；匿名免费额度用尽即报错，不请求升级或购买。
- 有道：`https://dict.youdao.com/jsonapi`，仅 `q`；无登录凭证。
- Free Dictionary：`https://api.dictionaryapi.dev/api/v2/entries/en/{word}`。

请求 credentials=omit、禁止重定向、不带网页 referrer；原句、词义全部以文本节点渲染。Manifest 全站权限用于实现默认划词，后台仍只允许固定免费接口，不提供任意 URL 代理。

翻译缓存以 free-translation-v2 为键前缀；中英词典缓存为 bilingual-v2；英文详解单独缓存。旧 Google 缓存及旧纯英文词典结果不会冒充新的中文词卡。

句子和单词各有请求版本、取消与迟到结果过滤；切词或关闭后，旧英文详情不能覆盖新词卡。单独选词优先使用词典结果填充中文，减少不必要的整句翻译消耗。

## 验证与交付

执行 `npm run typecheck`、`npm run test`、`npm run build`、`npm run smoke`。当前 84 项自动测试和 7 项真实接口检查通过。实际 Chrome 已验证自动图标、中文词义、选区下方/上方定位、150% 页面缩放边界、免费翻译备用来源、语速跨刷新保存、本地朗读及移除站点设置。

构建目录为 `dist`，安装包为 `releases/margin-translate-0.2.0.zip`。完整操作证据和未测范围见 [acceptance.md](acceptance.md)，网络结果见 [provider-smoke.json](provider-smoke.json)。
