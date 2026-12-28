# 物理模型卡:flywheel-rotation

- 实例:`flywheel-rotation`(飞轮启动与制动的定轴转动模拟)
- 章节:第 1 章 力学基础 / 主线 / 标准
- 对应内核:`crates/phys-core/src/rotation.rs`
- 参考数据:`项目文档/data/m13_verification.json` 的 `rotation` 段

## 1. 方程与符号约定

定轴转动刚体(飞轮),角速度 omega、角位移 theta,驱动力矩 M_drive 作用 0 <= t <= t_drive 后撤去:

\[
J\frac{d\omega}{dt}=M(t)-M_f\tanh(\omega/\omega_s)-b\,\omega,\qquad \frac{d\theta}{dt}=\omega .
\]

- `J` 为转动惯量(kg m^2);`M_drive` 为驱动力矩(N m);`M_f` 为恒定阻力矩(N m);`b` 为粘滞阻尼系数(N m s),粘滞力矩与 omega 成正比。
- `tanh(omega/omega_s)`(omega_s = 0.02 rad/s)使库仑摩擦在 omega -> 0 时平滑反向,避免数值抖振;制动阶段 M(t) = 0。

## 2. 积分方法与验证

- 固定步长 RK4,内步长 dt = 1/2000 s,输出 200 Hz;当 t > t_drive 且 omega 衰减到 2e-4 rad/s 以下时置零并记录停转时间 t_stop。
- 功与能量:W_drive = ∫ M_drive omega dt,W_f = ∫ (|M_f tanh| + b|omega|)|omega| dt;检验 W_drive = W_f + (1/2)J omega^2(停转时 E_k = 0)。
- 解析极限:M_f = b = 0 时 alpha = M_drive/J 为常量,omega(t) = alpha t、theta(t) = 1/2 alpha t^2,单元测试比较误差 < 0.5%。
- 默认参数:J = 0.20 kg m^2,M_drive = 3.0 N m,M_f = 0.5 N m,t_drive = 2.0 s,b = 0.05 N m s。结果:omega_max = 19.675 rad/s,t_stop = 6.380 s,theta_total = 56.51 rad,W_drive = 63.935 J,W_f = 63.955 J(差 0.02 J,能量闭合在 0.03% 以内)。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| inertia | 转动惯量 J | kg m^2 | 0.05--1.0 | 0.20 |
| m_drive | 驱动力矩 | N m | 0.5--10 | 3.0 |
| m_fric | 恒定阻力矩 | N m | 0--3 | 0.5 |
| t_drive | 启动时长 | s | 0.5--6 | 2.0 |
| drag_b | 粘滞阻尼系数 | N m s | 0--0.5 | 0.05 |

约束:M_drive > M_f,否则飞轮无法启动,内核返回明确错误。

## 4. 观测量与常见误区

- 观测量:omega(t)、theta(t)、alpha(t)、E_k(t)、驱动功率 P(t) = M omega、驱动功与耗散功。
- 近似:alpha 并非常量(摩擦力矩只在制动初段近似恒定,粘滞项随 omega 线性增大);制动时间由总阻力矩与 J 共同决定。
- 典型误区:"驱动力矩加倍,最大角速度也加倍"——只在无摩擦、无阻尼时成立;有阻力矩时需看净力矩。
