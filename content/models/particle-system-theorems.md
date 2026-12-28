# 物理模型卡:particle-system-theorems

- 实例:`particle-system-theorems`(质点系动能定理、功能原理与质心运动定理)
- 章节:第 1 章 力学基础 / 主线 / 标准
- 对应内核:`crates/phys-core/src/particle_system.rs`
- 参考数据:`项目文档/data/m13_verification.json` 的 `particle_system` 段

## 1. 模型与方程

两质点 m1、m2 限制在一直线上,由轻弹簧(自然长度 l_0、刚度 k)连接;可对 m2 施加恒定外力 F_ext:

\[
F_1=+k\,s,\quad F_2=-k\,s+F_{\mathrm{ext}},\qquad s=(x_2-x_1)-l_0,
\]
\[
K=\tfrac12m_1v_1^2+\tfrac12m_2v_2^2=\tfrac12Mv_{cm}^2+\tfrac12\mu(v_2-v_1)^2,\qquad
E=V_{spring}+K,\ V_{spring}=\tfrac12ks^2 .
\]

这里 M = m1 + m2,mu = m1 m2/M;质心按 X_cm = (m1 x1 + m2 x2)/M 定义。

## 2. 积分与验证

- 固定步长 RK4,dt = 1/2000 s,输出 200 Hz;外力功 W_ext 按 F_ext Δx2 累计。
- 自由系统(F_ext = 0):总动量为 0、质心匀速(或静止)、机械能守恒,默认参数 48 s 内 |ΔE| = 1.4e-13 J;拉格朗日恒等式残差 |K_cm + K_rel - K| = 2.2e-16 J;最大弹簧伸长 0.155 m。
- 施加 F_ext = 3 N:质心加速度 a_cm = F_ext/M,末速度增量与解析值一致;W_ext = 16.938 J 与 ΔE 相等(误差 < 1e-10),体现功能原理 W_ext + W_int = ΔK 且 W_int = -ΔV_spring。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| m1 / m2 | 两质点质量 | kg | 0.2--10 | 2.0 / 1.0 |
| k | 弹簧刚度 | N/m | 5--200 | 40 |
| l0 | 弹簧自然长度 | m | 0.2--1.5 | 0.6 |
| v1_0 / v2_0 | 两质点初速度 | m/s | -3--3 | 0.0 / 1.2 |
| f_ext | 作用于 m2 的恒外力 | N | -10--10 | 0.0 |
| t_end | 模拟时长 | s | 0.5--6 | 3.0 |

## 4. 观测量与常见误区

- 观测量:x1、x2、X_cm、v_cm、K_cm、K_rel、总动能 K、弹性势能、总机械能、外力功 W_ext、弹簧伸长 s。
- 近似:一维、无摩擦、弹簧轻质线性;质点不发生碰撞与穿透。
- 常见误区:内力对总动量无贡献,但对动能可做功(弹簧伸缩正是内力做功);质心运动只由外力决定;Koenig 分解中相对动能必须用相对质心的速度,不能直接用 v1、v2。
