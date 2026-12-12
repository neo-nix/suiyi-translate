> 0.3.1 仅调整品牌及展示文案；以下为 0.3.0 的接口实测记录，本轮未重复运行完整网络 smoke。

# 0.3.0 免费提供方验证记录

日期：2026-12-12（Asia/Shanghai）。结构化实测见 [provider-smoke.json](provider-smoke.json)，旧版证据保存在 [provider-validation-0.1.0.md](provider-validation-0.1.0.md) 和 [provider-smoke-0.1.0.json](provider-smoke-0.1.0.json)。

## 费用与请求

| 能力 | 实际来源 | 费用控制 |
| --- | --- | --- |
| 英文整句译中文 | Google 无密钥网页入口 `/translate_a/single?client=gtx` | 不使用 Google Cloud Translation，不配置 key 或结算项目 |
| 免费整句备用 | MyMemory `/get?q=…&langpair=en|zh-CN` | 匿名免费服务，有每日额度；不用账户、key、付费套餐或超额扣费。额度耗尽只提示 |
| 中文单词词义及音标 | 有道网页词典 `/jsonapi?q=…` | 无密钥、无登录凭证 |
| 可选英文详解 | Free Dictionary `/api/v2/entries/en/{word}` | 无密钥；保留来源和许可 |
| 默认朗读 | Google Translate 网页 `/translate_tts`，client=tw-ob | 无账户、无密钥、无 Cloud TTS 或结算；免费失败提示 |
| 可选离线朗读 | Web Speech API 系统语音 | 仅选 localService=true |

所有来源都通过固定路径白名单。请求不携带登录 Cookie 或网页 referrer，不允许重定向，不上传网页地址或整页内容。MyMemory 返回的实体按普通文本解码，所有提供方文本通过 textContent/文本节点展示，不执行 HTML。

没有创建计费账号、开通订阅、填入支付方式、注册付费 API 项目、使用试用金或调用收费备用服务。免费并不等于无限额度或永久可用。

Google 网页翻译、网页语音和有道的网页入口不等同于有服务承诺的商业开发 API。未来结构变化或限流时，不能保证结果一直可用。MyMemory 使用说明见 [API 规范](https://mymemory.translated.net/doc/spec.php) 和 [使用限制](https://mymemory.translated.net/doc/usagelimits.php)；匿名额度由服务按来源 IP 管理，可能与同网络其他使用者共享。插件不通过添加虚假身份扩充额度。

## 本次实测

- 命令行沿用已有 macOS 系统代理，Google 返回 HTTP 429；生产适配器自动切换至 MyMemory，返回“此外，地图还能帮助我们找到方向。”。
- MyMemory 独立查询 Maps show us the way. 返回“地图为我们指明方向。”。
- 有道 addition 返回“增加物，新增人员；增加；加法；（建筑物的）扩建部分”和 `/əˈdɪʃn/`。
- maps 以明确映射的 map 查询，得到名词“地图；分布图；映射”等与动词“绘制……的地图；映射”等；音标 `/mæp/`，词形转换明确显示。
- encapsulates → encapsulate 有词头 IPA 与“概括、封装”等中文词义；plumbing 保留其名词条目和 `/ˈplʌmɪŋ/`。
- Free Dictionary addition 返回 6 条英文详解。
- Chrome 中实际观察 Google 译文及 MyMemory 备用译文，均有来源链接。两者不是每次都同时可用，限流状态会变化。
- Chrome 显示本地中英文语音可用，单词朗读实际进入 Audio playing。

Google 中英文语音返回 audio/mpeg，分别为 26,880 和 22,656 字节。Chrome 中原文播放进入“正在朗读 · Google Translate”并出现媒体控制；语音默认来自网页入口，不是用系统声音模拟。没有进行逐样本音色或发音准确率评估。

`npm run smoke` 的 9 项检查全部通过。请求状态和结果均保存在 JSON 中，不能把备用通道成功误称为 Google 每次均成功。

## 重跑

```bash
npm run smoke
```

脚本运行生产适配器，使用系统 curl 的证书存储；macOS 读取已有系统代理，不修改网络。不关闭 TLS 校验、不处理验证码、不创建账号或付费请求。重跑会消耗少量免费查询额度，并更新 provider-smoke.json。
