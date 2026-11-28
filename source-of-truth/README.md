# 记忆花园工作区目录图

## 工作区

| 目录 | 职责 |
| --- | --- |
| [source-of-truth/](./) | 源码与资源的目录索引。项目约定见 [AGENTS.md](../AGENTS.md)，运行方式见 [README.md](../README.md)。 |
| [src/](../src/) | 三个体验入口、界面、渲染器与地点数据。 |
| [public/assets/](../public/assets/) | 网页实际加载的矢量地图、花图、模型、字体和记忆媒体。 |
| [scripts/](../scripts/) | 生成地图图包、花图和字体，处理音频。 |
| [tests/](../tests/) | 用 Node 测试路由、花园生长、互访状态、媒体和资料完整性。 |
| [.github/workflows/](../.github/workflows/) | GitHub Pages 的构建与部署。 |
| [作品集/](../作品集/) | 展板和流程图的本地导出文件。 |
| [版本存档/](../版本存档/) | 原型的历史快照。 |

## 流动地图与双城互访

[flow.html](../flow.html) 加载 [src/flow/main.js](../src/flow/main.js)。页面入口负责切换表面和路由，界面通用样式位于 [style.css](../src/flow/style.css)。

| 目录 | 职责 | 代表文件 |
| --- | --- | --- |
| [cover/](../src/flow/cover/) | 首页花丛、开场手势，以及首页与地图共用的花片绘制线程。 | [landing.js](../src/flow/cover/landing.js)、[coverPlates.js](../src/flow/cover/coverPlates.js) |
| [atlas/](../src/flow/atlas/) | 全国、城市和地点导航，矢量底图、地点坐标与街区花丛。 | [levels.js](../src/flow/atlas/levels.js)、[FlowBasemap.js](../src/flow/atlas/FlowBasemap.js) |
| [flowers/](../src/flow/flowers/) | 城市花谱、花冠形态、花瓣纹理与涟漪。 | [flowerBook.js](../src/flow/flowers/flowerBook.js)、[flowerForms.js](../src/flow/flowers/flowerForms.js) |
| [garden/](../src/flow/garden/) | 花田生长、地点记录、选花阅读和访客留言。 | [garden.js](../src/flow/garden/garden.js)、[gardenEvents.js](../src/flow/garden/gardenEvents.js) |
| [exchange/](../src/flow/exchange/) | 双城邀请、两份到访进度、双方评价，以及在浏览器中保存记录。 | [model.js](../src/flow/exchange/model.js)、[panel.js](../src/flow/exchange/panel.js)、[store.js](../src/flow/exchange/store.js) |
| [shared/](../src/flow/shared/) | 跨场景使用的坐标换算、画布像素预算和邀请弹窗生命周期。 | [geometry.js](../src/flow/shared/geometry.js)、[renderBudget.js](../src/flow/shared/renderBudget.js) |
| [fonts/](../src/flow/fonts/) | 中文植物标题字与界面字体。 | [flow-vine.woff2](../src/flow/fonts/flow-vine.woff2)、[flow-sans.woff2](../src/flow/fonts/flow-sans.woff2) |

互访面板让访客选择所在城市和目的地。发送者打开一份邀请申请时，`makeVisits` 为两位参与者分别建立方向相反的记录，每份各有自己的日期、到访状态和评价。入口、状态函数和验证样例分别在 [panel.js](../src/flow/exchange/panel.js)、[model.js](../src/flow/exchange/model.js) 和 [flow-exchanges.test.mjs](../tests/flow-exchanges.test.mjs)。

## 原版地图、PNG 花园与共用代码

| 目录 | 职责 |
| --- | --- |
| [atlas/](../src/atlas/)、[data/](../src/data/) | 原版地图、地点花种、资料来源和地点收藏。Flow 复用其中的图幅与原始地点记录。 |
| [app/](../src/app/)、[scene/](../src/scene/)、[flowers/](../src/flowers/)、[effects/](../src/effects/) | Three.js 场景和花田运行时、PNG 与 GLB 渲染器、粒子效果。 |
| [input/](../src/input/)、[interaction/](../src/interaction/)、[utils/](../src/utils/) | 指针输入、地面射线拾取和随机采样。 |
| [memory/](../src/memory/)、[audio/](../src/audio/)、[i18n/](../src/i18n/) | 记忆卡、访客附件、音频和语言控制。 |

原版的两个花田入口分别为 [png-main.js](../src/png-main.js) 和 [model-main.js](../src/model-main.js)。
