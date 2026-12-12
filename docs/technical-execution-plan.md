> 现行版本为随译 0.3.1，品牌与设置页调整见 [0.3.1 变更](changes-0.3.1.md)。下文保留历史方案。

# 轻量划词翻译扩展：技术执行方案

> 现行版本 0.3.0：按用户新要求改用免费 Google Translate 在线语音，另可选本地语音；增加外部点击关闭、鼠标末端图标及统一中文字号。参见 [0.3.0 技术变更](./changes-0.3.0.md)。下文关于“仅本地语音”的约束为历史设计，已被本轮需求替代。


> 历史 0.1.0 方案。2026-12-12 的新需求已在 0.2.0 实施：全站自动划词、取消逐站启用、优先中文词义、窗口跟随选区及免费翻译备用通道。现行实现以 [0.2.0 技术实施变更](./changes-0.2.0.md) 和 [最新验收记录](./acceptance.md) 为准；下文的旧站点授权设计已被替代。


- 编写日期：2026-12-12
- 状态：v0.1.0 已实施；55 项自动测试通过，macOS Chrome 完成实际功能验证。完整结果与未测项目见 [验收记录](./acceptance.md)。
- 对应需求：[产品与范围方案](./implementation-plan.md)。本文件将其细化为可以逐项实施的技术任务。
- 交付目标：可在本机 Chrome / Edge 加载的 Manifest V3 扩展。

## 1. 必须遵守的约束

### 1.1 零服务费用

1. 不创建计费项目，不绑定支付方式，不开通订阅，不依赖试用赠金。
2. 不接入 Google Cloud Translation、收费 TTS、收费大模型或收费代理服务。
3. 不提供 API 密钥输入框，不内置他人的密钥，不请求收费服务的凭据。
4. 免费接口不可用或限流时显示错误，保留已有结果，不自动转向付费接口。
5. 本机运行，不部署服务器，不开通商店发布账号。
6. 仅使用本地系统语音。对应语音缺失时提示，不使用远程语音兜底。

“无需密钥”不自动等于“可长期免费使用”：第一阶段必须核查服务的免费条件、目标网络可达性和真实响应。免费服务未来的可用性不保证。

### 1.2 功能边界

首版必须支持：英文选区翻译成中文、整句固定保留、原文与英文释义点击查词、音标与词性、单词前后查询记录、原文/译文/单词朗读、语速持久化、深浅主题、面板拖动。

首版支持普通 HTML 网页。PDF、OCR、全文翻译、跨域 iframe、中文分词查词、生词本、云同步及其他扩展的弹窗不在本轮范围内。只在顶层页面注入。

## 2. 技术选型

| 层次 | 技术 | 实施决定 |
| --- | --- | --- |
| 扩展规范 | Manifest V3 | action、后台 Service Worker、动态内容脚本、options 页面 |
| 语言 | TypeScript | strict 模式，消息和第三方数据均做运行时校验 |
| 构建 | Vite | 内容脚本、后台、设置页面分别构建，避免错误共享 chunk |
| 界面 | 原生 DOM + CSS | 不引入 React/Vue；按区域增量更新 |
| 样式隔离 | Shadow DOM | CSS 内联到 shadow root，无需从网页加载扩展资源 |
| 分词 | Intl.Segmenter | 英文词边界；技术标识符保持完整 |
| 后台请求 | fetch + AbortController | 固定提供方、超时、独立取消、有限缓存 |
| 朗读 | speechSynthesis | 只选择 localService 为 true 的本地语音 |
| 设置 | chrome.storage.local | 版本化保存，后台统一读写 |
| 查询缓存 | chrome.storage.session | 跨后台休眠保留，浏览器会话结束清除 |
| 测试 | Vitest + 真实扩展验证 | 自动测试核心状态与错误处理，真实浏览器检查扩展能力 |

开发环境：Node.js 22.12+、npm、支持上述能力的当前稳定版 Chrome / Edge。安装时锁定实际依赖版本，提交 package-lock.json；不在文档中虚构尚未安装的版本号。

## 3. 工程目录与构建产物

```text
.
├── docs/
│   ├── implementation-plan.md
│   ├── technical-execution-plan.md
│   ├── provider-validation.md       # 阶段 1 实测后创建
│   ├── acceptance.md                # 阶段 5 实测后创建
│   └── installation.md
├── public/
│   ├── manifest.json
│   └── icons/
├── src/
│   ├── background/
│   │   ├── index.ts                 # 安装、action、右键、消息入口
│   │   ├── inject.ts                # 单次注入、动态站点注册
│   │   ├── router.ts                # 校验消息并分发
│   │   └── request-manager.ts       # 队列、超时、取消
│   ├── content/
│   │   ├── index.ts                 # 注入幂等、生命周期
│   │   ├── selection.ts             # 选区、按钮定位、可编辑区域排除
│   │   ├── tokenize.ts              # 英文分词与技术标识符
│   │   └── controller.ts            # 句子/词条状态与界面协调
│   ├── ui/
│   │   ├── panel.ts                 # shadow root、面板结构
│   │   ├── sentence.ts              # 原文与译文
│   │   ├── dictionary.ts            # 词条、音标、释义、查询记录
│   │   ├── speech-controls.ts
│   │   └── styles.css
│   ├── providers/
│   │   ├── translation.ts           # 翻译接口定义
│   │   ├── google-web.ts            # 待验证的无密钥翻译适配器
│   │   ├── dictionary.ts            # 词典接口定义
│   │   ├── free-dictionary.ts
│   │   └── word-forms.ts            # 经核对的词形映射，不能盲目截词尾
│   ├── speech/controller.ts
│   ├── storage/
│   │   ├── settings.ts
│   │   └── cache.ts
│   ├── options/
│   │   ├── index.html
│   │   └── main.ts
│   └── shared/
│       ├── types.ts
│       ├── messages.ts
│       ├── errors.ts
│       └── validation.ts
├── tests/
│   ├── fixtures/                    # 合成响应，不提交个人选区
│   ├── state.test.ts
│   ├── providers.test.ts
│   ├── settings.test.ts
│   ├── speech.test.ts
│   └── tokenization.test.ts
├── scripts/build.mjs
├── vite.content.config.ts
├── vite.background.config.ts
├── vite.options.config.ts
├── tsconfig.json
├── package.json
└── package-lock.json
```

构建约定：

- scripts/build.mjs 仅在开始时清空 dist，然后顺序执行三次构建并复制 manifest/icons。
- 内容脚本输出 dist/content.js，使用 IIFE，单入口、inlineDynamicImports，不留下 import 或动态 chunk。
- 内容样式通过 styles.css?inline 导入并写入 shadow root，不生成需要网页访问的 CSS 链接。
- 后台输出 dist/background.js，ES module，单入口；manifest 中声明 type: module。
- 设置页面输出 dist/options/index.html，其依赖资源均位于 dist 内。
- 三个构建配置不互相清空输出目录，不为不同执行环境抽取共享运行时代码。
- 不使用远程脚本、eval 或在线 CDN；依赖随扩展一起打包。

计划提供的命令：

```bash
npm install
npm run typecheck
npm run test
npm run build
```

安装依赖时使用 npm 官方注册表中的 typescript、vite、vitest、@types/chrome、@types/node。首次安装后使用 npm ci 复现依赖。以上命令现已实现；锁定版本和实际工程结构以 package-lock.json 与源码为准。

## 4. 扩展权限与激活流程

manifest 的权限骨架：

```json
{
  "manifest_version": 3,
  "name": "轻量划词翻译",
  "version": "0.1.0",
  "permissions": ["activeTab", "scripting", "storage", "contextMenus"],
  "host_permissions": [
    "https://translate.googleapis.com/*",
    "https://api.dictionaryapi.dev/*"
  ],
  "optional_host_permissions": ["http://*/*", "https://*/*"],
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "action": {
    "default_title": "启用当前页面划词翻译"
  },
  "options_page": "options/index.html"
}
```

两个服务域名是候选配置，只有阶段 1 验证通过后才作为正式首版白名单。域名权限不代表允许调用该域名下所有接口：适配器只构造固定路径，不接受任意 URL。

激活流程：

1. 用户点击工具栏图标，通过 activeTab 权限向当前顶层页面注入 content.js。
2. 用户选中文字，显示翻译按钮；主动点击后才发送选区文本。
3. 右键菜单支持直接翻译选区：先注入，再把 selectionText 发给内容脚本。
4. 内容脚本必须幂等；重复点击图标不重复添加监听器或面板。
5. 页面刷新后临时注入消失，用户可以重新点击图标。
6. 用户选择“在此站点自动启用”时，通过实际用户手势请求当前 origin 的可选权限，并用 registerContentScripts 注册该站点；只有权限授予成功才保存启用状态。
7. 关闭站点自动启用时注销对应脚本，并清理当前已注入页面的活动实例。权限被浏览器撤销时同步更新设置。

不声明 externally_connectable，不配置 web_accessible_resources。设置页只能为当前实际选中的站点申请权限，不默认请求所有站点访问。

## 5. 数据模型与状态隔离

### 5.1 数据类型

```ts
type SpeechRate = 0.5 | 0.75 | 1 | 1.25 | 1.5;
type LoadStatus = 'idle' | 'loading' | 'success' | 'error';

interface Settings {
  schemaVersion: 1;
  speechRate: SpeechRate;
  theme: 'system' | 'light' | 'dark';
  enabledOrigins: string[];
}

interface TranslationResult {
  sourceText: string;
  translatedText: string;
  sourceLanguage: 'en';
  targetLanguage: 'zh-CN';
  provider: 'google-web';
}

interface DictionaryEntry {
  clickedWord: string;
  headword: string;
  matchedAs: 'exact' | 'base-form';
  phonetics: Array<{ ipa: string; locale?: string }>;
  meanings: Array<{
    partOfSpeech: string;
    definitions: Array<{
      en: string;
      zh?: string;
      zhStatus: LoadStatus;
      example?: string;
    }>;
  }>;
  provider: 'free-dictionary';
  sourceUrls: string[];
}
```

第三方 JSON 从 unknown 开始校验；类型断言不能代替运行时检查。locale 仅在来源明确提供时填写，不根据猜测标注英音或美音。

### 5.2 面板状态

状态分成四块：

| 状态 | 持有数据 | 何时改变 |
| --- | --- | --- |
| sentence | version、requestId、原文、译文、加载状态、错误 | 用户主动翻译新的选区或重试整句 |
| word | requestId、所属 sentence.version、点击词、词条、查询记录 | 点击单词、返回上词、重试词条 |
| speech | 当前朗读内容、语言、状态、语速、播放编号 | 朗读/停止/调速/关闭面板 |
| layout | 位置、拖动状态、主题、词典展开状态 | 拖动、窗口变化、切换主题 |

实现规则：

- 查词事件只更新 word，不替换 sentence 对象，不重建整句 DOM，不改变其滚动位置。
- 新整句立即显示原文，译文独立加载；成功后更新译文区域。
- 新整句取消旧整句/旧查词任务、清空单词记录、停止当前朗读。
- 每个异步结果必须同时匹配 requestId 和所属句子版本才能写入。
- 单词记录最多 30 条，保存已取得的词条结果；返回旧词时优先直接显示已有数据。
- 点击网页空白处不关闭；关闭按钮或面板聚焦时 Esc 关闭并停止相关任务。

## 6. 选区、分词与面板实现

### 6.1 网页选区

- 在 pointerup 后读取 Selection；用 selectionchange 清理失效的按钮。
- 排除 input、textarea、contenteditable；排除来自插件自身 shadow root 的选区，避免再次出现网页翻译按钮。
- 按钮定位使用选区矩形，限制在视口内；滚动时重新定位或隐藏按钮。
- 点击按钮前保存选区快照；按钮 pointerdown 避免先丢失选区。
- 原文上限 2,000 个 Unicode 码点，去掉前后空白；超限提示缩短选区，不静默截断。

### 6.2 点击查词

- 使用 Intl.Segmenter('en', { granularity: 'word' }) 生成词段，标点和空白保留为文本节点。
- 对 Java/CamelCase 标识符保持整个 token；连字符与撇号词的合并规则由测试固定。
- 可点击词段使用 span + role=button + tabindex，提供 Enter/Space 查询；样式允许选择复制。
- pointerdown/up 位移超过 4px、当前有非空文字选区、或发生面板拖动时，不执行查词。
- 单词长度限制 64 个 Unicode 码点；支持来自原文和英文词典释义的相同事件入口。

### 6.3 面板样式

- 采用 fixed 定位、Shadow DOM 和独立 CSS 变量；设置 host 的布局属性，重置内部默认样式。
- 宽屏使用 CSS Grid 两栏；在窄视口改为上下布局，整体最大宽高均限制在视口内。
- 拖动仅从标题栏开始，使用 Pointer Capture；窗口变化时重新限制位置。
- 通过 prefers-color-scheme 支持自动主题；对长类名和长词设置溢出换行。
- 错误、加载、重试各自显示在所属区域；状态提示提供 aria-live。
- Shadow DOM 减少样式干扰，但不是对宿主网页的安全边界。

## 7. 消息协议与后台请求

### 7.1 消息约定

```ts
interface RequestEnvelope<T> {
  version: 1;
  requestId: string;
  panelSessionId: string;
  type: string;
  payload: T;
}

type ApiErrorCode =
  | 'INVALID_REQUEST' | 'TOO_LONG' | 'BUSY'
  | 'NETWORK' | 'TIMEOUT' | 'RATE_LIMITED'
  | 'BAD_RESPONSE' | 'PROVIDER_UNAVAILABLE'
  | 'NOT_FOUND' | 'CANCELLED';

type ResponseEnvelope<T> =
  | { requestId: string; ok: true; data: T }
  | { requestId: string; ok: false;
      error: { code: ApiErrorCode; message: string } };
```

| 消息 | payload | 返回内容 |
| --- | --- | --- |
| TRANSLATE_SENTENCE | text | TranslationResult |
| LOOKUP_WORD | word | DictionaryEntry |
| TRANSLATE_DEFINITION | text | TranslationResult；用于单条释义 |
| CANCEL_REQUEST | targetRequestId | 是否找到并取消 |
| GET_SETTINGS | 空对象 | Settings |
| PATCH_SETTINGS | 允许修改的字段 | 保存后的 Settings |
| CLEAR_CACHE | 空对象 | 清理结果 |

站点权限申请在用户点击设置按钮的扩展页面中执行，再将已授予的权限交给后台同步注册，不能通过后台异步消息保留一个已失效的用户手势。

### 7.2 校验与故障处理

- 校验 sender.id 属于本扩展；校验消息版本、type、文本上限和设置枚举。
- 内容脚本请求只接受顶层 http/https 页面。后台主动给页面发消息时明确 frameId=0。
- 任务键包含 tabId、documentId（浏览器提供时）、panelSessionId 和 requestId，避免不同页面互相取消任务。
- 设置写入按队列串行执行；对 enabledOrigins 的修改还要核对实际已授予的权限。
- onMessage 监听器用异步任务 + sendResponse，返回 true 保持响应通道；异常统一转成可序列化的错误。
- 页面卸载、扩展重新加载、消息通道断开时，前端清除 loading 并提供重新启用提示。
- 不提供 FETCH_URL 一类通用代理消息，不接受来自网页的请求地址、请求头或认证信息。

### 7.3 请求调度

- 单次网络超时 10 秒；任务从入队开始的总时限为 11 秒，超过时限后不再启动请求，并取消仍在执行的请求。
- 前端单次消息等待上限 12 秒，超时后解除 loading 并发送 CANCEL_REQUEST；取消也必须移除尚未执行的排队任务。
- 每个提供方最多 2 个并发请求，全局等待队列最多 10 个；队列满返回 BUSY。
- 请求使用 credentials: omit、referrerPolicy: no-referrer、redirect: error。
- 不自动重试。429 返回 RATE_LIMITED，记录 Retry-After 并展示冷却提示。
- 每个任务拥有独立 AbortController；取消消息、关闭面板、新句子和旧查词被替代时取消对应任务。
- 首版不共享进行中的网络任务，避免取消一个消费者导致其他消费者一起失败。
- Service Worker 的内存控制器可能因重启丢失；正确性依赖前端请求编号与超时，不能依赖后台永不休眠。

## 8. 免费提供方与接口验证

以下接口是候选技术配置，不代表已经在用户网络和扩展上下文中实测通过。

### 8.1 Google 无密钥网页翻译

- 候选地址：GET https://translate.googleapis.com/translate_a/single
- 参数固定为 client=gtx、sl=en、tl=zh-CN、dt=t，q 为待翻译文本。
- 通过 URL 和 URLSearchParams 构造参数，不拼接未编码的选区。
- 禁止添加 key、Authorization、计费项目或凭据；这不是 Cloud Translation 的付费接口。
- 请求 URL 编码后超过 8,000 字节时返回 TOO_LONG，让用户缩短选区。
- 预期响应为数组，校验首项为译文片段数组，仅拼接合法字符串片段。
- HTML 验证页面、异常 JSON、空响应、401/403 均归为服务不可用，不尝试绕过验证。
- 不使用该接口生成音标，不调用其远程语音端点。
- 不宣称这是用户当前 Google 官方插件的确切接口。

### 8.2 Free Dictionary API

- 候选地址：GET https://api.dictionaryapi.dev/api/v2/entries/en/{word}
- word 按单个路径片段编码，禁止携带任意路径、查询参数或 URL。
- 解析 word、phonetic/phonetics、meanings、partOfSpeech、definitions、sourceUrls。
- IPA 去重；没有 IPA 显示“暂无音标”；只有空 audio 字段不算具备音标。
- HTTP 404 作为 NOT_FOUND 处理，不能当作整个网络模块故障。
- 原词查询无结果时，最多尝试一个经过本地词形映射核对的原形；首批覆盖 encapsulates → encapsulate 等验收样例。
- 词形映射不是完整词形还原器，不盲目删除 s/ed/ing。原形命中后明确标注 clickedWord 与 headword 的关系。
- 单词朗读仍读用户点击的词，不把原形发音当作原词发音。
- sourceUrls 仅作为明确来源链接，渲染前只允许 https URL；点击后打开新标签，不自动抓取。

### 8.3 中文释义

词典条目先显示英文，不等待中文翻译才展示音标。默认翻译前 3 条英文释义，每条最多 500 个 Unicode 码点，并按全局请求队列执行。

用户展开更多释义时再翻译新增的条目。每条释义有独立状态，失败只影响该条中文内容。中文释义标注“英文释义的机器翻译”，不标成授权英汉词典释义。

词典没有 LDAP/LdapTemplate 等条目时保持整句翻译可见，显示“暂无词典条目”。首版不额外声称理解代码标识符的专业含义。

### 8.4 第一阶段验证记录

在 docs/provider-validation.md 记录以下内容：

| 项目 | 方法 | 通过标准 |
| --- | --- | --- |
| 免费条件 | 查看服务说明并记录日期与链接 | 无计费账户、密钥、订阅、充值和支付方式要求 |
| 翻译可用性 | 由真实扩展后台请求截图中的英文整句 | 目标网络可达、格式可解析、返回中文 |
| 词典覆盖 | 分别查询 encapsulates、encapsulate、plumbing、LDAP、LdapTemplate | 记录真实命中/缺失情况，基础词能提供有用释义 |
| 跨域与权限 | 在 Chrome / Edge 加载最小扩展发请求 | 控制台无权限或扩展 CSP 错误 |
| 本地朗读 | 枚举 localService=true 的英语/中文语音并试听 | 记录语言可用性和语速变化；缺失语言明确登记 |
| 字符与边界 | 查询撇号、连字符、空文本、超限文本 | 输入和错误处理符合本方案 |

若翻译无可用免费来源，先完成独立界面和模拟数据验证并记录阻碍；不能将其标成可用的完整翻译扩展。若英文无本地语音，必须在语音验收中标记未通过并评估免费的本地语音补充方式。

## 9. 朗读与语速持久化

1. 朗读控制器运行在有 DOM 的内容脚本中，不在 Service Worker 中调用 speechSynthesis。
2. 初次读取 getVoices；列表为空时监听 voiceschanged，使用有界等待，避免永远 loading。
3. 先过滤 localService=true，再按英文/中文语言标签选择；没有匹配语音则禁用对应播放按钮并说明原因。
4. 创建 SpeechSynthesisUtterance，设置 voice、lang 和 rate；未经过本地过滤时不得调用 speak，防止使用默认远程 voice。
5. 原文、译文和单词共用一个播放控制器，开始新内容前先 cancel。
6. 更改语速先更新界面，通过 PATCH_SETTINGS 保存；如果正在播放，按新语速从该次内容开头重播。
7. 使用递增的 playbackId；旧 utterance 的 onend/onerror 不得清掉新播放状态。
8. 关闭面板、翻译新句子和页面离开时停止朗读。

Settings 默认值：schemaVersion=1、speechRate=0.75、theme=system、enabledOrigins=[]。

后台调用 storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })，设置由扩展页面和后台访问，内容脚本通过消息读取。保存时只合并已验证字段；读到异常枚举时回退默认值。保存失败必须显示“设置未保存”，不能只在界面上假装成功。

speechRate 表示传给浏览器语音引擎的相对速率，不承诺不同系统语音之间具有一致的实际每分钟词数。“永久记住”指当前浏览器配置内跨页面和跨重启保存，不包含卸载重装或清除扩展数据。

## 10. 缓存、数据与界面安全

- 翻译缓存键由提供方、语言和完整原文生成；词典缓存键由提供方与规范化单词生成。保留展示用的原始大小写。
- storage.session 仅保存成功结果，翻译有效期 24 小时、词典有效期 7 天；会话结束提前清空属于预期行为。
- 缓存总数最多 200 条、序列化总量最多约 2 MiB；写入前按最近访问记录淘汰，配额异常时退回无缓存模式。
- 缓存读改写经过后台串行队列，避免并发请求覆盖其他条目；清理缓存不清理语速。
- 后台重启后能重新读取会话缓存；不依赖内存作为唯一数据来源。
- 渲染第三方字符串只使用 textContent/文本节点，不设置第三方 innerHTML。
- 只发送用户主动查询的选区、单词或词典释义，不发送整页、Cookie、输入框内容或浏览历史。
- 日志只记录错误码、提供方和耗时，不记录完整选区；验证文档使用公开样例。
- 设置页提供语速、主题、站点启用管理、清理缓存，以及“本地语音/免费服务”状态说明。

## 11. 实施任务与依赖顺序

### 阶段 1：最小骨架与外部能力验证

- [x] T01 创建 npm/TypeScript/Vite 工程和三种构建配置。
- [x] T02 创建 manifest、后台入口和最小设置页，成功加载 dist。
- [x] T03 实现 action 注入、右键注入与注入幂等。
- [x] T04 在真实扩展后台验证两个候选免费接口，完成 provider-validation.md。
- [x] T05 枚举本地语音，验证英文/中文朗读和 rate。

退出条件：dist 可以加载；确定免费数据来源；已记录实际语音能力。外部能力未通过时，后续界面可使用模拟数据继续开发，但不得宣称完整功能已交付。

### 阶段 2：选区与固定阅读面板

- [x] T06 实现选区过滤、翻译按钮、长度校验和按钮位置。
- [x] T07 实现 Shadow DOM、原文/译文/词典分区、关闭和拖动。
- [x] T08 实现独立状态管理、请求编号、取消和重试。
- [x] T09 接入整句翻译，验证原文先显示与译文局部更新。

退出条件：真实网页上能翻译整句；面板保持打开，样式和位置可操作。

### 阶段 3：点击单词与音标释义

- [x] T10 实现分词、鼠标与键盘查词、复制/拖动冲突处理。
- [x] T11 接入词典与词形映射，正确处理 IPA、词性和无条目。
- [x] T12 实现英文释义的中文翻译和独立错误状态。
- [x] T13 实现释义中继续查词、最多 30 条前后记录。
- [x] T14 验证连续快速查词只显示最后一次有效结果，整句 DOM 不重建。

退出条件：从截图整句点击 encapsulates、plumbing，再点击释义中的英文，左侧整句始终保留。

### 阶段 4：朗读、设置与站点启用

- [x] T15 实现本地语音控制器、播放编号与三个朗读入口。
- [x] T16 实现调速、串行保存、失败提示与重启恢复。
- [x] T17 实现可选站点权限、动态注册、注销和权限撤销同步。
- [x] T18 实现会话缓存、缓存清理和免费服务状态展示。

退出条件：语速保存和恢复可见；无远程收费语音；站点自动启用符合真实授权状态。

### 阶段 5：验证与交付

- [ ] T19 自动测试与 macOS Chrome 验收已完成；Edge、Windows 和浏览器整进程重启未实测，见验收记录。
- [x] T20 完成 installation.md、acceptance.md 和已知限制。
- [x] T21 清洁构建，检查 dist 中的路径、依赖、manifest 和服务白名单。

交付：源码、package-lock.json、可加载的 dist、安装说明、提供方验证记录、验收结果。每项验收记录“通过/失败/未测”，不能将未执行的项目记为通过。

## 12. 测试与验收

### 12.1 自动测试

| 测试 | 关键断言 |
| --- | --- |
| 状态隔离 | 查词不修改整句数据或句子版本 |
| 响应乱序 | A 后返回仍不能覆盖用户后来点击的 B |
| 新句子隔离 | 上一整句的翻译、词条和中文释义不写入新句子 |
| 分词与交互 | 标点/空白不丢失，Java 标识符不错误拆分，复制不触发查询 |
| 词典适配 | 缺 IPA、多个读音、404、坏 JSON、原形命中均有正确输出 |
| 翻译适配 | 分段译文拼接、空结果、验证 HTML、429、超时分别处理 |
| 设置保存 | 默认值、异常数据、保存失败、重建后台后的读取一致 |
| 播放控制 | 仅使用本地 voice，新播放停止旧播放，旧回调不能覆盖新状态 |
| 请求校验 | 任意 URL、未知消息、非法设置和超长文本被拒绝 |
| 缓存 | TTL、淘汰、并发写入、配额失败不影响查询结果 |

单元测试使用合成响应、可控 Promise、假时钟以及 chrome/speechSynthesis 的最小适配器。只有接口冒烟验证访问真实服务，常规 npm run test 不调用外部网络。

### 12.2 浏览器验收矩阵

1. Chrome 与 Edge 分别通过开发者模式加载 dist，无 manifest、脚本路径或 CSP 错误。
2. 在 Spring LDAP 文档选择：The LdapTemplate class encapsulates all the plumbing work involved in traditional LDAP programming。
3. 翻译整句后点击 encapsulates，检查原词/原形标注、可得 IPA、词性与释义。
4. 再点 plumbing，并在英文释义中继续查词；整句文字、位置和滚动状态保持不变。
5. 朗读原句、译文和单词，更换内容时没有同一面板内部的语音重叠。
6. 先改为 1.25×，重载网页、终止/唤醒扩展后台、退出并重新启动浏览器，均恢复为 1.25×；不能只验证默认值 0.75×。
7. 播放时改速，按约定从当前内容开头重播。
8. 断网、服务超时、429 和无词条时，已有内容保留，能单独重试。
9. 复制原文/译文/释义、拖动面板、深色/浅色页面、窄窗口均可用。
10. 相同页面重复启用不重复生成按钮；SPA 切换不重复注册监听器。
11. 站点记忆开关与权限授予、拒绝、撤销、刷新后的实际行为一致。
12. 网络请求仅指向已验证免费接口的固定路径，不出现付费 API、认证密钥或远程 TTS 请求。
13. 缺少本地中文/英文语音时明确提示，并在验收中记录对应功能未满足的语言。

Windows/macOS 的本地语音覆盖不互相代替。首次交付至少验证用户当前 macOS 环境；其他未测系统作为已知限制记录。

### 12.3 交付检查命令

工程完成后依次执行：

```bash
npm ci
npm run typecheck
npm run test
npm run build
```

命令通过后，再加载 dist 执行浏览器矩阵。构建成功不能替代真实扩展加载、免费服务可用性和重启持久化验收。

## 13. 已知风险与处理

| 风险 | 处理 |
| --- | --- |
| 免费翻译接口改变或限制第三方调用 | 提供方隔离、缓存、明确错误；只评估免费替代，不转付费 |
| Free Dictionary 缺少技术词或某个词形 | 原形映射、正确标注、无结果提示，保留整句译文 |
| 本地缺少某种语言的语音 | 首阶段实测；提示并评估免费的本地语音补充，不用云端 TTS |
| 系统合成语音取消可能影响同页其他 Web Speech 朗读 | 只在用户启动插件朗读或插件已有播放时取消，并在使用说明记录同页语音限制 |
| 网页全屏、顶层弹窗或极端样式覆盖扩展 | 首版覆盖常规网页；特例记录并针对修复，不承诺所有网页都有效 |
| 未来扩展更新使旧内容脚本消息失效 | 结束 loading，提示重新加载页面或重新启用插件 |
| 站点权限被撤销 | 移除注册与启用状态，回到手动启用 |

## 14. 完成定义

只有满足以下条件才称为首版完成：

- 三个核心需求在真实网页上通过验收：整句保留、音标释义、语速跨重启保存。
- 免费服务和本地语音经过实测，零费用约束没有通过“试用额度”变相绕过。
- 自动测试、类型检查、构建和真实加载均完成，失败或未测内容如实记录。
- 用户拿到 dist 后能按安装说明自行加载和使用。

v0.1.0 的实现代码、接口验证结果与浏览器验收记录现已交付。未执行的跨浏览器、跨系统和整进程重启检查在验收记录中明确列出。

## 15. v0.1.0 实施补充

- 实际使用 Vite 8，单文件构建采用 rolldownOptions.output.codeSplitting=false；其余执行环境隔离原则不变。
- Settings 通过后台统一读写。后台向自己的内容脚本发送 MARGIN_SETTINGS_CHANGED 标记，再由内容脚本主动读取设置；避免依赖不可信上下文的存储事件。
- 撤销站点权限后 tab.url 可能不可读，后台发送含被撤销站点规则的 DISPOSE_MARGIN 消息，内容脚本核对自己的 location 后清理。
- 原词有释义但缺音标时，也会补查已核对的原形；展示原形音标时保持明确标注。
- 源码位置为本方案约定的 src 目录；新增 notify.ts 与相应回归测试。词条许可信息保留在结果及界面中。
