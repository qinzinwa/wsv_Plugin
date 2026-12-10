# 火山 WSV 语言支持

为**火山软件开发平台**（`.wsv` 文本格式源程序）提供 VS Code / Cursor 编辑体验：语法高亮、大纲、跳转定义、悬停提示、查找引用、重命名、折叠、格式化、补全与语法诊断。

> 关键词：火山软件开发平台、火山语言、`.wsv`、VS Code 插件、Cursor 插件、火山类表、火山行号与源码行号换算、开源语言服务、Volcano WSV language support。

![构建](https://img.shields.io/badge/build-local-lightgrey) ![版本](https://img.shields.io/badge/version-0.1.0-lightgrey) ![平台](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)

---

## 特性

| 分类 | 能力 | 说明 |
| --- | --- | --- |
| 语法高亮 | `.wsv` 语言注册 | 注册 `wsv` 语言（别名「火山 / Volcano / wsv」），文件扩展名 `.wsv` |
| 语法高亮 | TextMate 语法 | 关键字、成员定义、属性表、字符串、数值、注释等着色 |
| 语言服务 | 大纲视图 | 层级为 包 → 类 → 方法 / 变量 / 常量 → 参数 |
| 语言服务 | 跳转定义 | 光标停在标识符上可跳转到声明处 |
| 语言服务 | 悬停提示 | 显示成员签名、类型与「注释」属性中的说明 |
| 语言服务 | 查找引用 | 按作用域解析后列出该成员的引用位置 |
| 语言服务 | 重命名 | 成员级重命名，作用域感知（仅影响解析到该成员的引用） |
| 语言服务 | 语义折叠 | 代码块 `{ }` 与跨行属性表均可折叠 |
| 语言服务 | 补全 | 关键字、基本数据类型、当前作用域内的成员、工作区类名；写属性表时给出属性名候选（系统属性 + 工程中已用过的属性） |
| 语言服务 | 语法诊断 | 属性表未闭合、字符串未闭合、代码块未闭合、多余右花括号、成员缺少名称、缺少文档头、同作用域重名等 |
| 语言服务 | 语句检查 | 括号 / 引号配对检查、类未声明基础类提示 |
| 工程辅助 | 格式化 | `Format Document` 将缩进规范化为 4 空格；仅在文件无语法错误时执行 |
| 工程辅助 | 结构表格 | 以卡片式表格预览源码结构：类卡片（属性、控件区）、成员变量表、常量表、方法表（含类别 / 返回值类型 / 备注）、参数表、语句树，单元格可点击跳转源码 |
| 工程辅助 | 控件解析 | 识别窗口、按钮等界面控件类型，解析 `@视窗.布局` 属性表为 id / pos / 标题 / 标记 |
| 工程辅助 | AST 导出 | 导出当前文件 AST 为 JSON，或复制到剪贴板 |
| 工程辅助 | 设置页面 | 内置「关于 + 版本号 + 开发者 + 设置开关」的设置页，状态栏常驻显示版本号 |
| 工程辅助 | 跨文件索引 | 后台索引工作区内的 `.wsv` 文件，跳转定义与查找引用可跨文件命中 |
| 工程辅助 | 代码片段 | 变量 / 常量 / 方法 / 事件方法 / 参数 / 类 / 包 / 如果 / 否则 / 循环 / 返回 / 嵌入行 等片段 |
| 工程辅助 | 文件图标 | `.wsv` 与工程文件在资源管理器中显示 Seti 风格的灰色文档标记（走语言默认图标机制，不修改用户图标主题） |
| 工程辅助 | 新建文件 | 生成符合火山文本格式的新文件模板（文档头 + 包声明 + 骨架类） |
| 工程辅助 | 新建工程 | 生成 `.vprj` + `src/main.wsv` 的火山工程骨架 |
| 工程辅助 | 工程文件 | 解析 `.vprj` / `.vsln` / `.vgrp`，提供大纲、路径跳转与工程结构查看 |
| 工程辅助 | 系统类库索引 | 扫描火山安装目录 `plugins/*/classlib` 下的 `.vgrp` / `.wsv`，为补全与跳转提供系统类成员 |
| 工程辅助 | 火山类表 | 以火山 IDE 的类表样式展示结构，左侧是火山行号（表格行序号），并同时给出源码行号 |
| 工程辅助 | 行号换算 | 火山行号 ↔ 源码行号 双向换算，编辑器内可用命令，也提供命令行工具供 AI 调用 |
| 工程辅助 | AGENTS 提示 | 启动时检测项目根目录 `AGENTS.md`，缺少火山语法提示与避坑说明时询问是否补上（含 CLI 用法），设置页也有「一键添加」按钮 |
| 编辑体验 | 自动缩进 | 按回车自动缩进到结构上正确的位置（代码块层级 + 属性表续行对齐），与格式化器共用同一套计算 |
| 编辑体验 | 内联提示 | 成员名后直接显示类型、返回值类型、基础类与初始值 |
| 编辑体验 | 签名帮助 | 调用方法时提示参数列表与参数说明 |
| 编辑体验 | 现代化悬停 | 图标 + 签名 + 属性表格 + 备注 |
| 编辑体验 | 快速修复 | 缺文档头、未闭合块等诊断提供一键修复 |

---

## 截图

以下截图均取自 **Cursor 实测环境**（扩展版本 v0.1.0）。

源码编辑视图：火山语法高亮、语义折叠、内联类型提示（变量类型、方法返回值类型、类基础类、初始值）。

![源码编辑视图](docs/screenshot-source.png)

火山类表（命令面板的「以火山类表查看结构」），与官方火山 IDE 的类表结构一致：包表 / 类表 / 成员变量表 / 常量表 / 方法表 / 参数表 / 语句树，
左侧数字是火山行号（与源码行号不是一回事，见下方「火山行号 ↔ 源码行号」）。

![火山类表](docs/screenshot-volcano-table.png)

---

## 官网

仓库的 `site/` 目录是扩展的官网（纯静态、无构建步骤），类表与源码视图都是 HTML 重建的。本地预览与部署方式见 [site/README.md](site/README.md)。

## 安装

扩展尚未发布到 VS Code Marketplace，仓库里直接提供了打包好的 `.vsix` 与一键安装脚本。

### 一键安装

需要 Python 3，Windows / macOS / Linux 通用。不用下载文件，直接从 GitHub 拉脚本运行：

```bash
python -c "import urllib.request;exec(urllib.request.urlopen('https://raw.githubusercontent.com/qinzinwa/wsv_Plugin/main/install.py').read())"
```

已经下载过脚本的话，本地跑即可：

```bash
python install.py
```

不带参数运行会进入交互菜单，可以安装、更新到最新版、卸载扩展，也可以只把源码仓库克隆到本地：

```bash
python install.py                      # 交互式菜单
python install.py install              # 直接下载安装
python install.py update               # 检查并更新到最新版
python install.py uninstall            # 卸载扩展
python install.py clone                  # 只克隆源码仓库
python install.py kill                   # 只强制结束编辑器进程
python install.py ./volcano-wsv-0.1.0.vsix   # 安装本地已有的包
```

菜单里可以顺便克隆源码仓库（方便二次开发），装完会询问是否删掉克隆目录。

编辑器拒绝覆盖已安装的同版本扩展时，脚本会自动先卸载旧版本再装新的，不需要手动退出编辑器。
只有编辑器进程确实还开着时才会提示要不要强制结束 Cursor / VS Code（未保存的文件会丢），
也可以自己先执行 `python install.py kill`。

下载走系统代理：Windows 读注册表、macOS 读 scutil、Linux 读 gsettings，并扫描常见本地代理端口，
先代理后直连。`WSV_PROXY=http://host:port` 可手动指定。

可用环境变量：`WSV_VSIX_URL` 覆盖下载地址，`WSV_EDITOR` 指定编辑器可执行文件路径，`WSV_PROXY` 指定代理。

### 自行打包

```bash
npm install
npm run build
npx vsce package
```

`npm run package`（等价于 `npm run build && vsce package --no-dependencies`）会在仓库根目录生成 `volcano-wsv-0.1.0.vsix`。

### 在 VS Code 中安装

1. 执行上述打包命令，得到 `.vsix` 文件；
2. 打开 VS Code，按 `Ctrl+Shift+P`（macOS 为 `Cmd+Shift+P`）；
3. 执行 **Extensions: Install from VSIX...**；
4. 选择生成的 `volcano-wsv-0.1.0.vsix`；
5. 按提示重新加载窗口。

安装完成后，打开任意 `.wsv` 文件即可自动启用（扩展的激活事件为 `onLanguage:wsv`）。

### Cursor 兼容性

Cursor 基于 VS Code，普通 VS Code 扩展可直接安装：

- 在 Cursor 中执行同样的 **Extensions: Install from VSIX...** 流程即可；
- 本扩展只注册 `wsv` 语言及对应的语言能力（高亮、大纲、导航、补全、诊断、格式化等），**不提供自定义编辑器**；
- 如果你同时使用了「火山软件开发平台」预览插件，两者的自定义编辑器互不影响：预览插件负责打开火山工程，本扩展负责在文本编辑器中编辑 `.wsv` 源程序；
- 本扩展要求 VS Code / Cursor 内核版本 `^1.85.0`。
- 全部功能已在 Cursor 中实测通过（含火山类表、行号对照表、设置页与 CLI），截图见上方「截图」一节。

---

## 配置项

在 `settings.json` 中通过 `wsv.*` 前缀配置。

| 配置项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `wsv.trace.parsing` | `"off"` \| `"messages"` | `"off"` | 跟踪 WSV 解析过程，输出到「火山 WSV」输出面板 |
| `wsv.diagnostics.enable` | `boolean` | `true` | 启用 WSV 语法诊断 |
| `wsv.completion.enable` | `boolean` | `true` | 启用 WSV 关键字 / 成员补全 |
| `wsv.format.enable` | `boolean` | `true` | 启用 WSV 格式化（缩进规范化） |
| `wsv.hover.enable` | `boolean` | `true` | 启用 WSV 悬停提示 |
| `wsv.crossFile.enable` | `boolean` | `true` | 启用跨文件符号索引（定义跳转与引用查找搜索工作区其它 `.wsv`） |
| `wsv.crossFile.maxFiles` | `number` | `2000` | 跨文件索引最多扫描的 `.wsv` 文件数量 |
| `wsv.crossFileRename.enable` | `boolean` | `false` | 允许重命名同时修改工作区其它 `.wsv` 文件中的同名引用（默认关闭） |
| `wsv.library.enable` | `boolean` | `true` | 启用火山系统类库索引（补全与跳转到系统类 / 方法） |
| `wsv.autoIndent.enable` | `boolean` | `true` | 按回车自动缩进到结构上正确的位置 |
| `wsv.inlayHints.enable` | `boolean` | `true` | 在成员名后显示内联类型提示 |
| `wsv.agentsGuide.enable` | `boolean` | `true` | 启动时检测并询问补充 AGENTS.md 火山提示 |
| `wsv.update.enable` | `boolean` | `true` | 自动更新检查（每天一次），首次启动时会询问 |
| `wsv.library.rootPath` | `string` | `""` | 火山软件开发平台安装目录，例如 `C:\\Program Files\\voldev24` |

示例：

```json
{
  "wsv.trace.parsing": "messages",
  "wsv.diagnostics.enable": true
}
```

> 修改配置后，已打开的 `.wsv` 文档会自动重新诊断。

---

## 命令

所有命令都在命令面板中归类于 **火山** 分类下。

| 命令 | 命令 ID | 说明 |
| --- | --- | --- |
| 火山: 导出当前文件 AST (JSON) | `wsv.exportAst` | 在当前文件同目录生成同名 `.ast.json` 文件 |
| 火山: 复制当前文件 AST (JSON) 到剪贴板 | `wsv.copyAst` | 将 AST 的 JSON 文本写入系统剪贴板 |
| 火山: 显示当前文件结构大纲 | `wsv.showOutline` | 在「火山 WSV」输出面板中打印文件结构树 |
| 火山: 显示包与类信息 | `wsv.revealPackage` | 弹窗显示当前文件的包名及其属性 |
| 火山: 以表格方式预览源码结构 | `wsv.showStructure` | 打开表格视图，还原火山 IDE 的类属性表与成员变量表 |
| 火山: 打开设置 | `wsv.openSettings` | 打开插件设置页（关于、版本号、开发者与设置开关） |
| 火山: 新建 WSV 文件 | `wsv.newFile` | 按火山文本格式生成新文件模板并打开 |
| 火山: 新建火山工程（.vprj + main.wsv） | `wsv.newProject` | 生成火山工程骨架并打开主程序文件 |
| 火山: 显示工程文件结构 | `wsv.showProjectStructure` | 在输出面板打印当前工程的包 / 文件结构 |
| 火山: 打开工程中的源程序文件 | `wsv.openProjectFiles` | 列出工程内的 `.wsv` 源文件并打开 |
| 火山: 设置火山安装目录 | `wsv.setVolcanoRoot` | 选择火山安装目录，用于系统类库索引 |
| 火山: 以火山类表查看结构 | `wsv.showVolcanoTable` | 打开火山风格类表视图，含火山行号与源码行号两列 |
| 火山: 打开行号对照表 | `wsv.showLineMap` | 左右两列对齐火山行号与源码行号，可搜索过滤、点击跳转 |
| 火山: 换算火山行号与源码行号 | `wsv.convertLine` | 交互式换算火山行号与编辑器行号 |
| 火山: 复制行号对照表 | `wsv.copyLineMap` | 把完整行号对照表复制到剪贴板 |
| 火山: 检查并补充 AGENTS.md 火山提示 | `wsv.setupAgentsGuide` | 手动触发 AGENTS.md 检查与补充 |
| 火山: 检查扩展更新 | `wsv.checkUpdate` | 手动检查仓库里的最新版本并提示更新 |
| 火山: 重新扫描系统类库 | `wsv.rescanLibrary` | 立即重新扫描系统类库 |

> 「导出当前文件 AST」同时可在 `.wsv` 文件的右键菜单中找到；「新建 WSV 文件」在资源管理器右键菜单中也可找到。

---

## WSV 格式速览

`.wsv` 是 UTF-8 编码的文本格式源程序：首行为文档头，随后是 `包` / `类` / `方法` / `参数` / `常量` / `变量` 成员定义，成员可带尖括号属性表（可跨行），成员体用花括号块缩进，语句行自由格式，`//` 开头为注释行。

```wsv
<火山程序 类型 = "通常" 版本 = 1 />

// 这是一个注释行

包 我的程序

类 主窗口 <基础类 = 窗口 注释 = "程序主窗口">
{
    变量 计数器 <类型 = 整数 注释 = "累计计数">
    常量 最大值 <类型 = 整数 值 = 100>

    方法 初始化 <公开 静态 类型 = 逻辑型>
    参数 起始值 <类型 = 整数>
    {
        计数器 = 起始值
        如果 (计数器 > 最大值)
        {
            计数器 = 0
        }
        否则 (计数器 == 最大值)
        {
            计数器 = 计数器 + 1
        }
    }
}
```

要点：

- **文档头**：首行必须是 `<火山程序 类型 = "通常" 版本 = 1 />`，缺失时会产生一条警告；
- **关键字**：中文（`包` / `类` / `方法` / `参数` / `常量` / `变量`）与英文（`package` / `class` / `method` / `param` / `const` / `var`）等价；
- **属性表**：跟在成员名之后，形如 `<类型 = "整数" 注释 = "说明">`，允许跨行书写，值可以是字符串、字符、数值、布尔、名称、引用或数组；
- **成员体**：紧跟成员定义的花括号块，嵌套层级决定缩进与折叠范围；
- **参数**：`方法` 定义之后紧跟的 `参数` 行属于该方法的参数表，位于方法体之前；
- **注释**：官方语法以连续两个 `/` 引导。成员名以 `//` 引导时，该成员及其全部内容在编译时都被忽略；方法体内 `//` 引导到行尾为语句注释；类外的 `//` 行为文档注释行，类内方法外的为类注释行。扩展同时兼容 `#` 开头的写法。

---

## 设置页面

执行 **火山: 打开设置**（或点击状态栏右侧的 `WSV v0.1.0`）可打开内置设置页：

- **关于**：插件名称、版本号、开发者（**广州翊柯信息技术有限公司**）、项目地址、兼容环境；
- **设置**：语法诊断、代码补全、文档格式化、悬停提示四个开关，改动即时生效；
- **语言服务**：列出当前版本已实现的解析与语言能力。

状态栏右侧常驻显示当前扩展版本号，点击即可打开该页面。

---

## 开发

```bash
npm install          # 安装依赖
npm run build        # 使用 esbuild 打包到 dist/extension.js
npm run watch        # 增量构建（watch 模式，不压缩、带 sourcemap 关闭）
npm run typecheck    # TypeScript 类型检查（tsc --noEmit）
npm test             # 运行 vitest 测试
npm run test:watch   # 监听模式运行测试
npm run package      # 构建并打包为 .vsix
```

目录结构：

```text
src/
  extension.ts        # 扩展入口：注册语言能力与命令
  parser/             # WSV 文本解析器、AST 定义、序列化与缓存
  semantics/          # 符号表、作用域解析、标识符出现位置收集、工作区索引、语句 / 控件 / 结构 / 类型检查
  providers/          # 各语言能力提供者（大纲、导航、折叠、格式化、补全、诊断、设置页、结构表格、工程文件、新建工程）
  project/            # .vprj / .vsln / .vgrp 工程文件解析
syntaxes/             # TextMate 语法定义
snippets/             # 代码片段
icons/                # 文件图标（SVG）
scripts/              # 图标生成与调试脚本
test/                 # vitest 测试与语料
```

---

## 已知限制

- **跨文件解析为名称级匹配**：工作区索引可让跳转定义与查找引用命中其它 `.wsv` 文件中的同名成员，但不做跨文件的类型推导，可能匹配到同名但不同含义的成员；重命名仍只作用于当前文件。
- **格式化能力有限**：`Format Document` 只规范化缩进（4 空格），不会重排属性表、调整空行或改写语句内容；文件存在语法错误时会直接跳过格式化。
- **不支持 `.v` 二进制格式**：火山平台的 `.v` 二进制工程/程序文件无法解析，本扩展只处理 `.wsv` 文本格式源程序。
- **剪贴板程序数据支持有限**：火山「剪切板」中的程序数据，其顶层成员（方法 / 参数 / 常量 / 变量）的识别与语义支持不完整。
- **类型检查有限**：仅在「接收者类型可确定」时检查成员是否存在；火山系统类未索引到时跳过检查，不做表达式类型推导。
- **系统类库索引未做端到端验证**：类库扫描逻辑仅在单元测试（fixtures）中验证过，尚未在真实火山安装环境下完整验证。
- **诊断范围有限**：以语法层面为主（属性表未闭合、字符串未闭合、多余 `}`、成员缺少名称、缺少文档头、同作用域重名、变量 / 常量 / 参数缺类型、类型上找不到成员等），不做完整的语义正确性判断。
- **未发布到 Marketplace**：目前只能通过 `.vsix` 本地安装。

---

## 火山行号 ↔ 源码行号

火山 IDE 的结构表左侧行号不是编辑器行号：结构表把包、类、成员变量、常量、方法、参数，
以及方法体内的每一条语句（含注释行）各占一行，编号按源码顺序连续排列。

插件内置两种换算方式。

### 编辑器内

- **火山: 打开行号对照表**：左右两列对齐火山行号与源码行号，输入框可按行号或关键字实时过滤，点任意一行直接跳源码。
- **火山: 换算火山行号与源码行号**：输入一个或多个行号（空格 / 逗号分隔），自动判断方向并给出结果。
- **火山: 复制行号对照表**：把整张对照表复制到剪贴板。
- **状态栏**：光标所在行实时显示 `行 12 · 火山 5`，点一下就打开对照表。
### 命令行（供 AI / 脚本调用）

扩展安装后自带 CLI：`dist/wsv-cli.mjs`（在扩展安装目录下）。**输出以省 token 为第一原则**：
默认紧凑（`v`=火山行 `s`=源码行 `k`=类别短标记，名称过长自动截断），需要细节才逐级展开。

```bash
node <扩展目录>/dist/wsv-cli.mjs convert <文件.wsv> 12           # 首选：火山行号 → 源码行号 + 该行代码
node <扩展目录>/dist/wsv-cli.mjs line-map <文件.wsv> --grep 按钮 # 只看名字/代码里含关键词的行
node <扩展目录>/dist/wsv-cli.mjs line-map <文件.wsv> --around 12 # 火山行 12 附近 ±3 行
node <扩展目录>/dist/wsv-cli.mjs line-map <文件.wsv> --src      # 附带源码行内容
node <扩展目录>/dist/wsv-cli.mjs line-map <文件.wsv> --full     # 名称不截断
node <扩展目录>/dist/wsv-cli.mjs line-map <文件.wsv> --json     # 结构化（字段精简）
node <扩展目录>/dist/wsv-cli.mjs convert <文件.wsv> 42 --source  # 源码行号 → 火山行号
node <扩展目录>/dist/wsv-cli.mjs outline <文件.wsv>              # 类 / 成员大纲（紧凑）
```

输出样例（`convert`）：

```
12→21 主窗口类 | 类 主窗口类 <基础类 = 窗口
```

输出样例（`line-map`）：

```
# v=火山行 s=源码行 k=类别 (main.wsv)
 1   3 pkg 火山.程序
 2   5 cls 启动类
12  21 cls 主窗口类
```

在本仓库内开发时可直接用 `npm run cli -- line-map <文件.wsv>`。

---

## AGENTS.md 引导

启动时会检测工作区根目录的 `AGENTS.md`：如果里面还没有火山 `.wsv` 的语法提示与避坑说明，
会询问是否补上一段，内容包含文档头要求、`//` 注释规则、成员名以 `//` 引导时的忽略规则、
属性表跨行写法，以及上面 CLI 的行号换算用法（AI 拿到火山行号时可自行换算）。

可用设置项 `wsv.agentsGuide.enable` 关闭自动检测，也可用命令
**火山: 检查并补充 AGENTS.md 火山提示** 手动触发。

---
---

## 自动更新

扩展联网读取仓库里的 `release/latest.json`，里面有最新版本号与更新日志：

```json
{
  "version": "0.2.0",
  "publishedAt": "2026-12-20",
  "changelog": "新增了 xxx",
  "downloadUrl": "https://raw.githubusercontent.com/qinzinwa/wsv_Plugin/main/release/volcano-wsv-0.2.0.vsix",
  "releaseUrl": "https://github.com/qinzinwa/wsv_Plugin/releases"
}
```

- **首次启动**会询问是否启用自动更新检查，选「暂不」之后可以用设置项 `wsv.update.enable` 再打开；
- 启用后每天后台检查一次，发现新版本就弹提醒，可以直接「立即更新」（下载新包并调用编辑器自身的命令行安装，装完重新加载窗口），也可以先看更新日志；
- 选「稍后」会忽略该版本，直到出现更高的版本；
- 随时可以用 **火山: 检查扩展更新** 手动检查一次。

## 参考链接

- 火山软件开发平台官网：<https://www.voldp.com>
- 火山论坛：<https://bbs.voldp.com>
- 火山语法手册：<https://doc.voldp.com/grammar.htm>

## 许可证

**Business Source License 1.1（自定义版）** —— 详见 [LICENSE](LICENSE)。

- 许可方：广州翊柯信息技术有限公司
- **变更日期 2029-01-01**，届时本许可自动转为 **EUPL-1.2**（欧洲公有许可 1.2）。
- 变更日期之前仅允许**非商业用途**：不得用于以商业获利为目的的场景，
  不得用于与许可方构成竞争的商业活动（含面向火山平台的商业语言支持工具、IDE 插件、SDK 组件），
  不得收费转售或作为付费产品的一部分分发。
- 商业使用需与广州翊柯信息技术有限公司另行签署书面授权。

> 简单说：个人学习、内部研究、非营利项目随便用；做竞品或卖钱的，先联系我们。
