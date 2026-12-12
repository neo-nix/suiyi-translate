# 免费提供方验证记录

日期：2026-12-12（Asia/Shanghai）。真实请求的结构化结果见 [provider-smoke.json](./provider-smoke.json)。

## 费用约束

- 翻译适配器只访问 `https://translate.googleapis.com/translate_a/single`，固定 `client=gtx`，不添加 key、Authorization 或结算项目。
- 未创建 Google Cloud 项目、未启用计费、未使用赠金或支付方式。
- 词典使用 [Free Dictionary API](https://dictionaryapi.dev/) 的无密钥查询入口。
- 语音只使用 Web Speech API 中 `localService=true` 的本地语音，不请求网络音频或云 TTS。
- 提供方没有付费回退分支；用户无法在设置中输入付费密钥。

Google 网页翻译入口不是 Google Cloud Translation，也不是有公开服务承诺的开发 API。本次验证证明其当前无密钥可调用，不代表 Google 对第三方调用或未来可用性的承诺。

## 网络与真实响应

Python 本机证书存储不完整，初次 urllib 验证失败，未关闭证书验证。随后使用系统证书存储的 curl 和真实 Chrome 扩展完成验证。命令行直连 Google 域名曾超时；采用电脑已有的系统代理后成功。没有安装代理、修改网络配置或关闭 TLS 校验。

Chrome 扩展使用浏览器本身的网络设置，从后台完成跨域请求。已在本地验收页和 [Spring LDAP 官方页面](https://spring.io/projects/spring-ldap)看见真实中文译文和词典结果。

| 样例 | 结果 |
| --- | --- |
| The LdapTemplate class encapsulates all the plumbing work involved in traditional LDAP programming | 返回“LdapTemplate 类封装了传统 LDAP 编程中涉及的所有管道工作” |
| encapsulates | 原词有释义但没有音标；补查 encapsulate，标记 base-form，返回 `/ɪnˈkæps(j)ʊˌleɪt/` 与 4 条释义 |
| encapsulate | 原词命中，返回同上 IPA 与 4 条释义 |
| plumbing | 原词命中，返回 `/ˈplʌmɪŋ/` 与 5 条释义 |
| LDAP | 404 / NOT_FOUND，显示无词条提示，整句保留 |
| LdapTemplate | 404 / NOT_FOUND；真实接口冒烟验证通过预期的缺失路径 |
| plumbing 释义中的 pipes | Chrome 中递进查词成功，显示 `/paɪps/`，可以返回 plumbing |

## 语音

本机 Chrome 设置页显示“英文可用 · 中文可用”。点击原文和中文译文朗读后，面板显示“正在朗读”，Chrome 显示 Audio playing。自动测试额外验证不选择远程 voice、旧播放回调不覆盖新播放、调整语速会重播。

这里验证的是实际播放启动和本地语音选择，没有声学测量或人工听写准确率评估。

## 重跑

```bash
npm run smoke
```

该脚本执行与扩展相同的提供方适配器，通过系统 curl 发出实际请求；在 macOS 读取已有系统代理以匹配浏览器网络。会更新 provider-smoke.json。它不会创建账号、配置密钥或发起任何付费请求。
