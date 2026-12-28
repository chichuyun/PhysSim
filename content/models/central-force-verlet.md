# 物理模型卡:central-force-verlet

- 实例:`kepler-verlet`(二维开普勒问题的 Velocity Verlet 数值模拟：能量守恒与轨道稳定性分析)、`central-force-orbit`(有心力场中质点轨道的数值模拟)
- 章节:第 1 章 力学基础 / 主线 / 标准
- 对应内核:`crates/phys-core/src/kepler.rs` 的 `simulate_kepler`
- 参考数据:`项目文档/data/m13_verification.json` 的 `kepler_verlet` 段

## 1. 模型与方程

二维平面质点受幂律有心力(长度单位 AU、时间单位 yr,mu_sun = 4 pi^2):

\[
\vec F=-\frac{\mu_p}{r^p}\hat r,\qquad \mu_p=\mu_\odot a^{2-p},\qquad
V(r)=-\frac{\mu_p}{(p-1)r^{p-1}}\quad(p\neq 1),
\]

p = 2 时退化为牛顿平方反比引力(power = p)。初始条件取近日点 x = a(1-e), y = 0, v_x = 0, v_y = sqrt((1+e) mu_p / r_p^{p-1})。速度 Verlet 格式:

\[
\vec v_{n+1/2}=\vec v_n+\tfrac12\vec a_n\Delta t,\quad
\vec x_{n+1}=\vec x_n+\vec v_{n+1/2}\Delta t,\quad
\vec v_{n+1}=\vec v_{n+1/2}+\tfrac12\vec a_{n+1}\Delta t.
\]

## 2. 验证

- 能量:相对误差 |(E - E_0)/E_0| 随步长 h 按 h^2 减小(单元测试:步数加倍,误差比约 4);e = 0.6 时 300 vs 600 步/轨道比值在 2.8--5.2 之间。
- 闭合轨道:p = 2 且 e = 0.5 时,1 000 步/轨道给近日点进动 -0.009°/orbit(数值误差,理论为 0),能量最大相对漂移 1.07e-4;r_min = 0.500 AU、r_max = 1.500 AU 与理论一致。
- 非平方反比进动:p = 2.5 进动 +150.9°/orbit,p = 1.5 进动 -66.1°/orbit,符号与近圆轨道 apsidal 角 2 pi/sqrt(3-p) 的判断一致。
- 进动测量:每步计算径向速度 v_r = r·v/r,由负变正时线性插值近日点幅角,对相邻两次近日点之差取平均:Delta_theta - 2 pi。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| a_au | 参考半径/半长轴 a | AU | 0.3--5.0 | 1.0 |
| e | 偏心率 e | 1 | 0--0.85 | 0.5 |
| power | 力指数 p(F ~ r^-p) | 1 | 1.0--3.0 | 2.0 |
| steps_per_orbit | 每轨道步数 | 1 | 200--3000 | 1000 |

模拟总时长为 4 个开普勒周期 T = 2 pi sqrt(a^3/mu_sun);记录约 1 200 个轨道采样点,能量序列为全部输出点的最大相对误差。

## 4. 观测量与常见误区

- 观测量:轨道 (x, y)、能量相对漂移、近日点幅角进动、r_min/r_max、v_p。
- 近似:平面二体、固定中心;广义相对论修正不在本模型内(见 mercury-precession);r 很大时一般不闭合(除 p = 2 及谐振子 p = -1)。
- 常见误区:Velocity Verlet 只有二阶精度,不能与 RK4 比步长误差;它的优点是长期能量有界不漂移,适合轨道;把 p≠2 的轨道仍用椭圆公式解释会得到错误的半长轴。
