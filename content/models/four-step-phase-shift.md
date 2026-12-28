# 物理模型卡：four-step-phase-shift

- 实例：`phase-shift-interferometry`(相移干涉条纹的图像处理)
- 章节：第 0 章 绪论 / 并行机动 / 标准
- 对应内核：`crates/phys-core/src/phase_shift.rs`
- 验证数据：`项目文档/data/m12_verification.json`

## 1. 模型与算法

在归一化坐标 \((x,y)\in[-1,1]^2\)、\(96\times96\) 像素网格上构造合成相位屏：

\[
\varphi(x,y)=2\pi\left[a(x^2+y^2)+b\exp\left(-\frac{(x-x_c)^2+(y-y_c)^2}{2w^2}\right)\right],
\quad x_c=0.18,\ y_c=-0.12.
\]

四步相移干涉图(\(k=0,1,2,3\))：

\[
I_k^{\text{clean}}=1+0.8\cos\left(\varphi+\frac{k\pi}{2}\right),\qquad
I_k=I_k^{\text{clean}}+0.8\epsilon\,n_k,
\]

\(n_k\sim\mathcal N(0,1)\) 由固定种子生成。四步解相位：

\[
\varphi^w=\operatorname{atan2}(I_3-I_1,\ I_0-I_2)\in(-\pi,\pi],
\]

再按行、列依次解包裹：

\[
\hat\varphi_{i,j}=\hat\varphi_{i,j-1}+\operatorname{wrap}\left(\varphi^w_{i,j}-\varphi^w_{i,j-1}\right),
\quad \operatorname{wrap}(d)=d-2\pi\operatorname{round}(d/2\pi).
\]

## 2. 假设与适用条件

1. 两束相干光背景与调制度均匀，参考相移精确为 \(0,\pi/2,\pi,3\pi/2\)，无相移误差。
2. 相邻像素真实相位差小于 \(\pi\)，否则解包裹出现 \(2\pi\) 跳变；本参数范围内满足。
3. 相位屏为理想合成模型，用于验证算法与误差传递；不对应具体样品或实验装置。
4. 解包裹结果含任意 \(2\pi\) 活塞，比较误差时按均值差对齐(仅用于教学评价，不参与重建)。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| defocus_waves | 离焦系数 a | wave | 0--3 | 1.5 |
| bump_waves | 局部形变幅度 b | wave | 0--2 | 0.8 |
| bump_width | 局部形变归一化宽度 w | -- | 0.08--0.45 | 0.2 |
| noise | 强度噪声(相对调制幅度) | -- | 0--0.2 | 0.03 |

## 4. 观测量

- 4 帧相移干涉图、包裹相位 \(\varphi^w\)、解包裹相位 \(\hat\varphi\)(rad)。
- 中心行相位剖面(真值对齐后与重建值)、相位误差 RMS 与最大值。
- 噪声扫描曲线：0--0.15 共 8 档的 RMSE。

## 5. 验证基准

- 无噪声(noise=0)：重建 RMSE \(<10^{-3}\,\mathrm{rad}\)，最大误差 \(<10^{-2}\,\mathrm{rad}\)；包裹相位全部落在 \((-\pi,\pi]\)。
- 默认噪声 0.03：RMSE \(2.14\times10^{-2}\,\mathrm{rad}\)，最大误差 \(8.27\times10^{-2}\,\mathrm{rad}\)。
- 误差随噪声单调增长(0.02 时 RMSE 0.0142，0.12 时 0.0859)；同参数结果逐位可复现。
- 参数越界或非有限显式报错。

## 6. 已知局限

- 不含实际相移误差(如移相器标定偏差)、散斑噪声、光强不均匀与条纹对比度变化。
- 简单行/列解包裹不处理孤立噪声点；实际图像需质量指导或最小二乘相位解包裹。
- 四步法只给出相对相位，不能直接得到绝对面形；需借助多波长或已知高度台阶标定。
