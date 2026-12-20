<div align="center">
<img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/dsh-grok-search-logo.png" alt="dsh-grok-search 多来源搜索 Logo" width="176">

# dsh-grok-search

**Rust 原生搜索内核驱动，让 DSH 搜索轻快、强大、来源可追溯。**

**装上直接接管 DSH 搜索，不再走官方付费搜索，也不耗模型 Token。**

可视化配置 · 自动回退 · 日志回放 · 账户额度 · GitHub 分段读取

[![Version](https://img.shields.io/badge/Version-0.4.5-5264FF?style=flat-square)](https://github.com/Lain-in-coding/dsh-grok-search/releases) [![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.1--rc.2-24292f?style=flat-square)](#支持范围) [![MIT](https://img.shields.io/badge/License-MIT-24292f?style=flat-square)](./LICENSE) [![Stars](https://img.shields.io/github/stars/Lain-in-coding/dsh-grok-search?style=flat-square)](https://github.com/Lain-in-coding/dsh-grok-search/stargazers)

<p align="center">
  <a href="https://github.com/Lain-in-coding/dsh-grok-search"><img src="https://img.shields.io/badge/GitHub-Lain--in--coding-181717?logo=github&style=flat-square" alt="GitHub Lain-in-coding"></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white" alt="powered by dsh"></a>
</p>

<p align="center">
  <a href="https://dsh.market/"><img src="https://raw.githubusercontent.com/2BingLing/dsh-market/master/assets/readme/badge-listed-zh.svg" height="20" alt="已被 DSH Market 收录"></a>
  <a href="https://awesome-dsh-plugin.com"><img src="https://img.shields.io/badge/awesome--dsh--plugin-%E5%B7%B2%E6%94%B6%E5%BD%95-3fb950?style=flat-square" alt="已被 awesome-dsh-plugin 收录"></a>
</p>

[快速开始](#快速开始) · [更新已有版本](#更新已有版本) · [支持范围](#支持范围) · [来源与排序](#来源与排序)

[搜索日志与额度](#最近搜索与账户额度) · [共享配置](#共享配置) · [隐私与费用](#隐私与费用) · [常见问题](#常见问题)

<a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-hero.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-hero.png" alt="dsh-grok-search 0.4.5 项目展示图：多来源回退、可视化日志、聊天搜索卡片与 GitHub 读取" width="960"></a>

</div>


- **Rust 原生内核，让搜索极致轻快**：Grok 主搜索由 Rust 编写的原生程序执行，连续查询复用受管 MCP 会话，空闲后自动退出；无需手动部署后端，也不会每次搜索都累积一个后台进程。
- **自动接管官方搜索，告别 401 报错**：无需绑定或充值官方账号，接管 DSH 原生链路，消除未配 Key 引发的 `401` 报错。
- **不消耗官方搜索次数，也不烧模型 Token**：绕开官方内置搜索模型，搭配任意第三方搜索模型独立联网，不再为搜索向官方付费。
- **五源协同，搜索有据可查**：Grok 主搜索搭配 Tavily、Exa、TinyFish、Firecrawl，自由排序并保留上游返回的摘要与引用来源（支持 Tavily 多 Key 轮换）。故障顺次兜底、**全挂直接报错**，绝不偷切官方付费搜索。
- **全程界面配置，零文件折腾**：免改 `config.toml` 或手动部署 MCP；页面填 Key、拖拽排序即生效，自动复用兼容后端或校验下载。
- **启用即接管，停用即秒回落**：不影响普通聊天与网页抓取设置；关闭或卸载即恢复原官方搜索，已填 Key 与共享配置跨升级保留。
- **全链路透明，告别搜索黑盒**：自带全来源逐 Key 连通性测试、最近记录、零消耗回放与实时额度，来源、耗时与实报消耗一目了然。
- **聊天搜索看得见，直读 GitHub 链接**：对话内直接展示可追溯的执行路由卡片；开启 GitHub 抽取器后，发 GitHub Issue / PR / Release 链接即可直读正文、评论与发布说明，免去来回切屏。



<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-intro.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-intro.png" alt="0.4.5 功能总览展示图：以 grok-search-rs 为后端接管 DSH 搜索，提供多来源回退、共享配置、最近搜索、链路回放和账户额度" width="960"></a>
</p>

> **0.4.5 更新重点：从侧边栏直达网页搜索设置。** 在插件详情打开「允许在侧边栏显示」，左侧就会出现「网页搜索」。入口默认关闭；只想用搜索、不想多一个导航项，可以一直关着。插件列表换用新版图标，侧栏图标跟随宿主浅色或深色外观。搜索仍使用官方 `grok-search-rs 0.1.26` 后端，最低宿主版本不变。

<details>
<summary>名词说明：Grok、Grok Search Rs 和补充来源</summary>

| 名词 | 含义 |
| --- | --- |
| `grok-search-rs` | Rust 编写、编译为本机原生程序的 MCP 搜索后端，承载 Grok 主搜索；界面名称为「Grok Search Rs」，`0.1.26` 是程序版本 |
| Grok 主搜索 | 使用 xAI Grok 模型的搜索服务；模型版本不是后端程序版本 |
| 补充来源 | Tavily、Exa、TinyFish、Firecrawl；关闭 Grok 后也能单独使用 |
| 回退 | 当前来源失败或返回空结果时，在剩余请求预算内尝试下一个来源 |

</details>

## 界面一览

DeepSeek Harness 与「Grok Search Rs」横向相连，搜索来源在右侧纵向排列。每行只有图标、名称和开关，点击图标或名称即可配置。

从侧栏进入时，「搜索路由」和「最近记录」分开显示；窄窗口可横向滚动路由图，不必拖动整页。在这个页面关闭入口会返回会话；从普通插件详情关闭则留在详情页。两种操作都不关闭搜索，也不修改 Key 或来源顺序。宿主没有相应侧栏槽位时，仍可从插件详情配置搜索。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-mockup.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-mockup.png" alt="0.4.5 深色界面展示图：搜索路由、共享配置、最近搜索与 Tavily 配置和账户额度" width="960"></a>
  <br><sub>0.4.5 深色界面展示图 · 点击查看大图</sub>
</p>

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-route-light.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-route-light.png" alt="0.4.0 浅色路由界面：已读取共享配置，Grok、四个补充来源和 GitHub 分组展示" width="960"></a>
  <br><sub>0.4.0 浅色主题 · 生产界面与离线演示数据 · 点击查看高清原图</sub>
</p>

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-route-dark.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-route-dark.png" alt="0.4.0 深色路由界面：相同的搜索来源、开关和共享配置入口" width="960"></a>
  <br><sub>0.4.0 深色主题 · 生产界面与离线演示数据 · 点击查看高清原图</sub>
</p>


## 快速开始

装之前只需确认三件事：**DSH 最低 `0.2.1-rc.2`**（正式版、RC、alpha、beta 或后续新版都能直接试，详情见[支持范围](#支持范围)）、**手头有任意一家搜索服务的 API Key**（不强求 Grok，四家补充源任选其一就能跑）、**本机正常联网**（第一次安装会拉依赖和准备搜索程序）。

本说明对应 **0.4.5**，实际发布状态以 [npm 版本列表](https://www.npmjs.com/package/dsh-grok-search?activeTab=versions) 和 [GitHub Release](https://github.com/Lain-in-coding/dsh-grok-search/releases/tag/v0.4.5) 为准。确认目标版本可下载后，两种安装方式任选其一；已安装的用户可直接看[更新已有版本](#更新已有版本)。

### 方式一：在 DSH 中按名称安装

1. 打开 **「插件 → 添加插件」**。
2. 在 **「包名或地址」** 填写下面的包名和版本，阅读来源提示后点击 **「安装」**：

   ```text
   dsh-grok-search@0.4.5
   ```

3. 等待显示 **「已安装」**，确认版本为 **0.4.5** 后进入[首次配置](#首次配置)。下载进度可在「查看安装详情」中查看。

若提示已经安装，返回已安装列表；旧版请按[更新已有版本](#更新已有版本)操作，无需先卸载。

<details>
<summary>刚发新版时，只填名字却报旧版不兼容？点这里看原因</summary>

新版本刚推上去时，DSH 的安全发布时间策略可能让只填裸包名的请求选到上一版。请先看一眼报错里**实际解析出来的版本号**，然后回到输入页把上面的 `dsh-grok-search@0.4.5` 完整写全再装，别反复交裸包名。

精确指定版本时，pnpm 会针对该版本记录一条发布时间例外；如果宿主开着更严格的策略被拦截，要么稍等观察期过完，要么用下面的[方式二](#方式二下载-release-压缩包后本地导入)导 `.tgz` 包，不需要关掉全局安全检查。

</details>

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/install-by-name-030-hd.mp4"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/install-by-name-030-hd.png" alt="0.3.0 按名称安装实录：进入 DSH 插件页，添加插件，输入 dsh-grok-search@0.3.0，点击安装，最后显示已安装和版本 0.3.0，不点击启用" width="960"></a>
  <br><sub>历史操作实录：Windows Desktop 0.2.2-rc.2 · 插件 0.3.0 · 约 15 秒，安装等待标注 ×8；安装当前版本请使用上文 0.4.5 包名。</sub>
  <br><sub>点击动态图观看 1920 像素宽高清 MP4。</sub>
</p>

### 方式二：下载 Release 压缩包后本地导入

适合安装指定版本或安装源尚未同步的情况，**直接导入 `.tgz` 即可，无需解压**。

1. 打开 [v0.4.5 Release](https://github.com/Lain-in-coding/dsh-grok-search/releases/tag/v0.4.5)，在 **Assets（附件）** 下载 `dsh-grok-search-0.4.5.tgz`。请选择插件包，`Source code` 是源码归档。
2. 复制下载文件的绝对路径。
3. 打开 **「插件 → 添加插件」**，在 **「包名或地址」** 粘贴该路径，不加引号。路径格式如下，`<版本>` 必须换成下载文件的实际版本：

   ```text
   C:\DSH-Plugins\dsh-grok-search-<版本>.tgz
   ```

4. 点击 **「安装」**，看到 **「已安装」** 后继续[首次配置](#首次配置)。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/install-030-hd.mp4"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/install-030-hd.png" alt="0.3.0 Release 下载与本地导入实录：打开 GitHub Release，在 Assets 下载 dsh-grok-search-0.3.0.tgz，切回 DSH 插件页，填写下载文件的绝对路径并安装，最后显示已安装和版本 0.3.0，不点击启用" width="960"></a>
  <br><sub>历史操作实录：Windows Desktop 0.2.2-rc.2 · 插件 0.3.0 · 约 18 秒，下载与安装等待标注 ×8；安装当前版本请下载上文 0.4.5 附件。</sub>
  <br><sub>点击动态图观看 1920 像素宽高清 MP4，包含真实 Release 下载与本地导入。</sub>
</p>

<details>
<summary>macOS / Linux 路径、解压目录导入与注意事项</summary>

`.tgz` 文件直接填绝对路径，例如 `/Users/你的用户名/Downloads/dsh-grok-search-<版本>.tgz`，将用户名和版本替换成实际值，不用加 `file:`。路径必须位于运行 DSH 的电脑；远程 Web 不能使用浏览器所在电脑的本地文件路径。

若已经解压，进入内层 `package` 文件夹，确认能直接看到 `package.json`、`cordis.patch.yml` 和 `src`，在同一个输入框填写 **`file:` 加文件夹绝对路径**：

```text
file:C:\DSH-Plugins\dsh-grok-search\package
```

Windows 可在该文件夹按 `Alt+D`、`Ctrl+C` 复制地址。目录前的 `file:` 用于安装依赖；仅填目录路径可能变成开发链接并缺少依赖。请保留解压目录，便于再次导入。

以上示例均需换成实际路径。本地包首次安装仍可能联网下载依赖和 `grok-search-rs`，不是完全离线安装。

</details>

### 首次配置

1. 点击 **「立即启用」**，或打开已安装列表中的插件开关，再进入插件详情。等待 `grok-search-rs` 程序就绪；已有共享配置会自动读取，没有 Key 时显示「等待配置」。
2. 按需配置来源，填好后保存并开启：

   | 使用方式 | 操作 |
   | --- | --- |
   | 只用补充来源 | 关闭 Grok，点击 Tavily、Exa、TinyFish 或 Firecrawl，填写对应 API Key |
   | 使用 Grok 主搜索 | 点击 Grok，填写 API Key；官方接口可保留默认地址，兼容网关按服务商要求选择协议并填写 Base URL 和模型 |

3. 点击 **「测试连接 → 开始测试」**，检查已开启来源的连通性。
4. **确认接管**：回到聊天，发起一个需要联网的问题。出现 `web_search` 后展开搜索步骤，可看到标题为「dsh-grok-search」的卡片，内含实际搜索来源与回退过程。回到插件详情，还能看到对应记录。无需一直开着设置页，也无需在提问时点名插件。

普通聊天没有触发搜索时，不会产生搜索记录。诊断测试也不写入最近搜索。保存前请了解[共享配置](#共享配置)的影响。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-first-use.mp4"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-first-use.png" alt="0.2.0 首次配置动画：打开 Grok 弹窗，输入遮蔽的演示 Key，保存后来源点亮，状态变为正在接管" width="960"></a>
  <br><sub>0.2.0 生产界面＋离线演示数据 · 点击观看高清 MP4。Key 已遮蔽，可用性以真实测试为准。</sub>
</p>

<details>
<summary>CLI/Web 命令与安装源说明</summary>

支持范围内的 Linux CLI/Web 可执行：

```shell
dsh plugin --profile web add dsh-grok-search@0.4.5
```

以上命令指定 **0.4.5**；只填包名时从 npm 的 `latest` 入口解析，实际版本仍受宿主安装策略约束。`next` 可能仍指向旧版，不作为更新入口。若镜像尚未同步，在安装弹窗的 **「安装源」** 选择 npm 官方源，或改用 Release 包，无需修改全局 npm 源。「自定义安装源」填写 npm registry（如 `https://registry.npmjs.org/`），不要填写项目的 GitHub 地址。

若只填名称却提示旧版不兼容，先看报错中的**实际解析版本**，再使用上面的精确版本命令；发布时间例外与严格策略说明见[方式一](#方式一在-dsh-中按名称安装)。无需清缓存或卸载现有插件。

</details>

## 来源与排序

| 来源 | 用途 | 可配置内容 |
| --- | --- | --- |
| Grok | 使用 xAI Grok 模型的主搜索服务 | 接口协议、Base URL、API Key、模型、网页/X 搜索 |
| Tavily | 补充搜索 | Base URL、多个 API Key |
| Exa、Firecrawl | 补充搜索 | Base URL、API Key |
| TinyFish | 补充搜索 | 搜索与抓取 Base URL、API Key |
| GitHub | 官方 API 读取指定 Issue、PR、Release | 默认关闭；公开链接可匿名读取，私有链接需要有权限的 Token；不参与搜索排序 |
| Grok Search Rs 中间节点 | `grok-search-rs` 程序与通用设置 | 补充来源数、回退来源数、超时、缓存、回复字符上限 |

拖动补充来源调整顺序，也支持聚焦后按 `Alt+↑/↓`。**「补充来源数」「回退来源数」指结果条数，不是供应商数量**；设为 4 不表示调用四家。


<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-order.mp4"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-order.png" alt="0.2.0 排序与切换动画：将 Exa 拖到 Tavily 前面，关闭 Grok 后路由转向 Exa，再打开 Grok 恢复主搜索" width="960"></a>
  <br><sub>0.2.0 离线演示：拖动排序，再开关 Grok 主搜索 · 点击观看高清 MP4。</sub>
</p>

## 静默回退

| 场景 | 搜索行为 |
| --- | --- |
| Grok 开启 | 先走主搜索，失败后尝试可用的补充来源 |
| Grok 关闭 | 直接按你排列的补充来源顺序搜索 |
| 来源失败或返回空结果 | 在剩余请求预算内继续尝试，拿到第一份有效结果即停止 |
| 所有来源失败、没有可用来源或预算耗尽 | 明确报错，不自动回到 DeepSeek 官方搜索 |

例如 `Tavily → Exa → TinyFish → Firecrawl`：Tavily 报错、Exa 返回结果，本次搜索便由 Exa 完成。Tavily 有多个 Key 时，遇认证、限流等特定错误还会尝试下一把 Key。回退由故障触发，不主动探测余额，也不会永久跳过某个来源。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-fallback.mp4"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-fallback.png" alt="0.2.0 回退演示：Grok 认证失败后短暂红边和轻颤，路由转向 Tavily，最终显示已静默回退" width="960"></a>
  <br><sub>0.2.0 旧版离线示意：展示异常与路由动效，不作为实际搜索回退的证据 · 点击观看高清 MP4。</sub>
</p>

## GitHub 读取与续读

这是 `0.3.0` 的新增功能；已发布的 `0.2.1` 仍只有 Token 与认证检测。

1. 点击 GitHub 图标，阅读权限说明，主动打开「启用读取」并保存。旧版检测开关不会
   自动授权读取。Token 沿用共享 `github_token`；不填写时可匿名读取公开链接。
2. 在聊天中提供具体 Issue、PR 或 Release 链接，请模型读取或完整分析。
   `github_read` 独立于 Grok；获准执行的官方 `web_fetch` 对匹配链接使用同一读取器。
3. 长讨论分段返回原文。完整分析需要模型按返回的游标继续调用，直到没有剩余内容；
   普通问题可以按需续读，回答应披露未读范围。插件无法强迫模型读完。

Issue 包含正文和可访问评论；PR 另包含审查意见、行评论、回复关系与 GitHub 提供的
代码片段；Release 只读发布说明，不下载附件。不读取仓库代码、Discussions 或枚举
私有仓库。原文是不可信外部数据，不作为执行指令。

每次调用最多 30 秒，宿主限制更短时以宿主为准；达到时间、限流或缓存边界时，
返回已读范围与续读位置。正文仅在内存短期保留；每次续读仍需核验 GitHub 权限，
验证失败不交付缓存，Token 错误不改用匿名或第三方抓取。

「最近记录」区分网页搜索与 GitHub 读取，每次工具调用一条，分页不拆记录，续读注明
分段和缓存命中。GitHub 读取不计入搜索次数，回放不联网。私有内容会交给当前聊天模型，
DSH 可能按设置保存包含原文的会话历史；插件日志不保存评论正文或 Token。

## 测试连接

「测试连接」会逐个检查**全部已开启且已配置的搜索来源**和 **Tavily 的每个 Key**，不会因为某个来源成功就跳过其余来源。GitHub 仅在主动开启读取后单独验证认证和少量公开内容，结果与搜索分开；公开测试成功不代表私有仓库权限通过。GitHub 弹窗也可直接测试尚未保存的 Token，取消不写共享配置。

Grok 单项测试不额外调用补充来源，也不修改共享配置；上游未提供明确错误状态时，可能补发一次限时的 Grok 诊断请求。测试显示各来源是否可用；
只有真实搜索发生回退时，才显示「已静默回退」。

测试时显示已完成项、当前来源和等待秒数，可随时点击「停止测试」。每个独立请求遵守共享超时配置和插件预算，整轮逐项测试可能超过两分钟；空结果会明确标注，不当作 Key 失效。

真实搜索共用一次总预算（默认 120 秒，含排队与回收）。有可用备用来源时会预留回退时间，慢来源不会独占插件直接管理的回退窗口；全部未返回可用结果时明确结束，不无限重试，也不自动切到官方付费搜索。上游内部预取仍由 grok-search-rs 管理。

图标点亮表示已配置并开启，Key 可用性以测试结果为准。右上角图标与小圆点显示最近一次测试；出错来源短暂红边、轻颤，并显示简短原因，如 `403 · 访问被拒绝`。

**日常搜索拿到有效结果就停止；测试搜索会逐项检查。** 两者都可能消耗供应商额度，见[隐私与费用](#隐私与费用)。


<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-test.mp4"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/demo-020-test.png" alt="0.2.0 连通性测试动画：确认测试后依次检查 Grok、全部补充来源与 GitHub，数据沿路由流动，逐项显示结果" width="960"></a>
  <br><sub>0.2.0 离线诊断演示：每个来源与 Key 逐项检查 · 点击观看高清 MP4。</sub>
</p>


## 最近搜索与账户额度

### 最近搜索：看清结果来自哪里

插件启用后自动记录当前 DSH profile 的搜索。**一个查询一条日志，最多显示最近 20 条**；同一次 `web_search` 中的多个查询分别展示。

- 摘要展示时间、搜索内容、结果、耗时和来源链路；展开查看「服务、调用、结果、消耗」。
- 按成功、回退、失败筛选；点眼睛隐藏内容，点「清空记录」清除。
- **切换页面保留，停用插件或退出 DSH 后清空**，仅存在内存中，不写入磁盘。
- 聊天搜索步骤也会标出实际来源。过期、已清空或无法关联的调用保留原始搜索结果，并显示「本次来源未记录」；连接异常显示简短错误，不推测来源。

**聊天执行卡片**：一条 `web_search` 调用对应一张卡片，多查询在卡片内部区分；
展开可查看 DSH → Grok Search Rs → 实际来源、逐项结果和已记录的耗时，右侧按钮沿用
DSH 的原始参数与结果检查。卡片动效不发起搜索、不消耗额度，也不阻塞结果交付。
每条查询的链路始终横向排列；窗口较窄或来源较多时，可在链路区域内横向滚动，
查看完整节点和状态。

卡片展示已记录的执行明细；重启或清空记录后，部分历史明细可能不可用。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-log-detail.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-log-detail.png" alt="0.4.0 最近搜索演示：每个查询独立展示，展开一条回退记录可查看 Grok 失败、Tavily 成功及接口报告的消耗" width="960"></a>
  <br><sub>来源、结果与消耗放在同一条记录中；示例数据不代表真实账户或测试结论。点击查看高清原图。</sub>
</p>

### 链路回放：重新看一遍搜索路径

点击已完成记录的 **「回放」**，上方路由图会重现结果链路。回放只播放动画，**不重新搜索、不消耗额度、不修改配置或 Key 状态**。

内部回退依据 `grok-search-rs` 返回的标签展示实际供应商和官方图标；多来源结果分别展示，缺少标签时显示「来源未报告」。动画表达已知的结果路径，不还原原始网络时序，也不据此推算调用次数、使用的 Key 或费用。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-replay.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-replay.png" alt="0.4.0 回放结束后的路由界面：已恢复当前配置，保留返回该条日志的入口" width="960"></a>
  <br><sub>回放结束后恢复当前配置，可点击「返回该条日志」继续查看明细。点击图片查看高清原图。</sub>
</p>

### 账户额度：打开弹窗自动查询

打开已配置的供应商弹窗即自动查询，30 秒内重开复用同一账户缓存，过期后自动刷新；也可以手动刷新。

| 来源 | 可查看内容 |
| --- | --- |
| Tavily | 套餐已用／剩余；当前 Key 限制更低时，在总额度旁提示 |
| Firecrawl | 团队余额 |
| TinyFish | 钱包余额 |
| Exa | 尚未接入普通 Key 余额接口，可从标题旁「服务控制台」查看 |

自定义 Base URL 同样尝试查询；失败时显示原因和已获得的 HTTP 状态，可点击重试，刷新失败时保留并标明上次结果。当前表单的 Base URL 和 Key 无需先保存即可查询，查询不写配置，取消不会保存草稿。「服务控制台」始终打开对应供应商的官方控制台，自定义服务的余额以该服务提供方为准。

**账户额度可能含其他应用的调用，不等于本次搜索消耗。** 日志只展示接口实际报告的消耗，缺失显示「未报告」，说明收在旁边的圆形提示图标中，不按余额差值推算。

<p align="center">
  <a href="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-quota.png"><img src="https://raw.githubusercontent.com/Lain-in-coding/dsh-grok-search/main/docs/images/readme-040-quota.png" alt="0.4.0 Tavily 配置与额度演示：Key 默认遮蔽，账户额度分为已用和剩余，标题行提供 Key 切换与刷新，较低 Key 余量收进总额度旁提示" width="600"></a>
  <br><sub>已用与剩余并列展示；图中 126 / 874 credits 为演示数据，实际额度以服务商返回为准。点击查看高清原图。</sub>
</p>

## 共享配置

本插件与 `grok-search-rs` **读写同一份配置文件**，不另存第二份 DSH Key 配置。

- **位置**：默认在用户目录的 `.config/grok-search-rs/config.toml`，也可由 `GROK_SEARCH_CONFIG` 指定。页底「Grok 共享配置」显示实际位置，支持打开文件、所在文件夹或复制路径。
- **影响范围**：保存 Key、补充来源顺序和开关会修改共享文件。Grok 主搜索与 GitHub 读取开关只对当前 DSH 生效，关闭不删除凭据。
- **生效时机**：保存通常在下一次搜索生效，在途请求保持原配置。正常退出、重开和升级保留已保存的 Key；未保存草稿不写入。其他 MCP 客户端按各自机制重读配置。

> **共享文件的修改也会影响使用它的其他 MCP 客户端。** 配置历史与凭据保护见[隐私与费用](#隐私与费用)。

<details>
<summary>配置冲突、Key 查看与文件入口</summary>

- 保存保留注释和未编辑字段。同一字段被其他窗口修改时，草稿会保留；修改 Key 或 Base URL 遇到新修订也不会自动合并。点击「读取最新配置」，核对后再保存，避免把新 Key 配到尚未确认的地址。
- 已保存到文件的 Key 可继续修改；「环境变量 · 只读」表示启动环境提供了覆盖值，需要在该环境修改或移除，插件不擅改系统环境变量。
- Key 默认遮蔽，可在安全连接下点眼睛查看或点击复制，访问限制见[隐私与费用](#隐私与费用)。
- 远程 Web 页面只提供 **DSH 服务器**上的配置路径，供复制后在宿主查看；不会打开浏览器所在电脑的文件。无桌面 Linux 同样保留路径入口。
- Windows 优先使用已安装的新版记事本，不可用时尝试一次系统经典记事本；无需安装编辑器或设置 TOML 文件关联。macOS 使用默认文本编辑器。始终打开原配置文件，失败会说明原因，不影响已保存的 Key。
- Windows「打开文件夹」使用系统资源管理器，并确认目标目录窗口可见；无法确认时可复制路径手动打开，不会仅因系统接受请求就报告成功。

</details>

## 启停与排错

日常请只使用 DSH 已安装列表里的**插件开关**：关闭即恢复原搜索设置，重新开启由 `dsh-grok-search` 按当前来源设置接管。宿主没有启用热重载时，会提示需要重启。

较早 0.4.0 冻结包在 macOS `0.2.1-rc.2` 首次安装后停用时，曾出现“不受插件列表管理的插件”
重启提示。无业务夹具的官方宿主对照已确认：该次提示出现时实际释放和程序退出已完成，
不重启也能重新启用并再次搜索。这不保证所有重启提示都可忽略；若操作未生效，按宿主提示
完整退出再打开，不要删除配置或强行绕过保护。此历史观察不代替新候选或其他版本的完整验收。

若冷启动较慢，可以在插件页右上角打开「延迟初始化（重启生效）」开关；也可以在 `cordis.patch.yml` 中配置为默认开启（界面开关保存后优先于这里的默认值）。开启后搜索在延迟结束前短暂处于检查状态：

```yaml
- id: grok-search
  name: dsh-grok-search
  config:
    deferStartup: true
    startupDeferMs: 4000
```

`deferStartup` 设为 `true` 时，插件先返回宿主启动流程，延迟 `startupDeferMs` 毫秒（0–60000，默认 4000）后再读取控制历史；不配置时保持原有的同步初始化行为。插件页的开关保存在当前 profile 的 `grok-search/preferences.json`，保存后优先于这里配置的默认值。

DSH 的插件开关与详情中的组件开关是两层独立设置。若插件已启用，但组件被单独关闭，请手动将组件重新打开；卸载重装不会清除这条组件设置。

<details>
<summary>遇到报错时，看这里</summary>

| 提示 | 建议操作 |
| --- | --- |
| `401` / Grok 认证失败 | 检查对应服务的 Key 是否正确、过期或被撤销；`grok-search-rs` 未提供 HTTP 状态码时不猜测 |
| `403` | 检查账号、模型或接口权限；不一定是余额不足 |
| `429` | 检查额度和限流，稍后重试 |
| `404` / `405` | 核对 Base URL 与接口路径 |
| 网络 / 超时 / TLS | 检查网络、代理、证书与超时设置，不要关闭证书校验 |
| Grok 未返回引用链接 | 回答没有可识别的来源；核对模型联网能力与接口引用格式，不等于 API Key 无效 |
| `OUTPUT_LIMIT` / 回复上限过小 | 输出预算未能保留搜索链接；在「Grok Search Rs」中调大「回复字符上限」，不等于 Key 失效 |
| `CONFIG_CONFLICT` | 读取最新配置，核对草稿后再保存 |
| `CONFIG_COMMIT_UNCERTAIN` | 先回读确认文件状态，不要反复点击覆盖 |
| 程序准备 / 下载错误 | 在「Grok Search Rs」中间节点查看原因，检查网络后按界面提示重新检测或重新准备 |
| `GROK_CACHE_DAMAGED` / 程序缓存损坏 | 点击「重新准备」，验证成功后自动使用新的私有程序；保留共享配置和 Key，不覆盖全局安装 |
| `GROK_INSTALL_BUSY` / 程序安装繁忙 | 其他实例或验证进程未退出时等待其结束。0.4.4 可在本次进程已确认退出后，重试释放同一把暂时无法删除的锁；不手动删锁。退出状态不明、权限持续被拒绝或重启后旧锁仍存留时，不保证立即恢复 |
| `CONTROL_SETTINGS_UNAVAILABLE` / 重装后接管异常 | 0.4.3 已修复旧释放记录阻止新实例恢复的问题，0.4.4 保留修复。更新后重新打开插件详情页，可点击「重试」继续未完成恢复；尚未结束的旧任务需等待实际回收，不删除控制历史或重新填写 Key，明确暂停不会被自动覆盖 |
| `GROK_PROGRAM_CHANGED` / 程序已变化 | 0.4.2 已修复仅因文件时间变化造成的误报，仍会拒绝真实内容变化或文件替换；未指定程序路径时可点击「重新准备」，指定路径时请检查文件后重新检测。读取或执行权限不足时，先检查系统权限，不要反复下载 |

</details>

## 更新已有版本

**正常更新不用重填 Key、不用清缓存，也不用重新安装兼容的 `grok-search-rs`。** 配置和程序缓存与插件包分开保存；请继续使用原来的 DSH 配置环境，不要清空应用数据。

`0.3.0` 起使用控制历史检查点。**降级到不支持检查点的旧插件（如 `0.2.1`）前，须关闭 DSH 并执行当前包提供的离线账本转换**；已生成检查点时，直接安装旧包无法读取新布局。维护工具位于 `src/core/storage-maintenance.mjs`，先 `inspect`，再按返回修订执行 `prepare-downgrade` 和 `activate-downgrade`；中断后用 `recover-downgrade` 恢复。转换不重填 Key、不清程序缓存，原账本会封存保留。正常升级到 `0.4.5` 不需要这项降级转换。回到 `0.2.1` 后若保存插件偏好，再升级到新版时可能需要重新主动开启 GitHub 读取；共享 Token 不因此删除。

**旧插件因 DSH 升级报版本不兼容时，更新到 0.4.5。**

`0.3.0` 使用精确版本清单，不能在 `0.2.2-rc.3` 自动加载；`0.4.0` 改为最低版本
约束。使用 `dsh-grok-search@0.4.5` 或对应 Release 包原地更新，无需先卸载，
也无需删除配置、清缓存或关闭宿主安全检查。安装与更新仍遵守宿主的来源和发布时间策略。

若宿主已跳过不兼容的旧插件，仍可从「添加插件」安装兼容的新版；旧版不能运行不代表
已有共享 Key、配置或程序缓存丢失。**宿主降级与插件降级不同**：新版 DSH 写入的
会话数据可能无法由旧 DSH 读取，插件的账本转换不能转换宿主聊天数据。

**有版本更新入口的 DSH：优先在插件面板内更新。** 从 npm 按包名安装的用户：

1. 打开 **「插件 → 已安装 → dsh-grok-search」**，**「版本」** 区域会自动检查；需要时点击 **「重新检查」**。
2. 选择兼容版本，点击 **「更新到 …」**，等待更新完成；**不需要手动卸载再安装**。
3. 确认显示的新版本、原有配置和开关；仅在 DSH 提示需要重启时重启。

查不到新版本时，先核对安装源及发布等待提示；不要清缓存或强行忽略兼容检查。本地目录、Git 或 `.tgz` 来源不一定具备此更新入口，可用下面的方式。

<details>
<summary>旧版 DSH 或本地包用户：导入新版 .tgz</summary>

各受支持版本均可直接导入新版 `.tgz`，**不必先卸载旧插件**：

1. 在 [Releases](https://github.com/Lain-in-coding/dsh-grok-search/releases) 确认目标版本已发布且支持你的 DSH，先下载对应 `.tgz`，等待正在进行的搜索结束。
2. 在 **「插件 → 添加插件 → 包名或地址」** 填写新 `.tgz` 的绝对路径，点击 **「安装」**。
3. 安装后若显示 **「立即启用」**，点击启用，否则点击 **「完成」**；从托盘完整退出并重开 DSH，确认版本已更新、原配置仍在。

旧宿主按包名或解压目录安装可能提示“已经安装”，优先改用新版 `.tgz`。确实无法原地更新时，才考虑在插件详情卸载后重新安装；正常卸载保留配置和程序缓存。

</details>

更新失败时，DSH `0.2.2-rc.1` 会尝试恢复旧包，但恢复本身也可能失败。先查看更新结果，必要时用**兼容当前宿主**的已发布 `.tgz` 恢复；不要删除配置或缓存。

## 支持范围

**0.4.5 的版本准入与实测承诺分开。** 声明接受 `>=0.2.1-rc.2`，不设未来上界，
达到最低版本即可尝试运行，正式版、RC、alpha、beta均不要求确认精确版本对，
也不需要等待维护者为该宿主补充测试结果。允许运行不等于已经实测。

插件直接初始化真实服务；诊断失败不会关闭已正常运行的搜索。实际搜索接管失败时
明确报错，不自动切回官方搜索。设置页独立加载，聊天卡片或GitHub功能异常不影响核心搜索。

下表保留 0.4.0 开发阶段的具名宿主验证。0.4.1 功能候选已完成离线回归、浏览器检查，
并通过固定 Windows rc.5 实例的用户人工验收，包含稳定性修复和专属插件图标。
0.4.5 侧栏功能候选已在 Windows 上通过 `0.2.1-rc.2`、`0.2.2-rc.5` 官方宿主后端的 Web 界面检查，并在隔离的 `0.2.2-rc.5` Desktop 完成人工验收。
自动搜索使用本地合成上游，不代表真实付费来源的搜索质量；正式包按其自身哈希单独核验。
原人工验收与宿主矩阵保留各自包的验证范围，没有重跑完整矩阵。
不同阶段的包身份与验证范围见[支持矩阵](./support-matrix.json)。

| 系统 | 入口 | 已覆盖的 DSH 版本 | 验证情况 |
| --- | --- | --- | --- |
| Windows x64 | Desktop | `0.2.1-rc.2`、`rc.3`、`rc.5`，`0.2.2-rc.1` ～ `rc.3` | 取消预检后的基线六版 18 场景通过；后续 GitHub 修复包在 rc.5 人工验收通过 |
| macOS Apple Silicon | Desktop | `0.2.1-rc.2`、`rc.3`、`rc.5`，`0.2.2-rc.1` ～ `rc.3` | 较早 0.4.0 基线六版通过；取消预检及后续修复尚未做 macOS 实机复验 |
| Linux x64（WSL Ubuntu 22.04） | CLI/Web | `0.2.1-rc.2` ～ `rc.5`，`0.2.2-rc.1` ～ `rc.3` | 取消预检后的基线七版 1373 项 Web 检查及 21 项合同验证通过 |

- **共用一个安装包**。rc.4 Desktop 的关键宿主源码与已测 rc.3 / rc.5 一致，未单独实测官方 rc.4 桌面发行包。
- **版本分别看**：DSH、DSH Plugin Hub 和 `dsh-grok-search` 各自独立编号；真正的 DSH `0.1.0` 低于本项目准入下限。
- **区分入口**：Windows/macOS 的独立 CLI/Web 不在本次支持范围；Linux rc.2 使用 WSL Ubuntu 22.04 验证，不等同原生 Linux 实机。
- **操作系统版本**：Windows 11 x64、macOS 15 Apple Silicon、WSL Ubuntu 22.04 是现有验证环境；DSH 版本兼容不等于所有操作系统版本已实测。Windows 10 与原生 Linux 桌面的文件打开尚无实机验证。
- **运行时要求**：DSH `0.2.2-rc.1` / `rc.2` 需要 Node.js ≥ `24.9`；Desktop 自带运行时，CLI/Web 用户须自行满足此要求。插件没有自动升级全局 Node.js。
- **复用已有后端**：已验证 `grok-search-rs` 程序版本为 `0.1.26`；优先复用兼容安装，缺少时准备私有缓存，不升级全局程序或自动采用未经验证的版本。
- **兼容尝试不等于验收通过**：达到硬下限的表外版本会直接尝试运行，但不代表已通过相应 DSH 版本、平台与入口的验收。

### 兼容状态

`engines.dsh` 保留 `>=0.2.1-rc.2` 的硬下限，不设未来版本上限。高于下限的稳定版、
RC、alpha、beta 和其他预发布版本都直接尝试运行；无法读取或解析 DSH 版本时继续加载，
不会仅因版本未知或未验证就判定不兼容。版本未验证不等于已通过实机验收。

兼容提示只覆盖两种实际状态：核心搜索当前被阻断，或设置/GitHub 等可选功能确实不可用。
可选功能异常不会停掉核心搜索，也不会因启动诊断未通过而关闭插件。实际启动或接管失败时
可以重新尝试，设置页仍可读取和修改配置。失败搜索不会自动转交给 DSH 官方付费搜索；
普通可用状态不显示兼容提示，状态 RPC 失败本身也不会伪造不兼容结论。

## 隐私与费用

> **配置历史可能包含明文 Key/Token。** `grok-search/config-history/` 保存修改前的完整配置，删除当前 Key 不会擦除历史中的旧值。`0.3.0` 在保存后维护历史，保留30天、最多20份，立即撤销与恢复目标受保护；长期未操作时过期文件可能暂留。请保护配置与历史文件，不要提交到 Git、上传公开网盘或附在问题反馈中。

- **查询去向**：搜索内容会发送给实际使用的服务或自定义网关；回退时，同一查询可能依次发给多家。
- **设置页访问**：搜索正文、账户额度和明文 Key 仅经已认证的本机直连或 HTTPS 读取。远程 HTTP 只展示脱敏配置，禁止查看、复制、提交明文 Key 或修改服务地址。
- **额度查询**：只请求对应配置地址，不跟随重定向，也不把自定义服务的 Key 转发给官方。
- **费用**：搜索和诊断均可能消耗额度。Grok API 或兼容网关按各自规则计费，聊天订阅不等于免费 API。主搜索可能预取补充来源；失败、超时或取消仍可能产生费用。

## 常见问题

<details>
<summary>Plugin Hub / dsh-market / 按名称安装失败，怎么处理？</summary>

先看报错发生在哪一步：

- **预览新版，报错却针对旧版**：先核对报错中的实际插件版本，再返回 **DSH 原生「添加插件」**，填写 `dsh-grok-search@0.4.5`；不要只重复点击原请求的重试。Hub 或市场目录也可能滞后，不要将带版本的名称填进只接受裸包名的输入框。策略说明见[方式一](#方式一在-dsh-中按名称安装)，不通过兼容性豁免强行加载旧版。
- **`Cannot find module ...pnpm/bin/pnpm.mjs`**：DSH 自带安装工具缺失或其路径失效，尚未执行插件代码；改用 Hub、本地目录或 `.tgz` 也依赖它。完整退出 DSH，通过[官方发行页](https://github.com/deepseek-ai/deepseek-harness/releases)修复或重新安装**完整应用程序**，保留现有用户数据目录与 `grok-search-rs` 共享配置。不要仅复制一个 `pnpm.mjs`、清空 `.dsh` 或重配 Key；全局安装 pnpm 也不能补齐该应用内路径。

安装器恢复正常后再重试；仍失败时附上 DSH、Hub、实际插件版本及脱敏错误日志。安装结果以宿主提示为准。

</details>

<details>
<summary>Rust 内核有什么优势？需要再手动安装 grok-search-rs 吗？</summary>

`grok-search-rs` 是由 [Episkey-G](https://github.com/Episkey-G) 开发的 **Rust 原生 MCP 搜索后端**。本插件调用它执行 Grok 主搜索，并提供 DSH 原搜索工具接入、可视化配置、补充来源回退、诊断、进程管理和恢复。单独配置 `grok-search-rs` MCP 不会自动接管 DSH 原有的 `web_search`。

通常不用手动安装：已有兼容的 `grok-search-rs` 程序就复用，没有才下载到当前 DSH profile 的私有缓存，不改变其他 Agent 的程序路径或创建第二份 `grok-search-rs` 配置。上游程序新版未经验证时会明确提示，不盲目安装。

一个 DSH 实例串行复用一个受管的 `grok-search-rs` MCP 会话，程序空闲五分钟后退出；最多一个活动查询、十六个排队查询，不会每次搜索都累积一个后台进程。DSH `0.2.2-rc.2` 默认单次可派发十条查询；排队容量有界且不增加上游并发或总等待预算，持续过载时仍会明确报忙。

**原生执行与多源搜索，是两层不同的优势。** Rust 内核承担 Grok 主搜索的本地执行；DSH 接入、设置界面和直接补充来源调用由 JavaScript 实现，不是整套插件都由 Rust 编写。搜索能力来自实际使用的模型与来源，插件保留返回的摘要、引用和路由信息，方便核对结果。

</details>

<details>
<summary>卸载会删除 Key 和配置吗？</summary>

不会。卸载保留 `grok-search-rs` 共享配置，以及当前 DSH profile 目录下的数据：

| 位置（相对当前 profile） | 内容 |
| --- | --- |
| `grok-search/runtime-cache/` | 下载的 `grok-search-rs` 程序与校验记录 |
| `grok-search/preferences.json` | 当前 DSH profile 的搜索偏好、GitHub 读取授权和侧栏入口开关，不保存 Key |
| `grok-search/compatibility-state.json` | 兼容状态及历史确认/提醒元数据；不决定运行许可，不保存 Key |
| `grok-search/config-history/` | 保存前的完整配置历史，**可能包含明文 Key/Token** |
| `control-intent.records/` | 接管与恢复记录 |

profile 通常位于 `<DSH 主目录>/profiles/<profile 名>`；Desktop 使用 `desktop`，上文 CLI/Web 命令使用 `web`。数据保留与保护说明见[更新已有版本](#更新已有版本)和[隐私与费用](#隐私与费用)。

</details>

## 写在最后：参与开发、反馈与致谢

如果你手痒想自己改源码或者做完后打包验一遍，建议先准备好 **Node.js ≥ 24.9**，然后按顺序跑这四条命令：

```shell
npm ci --ignore-scripts --legacy-peer-deps=false
npm run build:client
npm run test:all
npm run pack:release
```

- **给维护与二开的小提醒**：`pack:release` 会严格核对 `src/client.js` 有没有同步重新生成、并且逐文件校验打出来的 `.tgz` 和当前源码是不是完全对得上——它不会偷偷替你重新 build 或跳着跑测试，所以打包前记得把前三条都跑过一遍；如果想跑离线浏览器回归可以用 `npm run test:ui`（同样只打本地合成服务，不代表实机付费上游）；最终发布的验收记录必须对应正式包的 SHA-256，开发过程里的自测日志不会作为对外交付承诺。
- **提建议和报 Bug**：遇到问题欢迎来 [Issues](https://github.com/Lain-in-coding/dsh-grok-search/issues) 跟我说一声。带上你的**操作系统、DSH 版本、插件版本、`grok-search-rs` 程序版本、选用的模型名字、看到的错误码和怎么触发的**就行——**发截图或日志前千万记得把 API Key、完整配置文件和个人路径打个码！** 本项目按 [MIT 许可证](./LICENSE) 开源。

[提交问题](https://github.com/Lain-in-coding/dsh-grok-search/issues) · [版本发布页](https://github.com/Lain-in-coding/dsh-grok-search/releases) · [MIT 许可证](./LICENSE)

如果这个小插件正好也帮你省下了冤枉钱、让搜索顺手了不少，欢迎随手点一颗 [Star](https://github.com/Lain-in-coding/dsh-grok-search) 支持一下！

---

## 致谢

感谢 [Episkey-G](https://github.com/Episkey-G) 创建并维护 [grok-search-rs](https://github.com/Episkey-G/GrokSearch-rs)（[MIT 许可证](https://github.com/Episkey-G/GrokSearch-rs/blob/main/LICENSE)）。这个 Rust 编写的 MCP 搜索后端是本插件 Grok 主搜索能力的基础；我们在其之上提供 DSH 原工具接入、可视化配置、多来源回退和进程管理。

如果你也想在其他 MCP 客户端使用这些能力，欢迎阅读 [grok-search-rs 的使用说明](https://github.com/Episkey-G/GrokSearch-rs#readme)，了解上游的功能与更新。两个项目独立维护。

感谢 [LINUX DO](https://linux.do/) 提供技术交流与开源分享的社区空间。
