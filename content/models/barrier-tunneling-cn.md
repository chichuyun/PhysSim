# 物理模型卡：barrier-tunneling-cn

- 实例：`barrier-tunneling`(方势垒量子隧穿的数值模拟)
- 章节：第 0 章 绪论 / 并行机动 / 标准
- 对应内核：`crates/phys-core/src/tunneling.rs`
- 验证数据：`项目文档/data/m12_verification.json`

## 1. 方程与数值方法

一维含时薛定谔方程(电子质量 \(m_e\)，能量单位 eV，长度单位 nm)：

\[
i\hbar\frac{\partial\psi}{\partial t}
=-\frac{\hbar^2}{2m_e}\frac{\partial^2\psi}{\partial x^2}+V(x)\psi,
\qquad
V(x)=\begin{cases}V_0,&|x|\le a/2\\0,&|x|>a/2\end{cases}
\]

其中 \(A=\hbar^2/(2m_e)=0.0380998\,\mathrm{eV\cdot nm^2}\)。安时间单位 \(\tau=\hbar t\)(1 \(\tau=0.6582\,\mathrm{fs}\))后，用 Crank–Nicolson 格式在 \(x\in[-110,110]\,\mathrm{nm}\)、\(N=1467\) 点网格上演变，势垒格点做单元平均；边界取 Dirichlet 零。

稳态透射系数由 2×2 传输矩阵给出，并与解析式核对：

\[
T(E)=\left[1+\frac{V_0^2\sinh^2(\kappa a)}{4E(V_0-E)}\right]^{-1},
\quad \kappa=\frac{\sqrt{2m_e(V_0-E)}}{\hbar}\quad(E<V_0).
\]

\(E>V_0\) 时 \(\sinh(\kappa a)\to\sin(k_2a)\)，\(\kappa\to k_2=\sqrt{2m_e(E-V_0)}/\hbar\)，\(V_0-E\to E-V_0\)。

## 2. 假设与适用条件

1. 一维、非相对论、有效质量取自由电子质量；势垒为理想矩形势垒，无偏置与温度效应。
2. 初态为最小不确定度高斯波包 \(\psi(x,0)\propto e^{-(x-x_0)^2/(4\sigma^2)}e^{ik_0x}\)，\(x_0=-35\,\mathrm{nm}\)，\(k_0=\sqrt{2m_eE_0}/\hbar\)，在格点上归一化。
3. 移动时间取 \(90\,\mathrm{nm}/v_g\)，使终态左右两包充分分离；总概率在 CN 演变中守恒(误差约 \(10^{-10}\))。
4. 时间演化与空间离散均为二阶精度；波包透射率与加权理论值 \(\int |\phi(k)|^2T(E(k))\,dk/\int|\phi(k)|^2\,dk\) 对比。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| v0_ev | 势垒高度 V0 | eV | 0.1--1.5 | 0.8 |
| width_nm | 势垒宽度 a | nm | 0.2--2.0 | 0.8 |
| energy_ev | 入射平均能量 E0 | eV | 0.15--1.0 | 0.5 |
| sigma_nm | 波包空间宽度 σ | nm | 3--10 | 6 |

## 4. 观测量

- 给定 E0 的解析透射率 \(T(E_0)\)、波包加权透射率 \(T_{\text{weighted}}\)、CN 终态右侧概率 \(T_{\text{CN}}\)。
- 全能量窗 \(T(E)\) 曲线(log10 T)、56 帧概率密度 \(|\psi(x,t)|^2\)、分区概率 \(P_L,P_B,P_R(t)\)。
- 总概率归一误差、势垒区概率峰值。

## 5. 验证基准

- 传输矩阵 vs 解析式：7 组(含 E<V0、E=V0、E>V0)最大绝对差 \(<10^{-10}\)。
- 无/低势垒情形 CN 总概率误差 \(<10^{-9}\)。
- 默认参数(V0=0.8 eV, a=0.8 nm, E0=0.5 eV, σ=6 nm)：\(T(E_0)=0.04127\)，\(T_{\text{weighted}}=0.04172\)，\(T_{\text{CN}}=0.04085\)，相对差约 2.1%；归一误差 \(1.6\times10^{-10}\)。
- 参数非法(负值、越界、NaN)显式报错。

## 6. 已知局限

- 未包含自旋、温度展宽、势垒形状粗糙度与多结共振；不用于真实器件电流计算。
- 固定网格在极高能或极窄波包下色散误差增大；参数范围已限制为 \(E_0\le1.0\,\mathrm{eV}\)、\(\sigma\ge3\,\mathrm{nm}\)。
- 透射率对状态方程与势垒离散敏感，势垒边缘使用单元平均，比较时应使用同一离散模型。
