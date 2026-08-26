# Inline Translate

一个基于 Chrome Manifest V3 的浏览器扩展原型，用 Chrome 本地 `Translator API` 把英文正文按段落插入中文翻译。

## 核心能力

- 只处理“可翻译文案”，默认聚焦文章正文中的语义标签：`h1-h6`、`p`、`li`、`blockquote`、`figcaption`
- 鼠标悬浮到候选段落时，显示一个小型翻译按钮
- 只有当 Popup 中的本地语言包准备完成后，页面里才会显示悬浮翻译按钮
- 点击后在原文下方插入中文翻译，再次点击即可收起
- 支持从扩展弹窗一键翻译当前页所有候选文案
- 如果语言包未下载，会在 Popup 中显示“下载并准备语言包”按钮；下载中会显示进度条
- 支持站点级选择器覆盖和全局规则配置
- 可在弹窗中一键把当前站点加入黑名单，屏蔽后不再出现悬浮按钮、点击翻译或整页翻译
- 默认使用“自动识别源语言 -> 浏览器偏好目标语言”，可在弹窗中快速调整

## 项目结构

- `manifest.json`: MV3 配置
- `content.js`: 文案识别、悬浮按钮、翻译结果插入、整页批量翻译
- `page-bridge.js`: 在页面主世界中调用 Chrome `Translator API`
- `popup.*`: 扩展弹窗，用于一键翻译和状态展示
- `options.*`: 高级 JSON 配置页
- `docs/requirements.md`: 原始需求与长期产品目标
- `docs/decisions/*.md`: 方案演进、踩坑记录、架构决策
- `AGENTS.md`: 项目地图、维护规则、测试入口

## 发布 Release

GitHub Actions 会在推送 `v*` 标签时自动创建 Release，并上传可加载的扩展 zip。

发布步骤：

```bash
git tag v0.1.0
git push origin v0.1.0
```

注意：

- tag 必须使用 `v{manifest.version}` 格式，例如 `manifest.json` 里是 `0.1.0`，tag 就必须是 `v0.1.0`
- workflow 会先校验 tag 和 `manifest.json` 版本一致，再检查 JavaScript 语法
- Release 产物名类似 `inline-translate-v0.1.0.zip`，只包含扩展运行所需的 `manifest.json`、脚本、HTML 和 CSS 文件

## 为什么要用桥接脚本

Chrome 的内置 AI API 更新较快，而且很多能力更适合在页面主世界直接调用。这个原型把职责拆成两层：

1. `content.js` 负责 DOM 识别、UI、与扩展存储交互
2. `page-bridge.js` 负责本地模型能力检测、创建翻译器、执行翻译

两者通过 `window.postMessage()` 通信，这样后续切换到其他本地/远程翻译引擎时，DOM 层可以保持稳定。

## 配置示例

`options` 页中的 JSON 支持如下字段：

```json
{
  "sourceLanguage": "en",
  "targetLanguage": "zh",
  "minTextLength": 24,
  "maxTextLength": 2800,
  "selectors": [
    "article h1",
    "article p",
    "article ul",
    "article ol"
  ],
  "siteRules": {
    "news.ycombinator.com": {
      "selectors": [
        ".comment p",
        ".titleline a"
      ]
    }
  },
  "blockedHosts": [
    "github.com"
  ]
}
```

## 本地调试

1. 打开 Chrome，进入 `chrome://extensions`
2. 开启右上角“开发者模式”
3. 选择“加载已解压的扩展程序”
4. 选中当前目录下的 `chrome-inline-translate`

## 兼容性说明

根据 Chrome 官方文档，`Translator API` 页面在 2025 年 5 月 20 日更新，浏览器支持标记为 Chrome `138+`，桌面端可用。首次使用某个语言对时，浏览器可能需要下载对应语言包。

## Troubleshooting

如果 Popup 中 `Translator API` 一直停留在 `Downloadable`，或者点击准备后进入 `Error`，可以按下面顺序排查：

1. 确认 Chrome 版本至少是 `138+`
2. 打开 `chrome://on-device-internals`
3. 查看 `Model Status` 里的 `Foundational model state`
4. 如果看到 `Insufficient Disk Space`，先释放磁盘空间，再完全退出并重新打开 Chrome
5. 重新打开 `chrome://on-device-internals`，确认不再是磁盘空间错误
6. 回到扩展 Popup，再次点击准备 Translator API 资源

已知现象说明：

- `Language Detector API = Ready` 只表示语言识别组件可用，不代表翻译组件已就绪
- `Translator API = Downloadable` 表示当前语言对理论上支持，但本地翻译资源还没真正准备好
- 如果控制台出现 `Failed to load the translation library.`，通常说明 Chrome 侧翻译库没有成功加载，不是页面悬浮按钮逻辑的问题
- 如果 `Translator.create()` 在页面主世界的直接点击里也失败，问题通常在 Chrome 本地翻译运行时，而不是扩展的 DOM/UI 实现

建议排查页面：

- `chrome://on-device-internals`
- `chrome://extensions`

官方参考：

- [Translation with built-in AI](https://developer.chrome.com/docs/ai/translator-api)
- [Get started with built-in AI](https://developer.chrome.com/docs/ai/get-started)
- [Debug Gemini Nano](https://developer.chrome.com/docs/ai/debug-gemini-nano)

参考资料：

- [Translation with built-in AI](https://developer.chrome.com/docs/ai/translator-api)
- [Client-side translation with AI](https://developer.chrome.com/docs/ai/translate-on-device)
