# Google Antigravity Auth Dark Mode (agy-dark)

为 Google Antigravity 身份认证页提供原生级夜间模式适配的油猴（Tampermonkey / Violentmonkey）用户脚本。

## 一键安装 / Install

安装前请确保浏览器已安装 **Tampermonkey** 或 **Violentmonkey** 扩展：

- 👉 **[点击一键安装 `antigravity-auth-dark-mode.user.js`](https://raw.githubusercontent.com/Noctyn/agy-dark/main/antigravity-auth-dark-mode.user.js)**

脚本头已配置 `@updateURL` 与 `@downloadURL`，支持后续自动检查与更新。

## 适配页面 / Supported Pages

- `https://antigravity.google/auth-success*`
- `https://www.antigravity.google/auth-success*`
- `https://antigravity.google/oauth-callback*`
- `https://www.antigravity.google/oauth-callback*`

## 主要特性 / Features

- **无白屏闪烁**：在 `document-start` 阶段注入主题变量与 `<meta name="color-scheme">`，避免页面加载瞬间白屏闪烁。
- **WebGL 粒子背景原生适配**：在 `MainParticlesComponent`（Three.js）初始化前同步 `data-theme`，切换主题时通过 CSS 混合模式与滤镜平滑衔接。
- **全组件夜间覆盖**：适配页面主体、SVG 文字标志（`currentColor`）、OAuth 授权码框、复制按钮及已复制状态、错误提示框、Google Glue Cookie 横幅、文本选区与滚动条。
- **菜单切换与持久化**：通过油猴扩展菜单支持三种模式切换并持久化保存：
  - `跟随系统`（自动响应系统 `prefers-color-scheme` 变化）
  - `强制夜间模式`
  - `强制浅色模式`

## License

[MIT](./LICENSE)
