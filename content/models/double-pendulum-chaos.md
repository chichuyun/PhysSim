# 物理模型卡:double-pendulum-chaos

- 实例:`double-pendulum-chaos`(双摆混沌与李雅普诺夫指数)、`double-pendulum-conservation`(双摆的混沌与守恒律：数值模拟与验证)
- 章节:第 1 章 力学基础 / 主线 / 旗舰 与 标准
- 对应内核:`crates/phys-core/src/double_pendulum.rs`
- 参考数据:`项目文档/data/m13_verification.json` 的 `double_pendulum` 段

## 1. 方程

两个平面双摆的质量为 m1、m2,杆长 l1、l2,与竖直向下方向的夹角为 theta1、theta2。由拉格朗日方程得到:

\[
\ddot\theta_1=\frac{-g(2m_1+m_2)\sin\theta_1-m_2g\sin(\theta_1-2\theta_2)-2\sin(\theta_1-\theta_2)m_2(\dot\theta_2^2l_2+\dot\theta_1^2l_1\cos(\theta_1-\theta_2))}{l_1(2m_1+m_2-m_2\cos 2(\theta_1-\theta_2))},
\]
\[
\ddot\theta_2=\frac{2\sin(\theta_1-\theta_2)\left(\dot\theta_1^2l_1(m_1+m_2)+g(m_1+m_2)\cos\theta_1+\dot\theta_2^2l_2m_2\cos(\theta_1-\theta_2)\right)}{l_2(2m_1+m_2-m_2\cos 2(\theta_1-\theta_2))}.
\]

机械能 E = T + V(见信息卡公式),理想无摩擦时守恒。

## 2. 积分与李雅普诺夫指数

- 固定步长 RK4,dt = 1/2000 s,输出 200 Hz(默认 t_end = 12 s -> 2401 帧)。
- 同时积分两条初始仅 theta1 相差 1e-8 rad 的轨道;每 0.25 s 计算四维相空间距离 d,累加 ln(d/1e-8) 并把扰动方向重正化回 1e-8,得到 lambda(t) = sum ln(d/1e-8)/t,报告末值。
- 默认参数(等质量等长,theta1 = 120°,theta2 = -10°):lambda = 1.055 s^-1;机械能相对漂移 9.4e-9(远小于 1e-6,符合四阶方法)。
- 正则检验:theta1 = theta2 = 4°,t_end = 12 s 时 lambda < 0.35 s^-1 且最大摆角 < 15°,说明小振幅下为规则运动。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| m1 / m2 | 两摆质量 | kg | 0.2--3 | 1.0 / 1.0 |
| l1 / l2 | 两摆杆长 | m | 0.2--2.0 | 1.0 / 1.0 |
| theta1_deg / theta2_deg | 初始角(相对竖直向下) | deg | -170--170 | 120 / -10 |
| t_end | 模拟时长 | s | 3--20 | 12 |

## 4. 观测量与常见误区

- 观测量:theta1(t)、theta2(t)、omega1(t)、omega2(t)、运行 lambda(t)、能量相对漂移。
- 近似:理想刚性杆、无摩擦、无阻尼、平面运动;数值上 RK4 能量误差随 t 线性缓增(量级 1e-8),长时间模拟需监控能量漂移。
- 常见误区:双摆是不可积系统,长期轨道不能逐点复现;"混沌"不等于随机,给定初值后解仍是确定的;lambda 是统计量,短时间估计依赖于 t_end 与重正化间隔。
