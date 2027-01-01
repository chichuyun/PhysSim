# PhysSim 大学物理交互式仿真软件

PhysSim 是一款面向大学物理课程的跨平台桌面交互式仿真软件，提供 Windows 与 Linux 版本。它将课程中的力学、振动与波动、热学、电磁学、波动光学、相对论和量子理论基础做成可调参数、可暂停、可复算的数值实验：拖动参数或切换预设，动画、图表、读数和公式会同步响应。

> 项目主页：<https://github.com/chichuyun/PhysSim>  
> 作者与版权持有人：[chichuyun](https://github.com/chichuyun)  
> 问题反馈与邮箱：[442307054@qq.com](mailto:442307054@qq.com)

当前第一版包含 **8 章、52 个交互实验、193 条关键公式和 142 组结果图**。52 个实验中有 **29 个基础型**与 **23 个综合型**；综合型在章节页提示先修知识点与建议学习顺序。

> 本仓库为可编译 exe 的精简源码版：保留编译与运行所需源码、清单、公式、字体、结果图和授权文件；开发脚本、测试、模型说明卡、内部文档、历史 PDF 与可执行文件不随仓库发布。

## 目录

- [1. 软件特点](#1-软件特点)
- [2. 界面与交互](#2-界面与交互)
- [3. 实验清单](#3-实验清单)
- [4. 物理模型与数值方法](#4-物理模型与数值方法)
- [5. 技术栈](#5-技术栈)
- [6. 仓库结构](#6-仓库结构)
- [7. 构建与运行](#7-构建与运行)
- [8. 许可、版权与联系方式](#8-许可版权与联系方式)

## 1. 软件特点

- **按课程章节组织**：首页为 8 张章节卡，章内以多列实验卡片展示；点击卡片即进入实验。
- **每道题都是可操作的参数实验**：有参数滑块、单位与范围、预设场景，以及播放/暂停、重置、速度和进度控制。
- **真实数值模型驱动**：桌面端由 Rust `phys-core` 实时求解，不是预录的固定动画；设置变化会重新调用模型。
- **多视图联动**：主画布使用真实物理示意、场图、相位图、粒子图、谱图或参数扫描图样，下方配合时间曲线或诊断图；数值读数、误差与守恒量同步更新。
- **统一的单列 readout legend**：每题右侧保留单列、圆角框的读数图例，并可在顶部放颜色/线型样本。
- **右侧实例信息卡**：导读与预测、易错提醒、关键公式、结果图分区展示；公式带适用条件、符号说明，并随参数高亮。
- **公式与字体离线预渲染**：公式以构建期 KaTeX 数据呈现，数学文本与图表由 Canvas 绘制；所有字体、图片和计算均随软件离线提供。
- **全屏桌面体验**：默认全屏启动；为保证公式与图形清晰，界面按系统原生像素渲染，不进行整体 CSS 放大。

## 2. 界面与交互

### 2.1 首页与章节页

首页有 8 张章节卡，左侧显示章节名称、题数、主线/并行机动和接入进度，右侧是一段本章学习目标摘要，而不是内部实验的逐项列表。进入章节后，实验以多列卡片排列：1920×1080 下通常每行 5 张，每张卡片带编号、角色、引擎和核心知识点标签；整张卡片可点击，没有独立的“打开仿真”按钮。

### 2.2 实例页

实例页左侧为实验区，右侧为固定的文字信息卡。不同题目可以使用不同的左侧布局：例如布朗运动的方形随机游走、三维透视的光学光路、粒子盒、场图和扫描图样等；右侧统一负责阅读与参考，不强制所有实验共用同一种“三框”结构。

### 2.3 公式、结果图与读图

- 每个实例的关键公式带条件与符号说明；参数变化时会对相关公式做高亮。
- 结果图提供软件复算、参数扫描/收敛验证和参考对比等来源说明；点击可放大。
- 软件复算说明中，`phys-core 0.1.0` 等版本文字按普通正文显示，只有明确的数学标记或科学记数法才进入公式字体，避免把版本号误当成数学公式。

## 3. 实验清单

以下为当前发布版实际包含的 52 个实验。标题与右侧 InfoCard 一致；清单 ID 对应 `content/simulations/<id>.json`。

### 第 1 章 力学基础(12 个)

| #   | 实验                  | 清单 ID                      | 核心知识点          | 类型  |
| ---:| ------------------- | -------------------------- | -------------- | --- |
| 1   | 牛顿第一定律与惯性参考系        | `newton-inertial-frame`    | 牛顿第一定律与惯性参考系   | 基础型 |
| 2   | 含二次阻力的抛体轨迹模拟        | `projectile-drag`          | 二维抛体运动与空气阻力    | 综合型 |
| 3   | 空投物资的有阻力弹道模拟        | `airdrop-drag`             | 二维抛体运动与阻力模型    | 综合型 |
| 4   | 变力做功、功率与动能定理        | `variable-force-work`      | 变力做功、功率与动能定理   | 基础型 |
| 5   | 乒乓球反弹与碰撞事件检测        | `bouncing-ball-events`     | 动量定理与碰撞事件检测    | 综合型 |
| 6   | 变质量系统与火箭方程          | `rocket-equation`          | 变质量系统与火箭方程     | 基础型 |
| 7   | 质点系动能定理、功能原理与质心运动定理 | `particle-system-theorems` | 质点系动能定理与质心运动定理 | 综合型 |
| 8   | 飞轮启动与制动的定轴转动模拟      | `flywheel-rotation`        | 定轴转动定律与转动动能    | 基础型 |
| 9   | 卫星轨道与引力弹弓的数值模拟      | `gravity-assist-flyby`     | 引力弹弓与机械能、角动量守恒 | 综合型 |
| 10  | 有心力场中质点轨道的数值模拟      | `central-force-orbit`      | 中心力场中的轨道与角动量守恒 | 基础型 |
| 11  | 双摆混沌与李雅普诺夫指数        | `double-pendulum-chaos`    | 约束系统混沌与李雅普诺夫指数 | 综合型 |
| 12  | 水星近日点进动的数值模拟        | `mercury-precession`       | 中心力场微扰与水星近日点进动 | 综合型 |

### 第 2 章 简谐振动与机械波(7 个)

| #   | 实验                 | 清单 ID                   | 核心知识点          | 类型  |
| ---:| ------------------ | ----------------------- | -------------- | --- |
| 1   | 大角度单摆非线性振动的RK4数值模拟 | `large-angle-pendulum`  | 非线性单摆的周期修正与能量  | 基础型 |
| 2   | 阻尼振动的RK4相图与能量      | `damped-oscillator-rk4` | 阻尼振动与相图        | 基础型 |
| 3   | 受迫阻尼单摆的倍周期分岔与混沌阈值  | `driven-pendulum-chaos` | 受迫振动、共振与混沌分岔   | 综合型 |
| 4   | 李萨如图形的参数扫描与识别      | `lissajous-figures`     | 垂直简谐振动合成与李萨如图形 | 基础型 |
| 5   | 拍与乐器音的时域合成频谱       | `beats-timbre-spectrum` | 同方向振动合成、拍与频谱   | 基础型 |
| 6   | 双自由度耦合摆的拍振与能量交换    | `coupled-pendulums`     | 耦合振子的简正模与能量交换  | 综合型 |
| 7   | 吉他弦拨弦振动的有限差分模拟     | `guitar-string-fd`      | 弦驻波与有限差分色散     | 综合型 |

### 第 3 章 热力学与气体动理论(6 个)

| #   | 实验                | 清单 ID                         | 核心知识点              | 类型  |
| ---:| ----------------- | ----------------------------- | ------------------ | --- |
| 1   | 热力学循环、制冷机与热力学第二定律 | `carnot-refrigerator`         | 热力学循环与热力学第二定律      | 基础型 |
| 2   | 能量均分定理与自由度热容      | `equipartition-heat-capacity` | 能量均分定理与热容          | 基础型 |
| 3   | 硬球分子动力学模拟理想气体     | `hard-sphere-md`              | 理想气体压强与麦克斯韦分布的分子模拟 | 综合型 |
| 4   | 布朗运动与扩散的蒙特卡洛模拟    | `brownian-diffusion`          | 布朗运动与扩散的蒙特卡洛方法     | 基础型 |
| 5   | 稀薄气体绕流的直接模拟蒙特卡洛   | `dsmc-rarefied-flow`          | 稀薄气体输运的DSMC模拟      | 综合型 |
| 6   | 多层热防护结构温度场的有限差分模拟 | `thermal-protection-fd`       | 多层热防护温度场与第一定律      | 综合型 |

### 第 4 章 静电场(5 个)

| #   | 实验                 | 清单 ID                        | 核心知识点          | 类型  |
| ---:| ------------------ | ---------------------------- | -------------- | --- |
| 1   | 电偶极子场线追踪与高斯定理验证    | `dipole-field-lines`         | 高斯定理与电偶极子场线    | 综合型 |
| 2   | 镜像法与导体边界的静电场模拟     | `image-charge-conductor`     | 导体边界与镜像法       | 基础型 |
| 3   | 静电偏转场中带电液滴的轨迹模拟    | `charged-droplet-deflection` | 带电粒子在匀强电场中的偏转  | 综合型 |
| 4   | 平行板与同轴电容器电场的有限差分解  | `capacitor-field-fd`         | 平行板与同轴电容器的电容电场 | 综合型 |
| 5   | 介质与导体混合边界的电场蒙特卡洛模拟 | `mixed-dielectric-mc`        | 有介质高斯定理与混合边界条件 | 综合型 |

### 第 5 章 磁场与电磁感应(5 个)

| #   | 实验          | 清单 ID                     | 核心知识点           | 类型  |
| ---:| ----------- | ------------------------- | --------------- | --- |
| 1   | 载流圆环与螺线管磁场  | `carrying-loop-solenoid`  | 毕奥-萨伐尔定律与安培环路定理 | 基础型 |
| 2   | 带电粒子回旋与螺旋运动 | `cyclotron-helix`         | 洛伦兹力与带电粒子回旋运动   | 基础型 |
| 3   | 磁偶极子与磁镜约束   | `magnetic-mirror`         | 非均匀磁场中的磁镜约束     | 综合型 |
| 4   | 导体框进出磁场的制动  | `conductor-frame-braking` | 法拉第电磁感应与自感制动    | 综合型 |
| 5   | 电磁铁励磁与涡流磁扩散 | `eddy-em-electromagnet`   | 涡流磁扩散与RL励磁      | 综合型 |

### 第 6 章 波动光学(8 个)

| #   | 实验             | 清单 ID                             | 核心知识点         | 类型  |
| ---:| -------------- | --------------------------------- | ------------- | --- |
| 1   | 双缝与多缝干涉的复振幅求和  | `multi-slit-interference`         | 杨氏双缝与多缝干涉     | 基础型 |
| 2   | 薄膜等倾干涉与增透/增反膜  | `thin-film-characteristic-matrix` | 等倾干涉与增透、增反膜   | 基础型 |
| 3   | 劈尖干涉           | `wedge-interference`              | 等厚干涉与劈尖       | 基础型 |
| 4   | 牛顿环与等厚干涉测曲率半径  | `newton-rings`                    | 等厚干涉与牛顿环      | 基础型 |
| 5   | 光栅衍射强度、缺级与分辨本领 | `grating-diffraction`             | 光栅方程、缺级与分辨本领  | 基础型 |
| 6   | 单缝与圆孔衍射的角谱法模拟  | `diffraction-aperture`            | 单缝与圆孔远场衍射     | 综合型 |
| 7   | 偏振光与波片的琼斯矩阵模拟  | `jones-polarization`              | 偏振态、马吕斯定律与波片  | 基础型 |
| 8   | 光纤孤子的分步傅里叶模拟   | `fiber-soliton`                   | 光纤孤子与非线性薛定谔方程 | 综合型 |

### 第 7 章 相对论(3 个)

| #   | 实验                    | 清单 ID                      | 核心知识点           | 类型  |
| ---:| --------------------- | -------------------------- | --------------- | --- |
| 1   | 洛伦兹变换、尺缩效应与时间膨胀       | `lorentz-transforms`       | 洛伦兹变换、时间膨胀与长度收缩 | 基础型 |
| 2   | 相对论动力学与质能关系           | `relativistic-accelerator` | 相对论动量、能量与质能关系   | 基础型 |
| 3   | 史瓦西黑洞引力透镜效应的数值模拟与光线追踪 | `schwarzschild-lensing`    | 史瓦西时空与引力透镜      | 综合型 |

### 第 8 章 量子理论(6 个)

| #   | 实验           | 清单 ID                  | 核心知识点        | 类型  |
| ---:| ------------ | ---------------------- | ------------ | --- |
| 1   | 黑体辐射与普朗克公式   | `blackbody-planck`     | 黑体辐射与普朗克量子假设 | 基础型 |
| 2   | 光电效应与光子      | `photoelectric-effect` | 光电效应与光子      | 基础型 |
| 3   | 康普顿散射        | `compton-scattering`   | 康普顿散射与光子动量   | 基础型 |
| 4   | 玻尔氢原子模型与光谱跃迁 | `bohr-hydrogen`        | 玻尔氢原子模型与能级跃迁 | 基础型 |
| 5   | 德布罗意波与电子衍射   | `debroglie-electron`   | 德布罗意波与电子衍射   | 基础型 |
| 6   | 势垒与势阱中的量子隧穿  | `barrier-tunneling`    | 方势垒量子隧穿      | 基础型 |

## 4. 物理模型与数值方法

- **力学与轨道**：RK4、Velocity Verlet、中心力场轨道积分、事件检测(碰撞/反弹)、刚体转动与不可逆制动、混沌的李雅普诺夫指数。
- **振动与波**：单自由度/耦合振子 ODE、受迫与分岔扫描、FFT/频谱、有限差分弦振动、一维波动方程 FDTD。
- **热学与气体动理论**：热力学循环积分、能量均分采样、硬球事件分子动力学、布朗随机游走/扩散、DSMC、1D 多层热传导有限差分。
- **电磁场**：电偶极场线与高斯通量、镜像法、平行板/同轴电容器有限差分、混合介质随机游走、载流线圈与磁镜、回旋/螺旋运动、自感与涡流磁扩散。
- **波动光学**：多缝复振幅求和、特征矩阵薄膜干涉、牛顿环/劈尖等厚干涉、光栅衍射、单缝与圆孔角谱衍射、菲涅尔半波带、琼斯矩阵偏振、分步傅里叶光纤孤子；双缝/多缝、衍射、光栅与圆孔主画布使用真 3D 透视相机光路。
- **相对论与量子**：洛伦兹变换、相对论动力学、史瓦西测地线/引力透镜光线追踪、普朗克黑体辐射、光电效应、康普顿散射、玻尔能级、德布罗意电子衍射和方势垒隧穿。

## 5. 技术栈

PhysSim 采用“Rust 数值内核 + Svelte Web 前端 + Tauri 桌面外壳”的分层结构，运行时完全离线，核心数值计算不依赖外部服务。

### 5.1 桌面外壳与发布

- **Tauri 2**：Rust 桌面壳负责窗口、图标、应用生命周期与原生命令；前端通过 `@tauri-apps/api` 调用 Rust 命令。
- **Windows WebView2**：Windows 10/11 自带的 WebView2 Runtime 负责渲染 Svelte 界面；发布版为单个 `PhysSimTeaching.exe`，不随包附带额外 DLL 或 Python 运行时。
- **Linux WebKitGTK**：Ubuntu 24.04+（amd64）使用 WebKitGTK 4.1 渲染界面，发布版为 Debian 安装包 `PhysSim_0.2.0_amd64.deb`。
- **MSVC release 构建**：Rust 目标为 `stable-x86_64-pc-windows-msvc`，Cargo release profile 开启 `opt-level=3`、thin LTO、single codegen unit、strip 与 panic=abort。

### 5.2 Rust 物理内核

- **Rust 2021 workspace**，分为 `crates/phys-core`、`crates/phys-schema`、`crates/phys-app` 三个 crate。
- `phys-core` 以零外部数值依赖实现各题求解器、参数校验和内置测试；包含 RK4、Velocity Verlet、事件检测、有限差分、谱方法、FFT/分步傅里叶、蒙特卡洛、DSMC、矩阵与特征值、光线追踪和量子波函数等算法。
- `phys-schema` 使用 `serde`、`serde_json`、`schemars` 定义并导出实验清单的 JSON Schema。
- `phys-app` 使用 `serde`/`serde_json` 和 Tauri 2 把各模型封装为可调用的原生命令；参数、结果和数组序列化都集中在 Rust 端。
- 每个实验的数值误差、守恒量和参考解析解会在清单的 readout 或信息卡中显示，便于核对模型假设与参数范围。

### 5.3 前端与交互

- **Svelte 5**：使用 runes (`$state`、`$derived`、`$effect`) 构建响应式界面与实例页状态流。
- **TypeScript 5.9 + Vite 7**：类型检查、开发服务器与生产构建；`@sveltejs/vite-plugin-svelte` 负责 Svelte 编译。
- **Canvas 2D**：自研图表与舞台绘图适配器负责动画、坐标轴、曲线、热图/场图、光路、粒子与数值读数；主画布按题使用不同的物理示意布局。
- **Three.js 0.188**：用于硬球分子动力学以及部分电磁/近代物理/光学三维场景的 WebGL 渲染，与 Canvas 2D 普通图并存。
- **Platform Adapter**：`ui/src/lib/platform/` 隔离 Tauri 与 Web 环境；桌面端调用 Rust，浏览器端保留可扩展的 Web 适配层。
- **交互控件**：参数滑块、预设、播放/暂停、重置、速度、时间轴、幽灵对照/揭示进度、模式切换和导出入口都由组件统一管理。

### 5.4 数据、公式与字体

- **JSON 实验清单**：`content/simulations/*.json` 定义参数、预设、views、公式、结果图、readouts 和 model_id；`content/catalog.json` 定义章节、顺序和知识点。
- **Ajv 8**：前端加载时按 `content/schemas/manifest.v0.1.schema.json` 校验清单；`content/generated/formulas.json` 是公式的构建期预渲染数据。
- **KaTeX 0.16.22**：显示公式在开发阶段预渲染并内嵌；小型行内公式与读数字符由 Canvas LaTeX 排版器绘制，避免运行期联网加载。
- **WOFF2 子集字体**：中文宋体/黑体、西文 Bookman Old Style/等宽字体按 GB2312 与界面动态字符分片，通过 CSS `unicode-range` 按需加载；随包的许可证与字体来源信息在 `assets/` 和 `ui/public/licenses/`。
- **图像资产**：结果图存在 `ui/public/figures/<id>/`，每张提供 PNG 与 SVG；PNG 用于显示，SVG 用于缩放与归档。

### 5.5 开发与验证工具

- 开发工作区使用 **Python 3** 做参数化清单生成、字体子集构建、公式预渲染、数值审计和结果图生成；这些工具不进入精简发布仓库，生成后的目录/字体/公式/结果图已随源码提交。
- 质量门禁包括 `tsc --noEmit`、`svelte-check`、`vitest`、Rust 单元测试、JSON Schema 校验和本地 `scripts/ci.py`。
- 物理程序以单线程桌面 CPU 运行为目标；重计算采用较小网格、事件驱动、预计算或仅渲染代表性场线/粒子，普通笔记本即可运行。

## 6. 仓库结构

| 路径                                                     | 内容                                             |
| ------------------------------------------------------ | ---------------------------------------------- |
| `crates/phys-core/`                                    | 不依赖外部数值库的 Rust 物理内核、各实验模型与单元测试                 |
| `crates/phys-schema/`                                  | 实验清单结构、JSON Schema 与校验                         |
| `crates/phys-app/`                                     | Tauri 2 桌面壳、Rust 命令、窗口配置与 Windows/Linux 打包配置          |
| `ui/src/`                                              | Svelte 5 + TypeScript 页面、Canvas 动画适配器、公式与信息卡组件 |
| `ui/public/`                                           | 结果图、品牌图、离线字体、第三方许可文本                           |
| `ui/index.html`、`ui/package*.json`、`ui/vite.config.ts` | 前端入口、依赖锁定与 Vite 构建配置                           |
| `content/catalog.json`                                 | 8 章 52 题目录、教学顺序与学习摘要                           |
| `content/simulations/`                                 | 52 份可运行实验清单，定义参数、预设、公式、读数与结果图                  |
| `content/generated/formulas.json`                      | 公式的构建期预渲染数据                                    |
| `content/schemas/`                                     | 清单 schema 与类型声明                                |
| `assets/`                                              | 品牌资源、字体来源信息、字体与第三方许可                           |
| `规范/tokens/`                                           | 界面 CSS 令牌                                      |

仓库不包含：`scripts/` 开发/出图脚本、`ui/tests/` 测试、`content/models/` 模型说明卡、`embed/`、项目文档、历史 PDF、模型卡、构建缓存或可执行文件。这些内容在开发工作区保留，其中二进制文件通过 GitHub Releases 分发。

## 7. 构建与运行

运行环境：Windows 10/11（已安装 WebView2 Runtime）或 Ubuntu 24.04+（amd64，已安装 WebKitGTK 4.1）；源码构建另需 Rust stable、Node.js 22+、npm 与 Git。

运行 Release 版本时，Windows 直接下载并双击 `PhysSimTeaching.exe`，无需安装 Python、Node 或 Rust，也不需要联网。Linux 下载 `.deb` 后执行：

```bash
sudo apt install ./PhysSim_0.2.0_amd64.deb
```

安装完成后可在应用菜单中找到 PhysSim，或在终端运行 `phys-app`。

源码构建（Windows）：

```powershell
cd ui
npm ci
npm run build
cd ..

cargo build -p phys-app --release
```

源码构建（Ubuntu 24.04，生成 `.deb`）：

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev patchelf
cd ui
npm ci
npm run build
cd ..
cd crates/phys-app
npx @tauri-apps/cli@2 build --bundles deb
```

前端构建产物位于 `ui/dist/`，Rust/Tauri 可执行文件位于 Cargo target 的 `release/phys-app`（Windows 为 `release/phys-app.exe`），Linux 安装包位于 `target/release/bundle/deb/PhysSim_0.2.0_amd64.deb`。仓库已包含字体 CSS、结果图、目录、公式预渲染数据，构建前无需重新运行数据生成脚本。`crates/phys-app/tauri.linux.conf.json` 为 Linux 平台打包配置，构建时由 Tauri CLI 自动合并。发布用的 Windows 单文件 exe 与 Linux 安装包可在 GitHub Releases 中获取。

## 8. 许可、版权与联系方式

- 软件与源码版权：Copyright (C) 2026 [chichuyun](https://github.com/chichuyun)。
- 项目主页：<https://github.com/chichuyun/PhysSim>
- 问题反馈与邮箱：[442307054@qq.com](mailto:442307054@qq.com)
- 除明确标注的第三方组件外，本项目采用 **GPL-3.0-or-later**；详见 `LICENSE` 与 `COPYRIGHT`。
- 第三方字体、KaTeX 与素材许可见 `assets/fonts/LICENSES/`、`ui/public/licenses/` 与 `assets/CREDITS.json`。
- 物理模型的教学说明、公式推导与结果图来源可在软件右侧信息卡中查看；本仓库为发布版精简源码，不含内部开发文档与脚本。
