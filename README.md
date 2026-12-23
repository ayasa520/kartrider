# 逐光公路 · SOLAR GT

[B 站 Toy](https://www.bilibili.com/toy/solargt/index.html) · [发布动态](https://www.bilibili.com/opus/1284695357573300230) · [网页版](https://ayasa520.github.io/kartrider/) · [打开车库](https://ayasa520.github.io/kartrider/?garage) · [观看 AI 实跑](https://ayasa520.github.io/kartrider/?live)

一款用 WebGL 2 渲染的 3D 计时竞速游戏。16 条赛道涵盖城镇、森林、沙漠、冰川和中国主题。车辆、路面和天气在浏览器里实时渲染。进度、各车的个人最佳成绩和偏好设置保存在本机浏览器中。

## 操作

手机横竖屏都能玩，默认自动给油。左手转向，右手漂移、刹车或加速。漂移出弯后，看到“小喷”亮起就点一下。手动油门可以在驾驶设置中开启。

首页右上角和比赛暂停菜单都有全屏按钮。浏览器不允许直接全屏时，iPhone 可在 Safari 的页面菜单隐藏工具栏，或通过“共享”添加到主屏幕，作为网页 App 打开。

| 键盘 | 操作 |
| --- | --- |
| ↑ ↓ ← → 或 W S A D | 前进、刹车、转向 |
| Shift / Ctrl / X 或空格 | 漂移、氮气、超越 |
| R / C / Esc | 复位、切换镜头、暂停 |
| T / V | 切换天气、擦镜头 |
| G / M / Enter | 车库、赛道、开始比赛 |

车库内可以拖动旋转、双指或滚轮缩放、换色和对比数据。VORTEX 12 与 ROSSA GT 分别使用固定的物理参数。车库的起步曲线、加速时间和制动距离由构建脚本在高速公路起点用同一套物理引擎测量。AI 实跑使用 ROSSA GT，支持中途接管，不计入个人最佳。

## 本地运行

使用 Node.js 22 或以上版本、npm 和 Git。项目通过子模块固定 KartSim 版本，普通构建使用仓库中的赛道数据，无需下载完整的 LFS 资源库。

```sh
git clone https://github.com/ayasa520/kartrider.git
cd kartrider
GIT_LFS_SKIP_SMUDGE=1 git submodule update --init --depth 1
npm ci
npm run weights
npm run dev
```

打开 [本地游戏](http://127.0.0.1:4817/)。如需在同一局域网的手机浏览器试玩，可运行 `HOST=0.0.0.0 npm run dev`。构建工具会校验下载的 AI 权重，只提取推理所需的浮点数组。

| 命令 | 输出 |
| --- | --- |
| `npm run build:pages` | `dist-pages/`，适合发布到项目子路径，按需请求贴图 |
| `npm run build:toy` | `dist-bilibili/` 和 `solar-gt-bilibili.zip`，B 站 Toy 投稿包，内嵌贴图、赛道和实跑 AI |
| `npm run build` | `dist/` 和 `solar-gt-toy.zip`，资源内嵌 |
| `npm run build -- --no-weights` | `dist-lite/` 和 `solar-gt-lite-toy.zip`，不含神经网络权重，保留驾驶教学 |
| `npm run typecheck && npm test` | 类型、车辆、直道测试和 AI 跑圈检查 |
| `npm run test:geometry && npm run test:laps` | 赛道几何、护栏和整圈路面检查 |
| `npm run test:browser` | 先运行 `npm run build`，使用 Chromium 检查驾驶、车库和触控 |
| `DIST=dist-bilibili npm run test:browser` | 先运行 `npm run build:toy`，模拟 Toy 容器，检查沉浸模式、屏幕旋转和按钮边界 |

浏览器测试使用系统 Chromium 或 Playwright 的 Chromium。可通过 `CHROMIUM` 指定可执行文件路径。完整参考数据核对需要先在 KartSim 子模块中准备对应的 LFS 资源，再运行 `npm run tracks` 和 `npm test -- --reference`。

只有 B 站投稿包会加载 [Toy SDK](https://www.bilibili.com/toy/publish/sdk#safe-area)。在支持容器接口的客户端中，游戏随横竖屏和沉浸模式变化重新布置按钮，避开顶部和底部操作栏。普通浏览器继续使用网页全屏功能。

## 项目结构与来源

- `main` 保存源码，`gh-pages` 根目录提供在线版本。网页使用相对路径，接口和素材都由同一个站点提供。
- 车辆、场景与材质的实现位于 `src/art/`，贴图在 `assets/art/`。赛道物理数据、车辆数值和驾驶运行时来自 [KartSim](https://github.com/kbl13350/KartSim/tree/6c631c8ca1c8ad5986823602b1b5da181052a9e4)，提取方法见 `tools/extract.mjs`。
- 在线版本采用 [kartsim-rl](https://github.com/xyxjxyxj11-stack/kartsim-rl/tree/d79e086d5069e116894cacc6b531c5bc5aa5d235) 发布的 pulse 策略。测试工具也支持 [kartsim-ppo-village_R01](https://huggingface.co/daviddwlee84/kartsim-ppo-village_R01)。权重来源与校验值见 `tools/policy.mjs`。
- 渲染和压缩依赖 Three.js、fflate 和 pako，相关许可文本随构建产物附带。第三方代码、数据、模型和商标的权利归各自权利人所有。本项目为非官方的技术实验。
