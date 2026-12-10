# 官网

火山 WSV 语言支持扩展的官网，纯静态站点，没有任何构建步骤和第三方依赖。

```text
site/
  index.html      # 页面本体
  assets/style.css
  assets/main.js  # 选项卡、复制按钮、移动端菜单
```

页面里的类表、源码视图、行号对照表全部是 HTML 重建的，不是截图，放大到任何分辨率都清晰。

## 本地预览

```bash
python -m http.server 8080 --directory site
```

然后打开 http://127.0.0.1:8080/ 。

## 部署

- **GitHub Pages**：仓库 Settings → Pages → Source 选 `main` 分支 `/docs` 或 `site` 目录；
- **任意静态托管**：把 `site/` 整个目录传上去即可，没有后端依赖。

## 改文案

页面内容直接在 `index.html` 里改；配色与排版在 `assets/style.css` 的 `:root` 变量里；
类表、代码示例是普通 HTML 表格与 `<pre>`，照着产品实际输出改就行。