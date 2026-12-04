# 心智训练站

心算、N-back、舒尔特方格、斯特鲁普、序列记忆、冥想六大训练模块 + 统计页 + 心法阁两篇内容页（知行合一 / 内心境界）。纯静态无构建（ADR-0010/0011）：源码即产物，零运行时第三方依赖，部署为 Cloudflare assets-only Worker（Vercel 镜像同步部署），训练记录存浏览器 localStorage（ADR-0012）。

> 前身是中文博客（Astro + D1 + 站内编辑），2026-11-09 换血转型（ADR-0010）；博客时代的决策存档于 `docs/adr/` 的 0001–0009。2026-11-20 扩充三模块并全站重设计为「光谱训练馆」（ADR-0015/0016）。2026-12-04 新增心法阁两篇介绍与指导页（ADR-0017）。

## 页面

| 路由 | 内容 |
| --- | --- |
| `/` | 首页：今日光谱 + 六模块入口（能力标签/今日状态/上次成绩）+ 最近训练 |
| `/math/` | 心算：三档难度限时冲刺（30/60/120 秒），键入作答 |
| `/nback/` | 单位置 N-back：n 1–5，一轮 20+n 个刺激，空格匹配 |
| `/schulte/` | 舒尔特方格：3/4/5 阶乱序数字按序点完，首点起计时 |
| `/stroop/` | 斯特鲁普：4/6 色色词冲突，选墨色不选字义，30 题测干扰效应 |
| `/span/` | 序列记忆：复现闪光顺序，一轮加一格，点错即止，上限 12 格 |
| `/meditation/` | 冥想：静坐计时 + 可选呼吸引导（4 秒吸/4 秒呼）+ 合成钟声 |
| `/stats/` | 统计：总览、今日光谱、能力光谱、每模块近 30 次趋势、明细筛选、导出备份 |
| `/zhixing/` | 心法阁 · 知行合一：误解对照、《传习录》五句、潜意识冰山模拟器（13 件控件）、五步功夫、龙场时间线、六训练场映射、知而不行门诊、七日入门 |
| `/jingjie/` | 心法阁 · 内心境界：十重详解（信号/练法/出处/对应训练）、十重自评雷达与条形图谱、阶梯侧栏、刺激—反应对照、二十一日练习 |

心法阁两页是**介绍与指导**，不是训练模块：不写会话日志、不进统计（ADR-0017）。正文无 JavaScript 也照常可读。

## 本地开发

```bash
npm install
npm run dev        # http://localhost:4321
```

ES modules 不能用 `file://` 直开（CORS 拦截），必须走 HTTP——任何静态服务器都行（`npx serve .`、`python -m http.server`）。

## 验证与部署

```bash
npm run check      # 全部站点 JS 语法检查（node --check）
npm run dev        # 本地预览 http://localhost:4321
```

**部署 = push 自动触发**（Cloudflare Workers Builds）：push 到 main 后，Cloudflare 构建机自动执行 `npx wrangler deploy`——wrangler 只在 Cloudflare 侧运行，仓库内零安装。Worker 身份由根目录 `wrangler.json` 定义（assets-only：无 main、无绑定、无 D1/KV），站点排除清单见 `.assetsignore`。

控制台侧一次性配置：Workers & Pages → 该 Worker → Settings → Build → 连接 Git 仓库；Build command 留空（纯静态无构建），Deploy command 填 `npx wrangler deploy`。没有 D1、没有 KV、没有 Access——没有什么要配的。

**Vercel 镜像部署**：同一份 push 也会触发 Vercel 构建机执行根目录 `vercel.json#buildCommand`——语法检查后，`scripts/vercel-build.mjs` 按 `.assetsignore` 把站点文件原样复制进 `public/`（Vercel 要求的输出目录），零转换。`404.html` 由 Vercel 自动识别为 404 页。Vercel 控制台无需改任何设置（vercel.json 已覆盖构建命令与输出目录）。

## 数据与备份（重要）

- 训练记录唯一真源 = 浏览器 localStorage（key `mindgym:v1:sessions`），**清除站点数据 = 全丢**。
- `/stats/` 页「导出 JSON 备份」是唯一备份手段，定期导。
- 导入（恢复）未立项（ADR-0012）；多设备不同步是设计如此。
- 钟声与提示音由 Web Audio 实时合成，无音频文件；顶栏静音开关一键关掉全站声音（偏好存 `mindgym:v1:sound`，默认开）。
- 心法阁的勾选、自评滑块与视图偏好存 `mindgym:v1:xinfa`（界面偏好，非训练数据）；清站点数据同样会丢，可用页内「导出 JSON」留底。

## 旧博客遗留清理（一次性）

代码库已不引用 D1 与旧 Worker。Cloudflare 控制台里的旧 `astro-blog-starter-template` Worker、`blog` D1 数据库，确认不再需要后手动删除。博客内容的历史备份（如 `content-export/`）不随本仓库。
