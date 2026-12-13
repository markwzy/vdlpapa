# Telegram 视频下载助手

使用 WXT、React、TypeScript 和 Tailwind CSS 构建的 Chrome Manifest V3 扩展。

## 安装和使用

1. 解压发布包。在 Chrome 打开 `chrome://extensions/`，开启开发者模式，点击「加载已解压的扩展程序」，选择包含 manifest.json 的目录。
2. 登录 [Telegram Web K](https://web.telegram.org/k/)，播放有权保存的 MP4 视频，点击扩展图标。
3. 多个视频时，从列表中选择目标。默认优先显示正在播放的视频。需要其他清晰度时，在播放器中切换后重新扫描。插件只列出页面视频元素实际暴露的流，无法推断不同视频是否属于同一部作品。
4. 也可展开「手动输入 stream 地址」，粘贴完整同源地址或 `stream/%7B…` 相对地址，点击「解析」。地址含文件引用信息，请勿分享。
5. 点击「下载所选视频」。弹窗可关闭，再次点击图标可查看进度或取消。下载期间请勿刷新或关闭 Telegram 标签页。提交浏览器保存后，请在 Chrome 下载列表确认结果。

## 右键下载

更新扩展后请刷新 Telegram Web K 页面。右击网页视频或扩展中的视频卡片，选择「下载此视频」。按住 Shift 右击可保留原菜单。打开扩展可查看进度或取消。右键功能仅适用于支持的 MP4 视频，图片、音频和普通聊天消息不在范围内。

## 范围与限制

- 仅支持 Web K 的 MP4 stream，单文件上限 256 MiB，每个标签页同时下载一个文件。不支持 HLS、blob 地址或断点续传。
- 分辨率、方向和时长来自播放器元数据。已知尺寸时文件名追加短边像素数，如 `_1080P.mp4`，不转码。独立地址可能没有这些信息。
- 网页右键脚本仅在 Telegram Web K 页面加载。弹窗通过 activeTab 和 scripting 在当前页面主环境请求分块，校验后在内存合并。无需提交登录凭证或第三方服务器。地址过期时重新播放并扫描。

## 开发

使用 Node.js 22.23，执行 `npm ci` 安装依赖，`npm run dev` 启动开发浏览器。执行 `npm run typecheck` 检查类型，`npm run build` 输出到 `.output/chrome-mv3`，`npm run zip` 生成发布包。

## 按版本打包

提交代码后，在要打包的提交上创建并推送版本标签。例如，打包当前提交可执行以下命令。

```sh
git tag v0.1.0
git push origin v0.1.0
```

推送 `v主版本.次版本.修订号` 格式的标签后，GitHub Actions 会检查类型，用标签中的版本号生成 Chrome 扩展包，并核对清单版本。仓库里的版本号保持不变。

在 GitHub 的 Actions → 打包 Chrome 扩展 → 对应运行记录 → Artifacts 下载产物。解开外层压缩包后可得到 `vdlpapa-0.1.0-chrome.zip`。工作流也会将扩展包公开发布到 [Releases](https://github.com/markwzy/vdlpapa/releases)，可直接下载。

如需补打已有版本，在 Actions → 打包 Chrome 扩展 → Run workflow 中选择 main，输入已有标签（例如 `v0.1.0`）。工作流会检出该标签对应的代码。
