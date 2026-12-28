# 物理模型卡：coupled-pendulums

- 实例：`coupled-pendulums`(双自由度耦合摆的拍振与能量交换)
- 章节：第 2 章 简谐振动与机械波 / 主线 / 旗舰
- 对应内核：`crates/phys-core/src/coupled_pendulum.rs`
- 验证数据：`项目文档/data/m21_verification.json` 的 `coupled` 段

## 1. 力学模型

两个相同单摆，摆长 \(l\)、质量 \(m\)，用刚度 \(k\) 的水平轻弹簧在摆球间耦合。弹簧势能按两摆球水平投影长度之差 \(\ell(\sin\theta_1-\sin\theta_2)\) 近似，弹簧在竖直平衡时无伸长；这不是两摆球之间真实斜弹簧的精确几何长度，故参数限制在 \(\pm30^\circ\) 内，在此范围内竖直偏差对弹簧伸长的影响较小，界面与信息卡均明示为水平投影耦合。偏角 \(\theta_1,\theta_2\) 从竖直向下为正，动力学方程为
\[
\begin{aligned}
\ddot\theta_1&=-\frac gl\sin\theta_1-\frac km(\sin\theta_1-\sin\theta_2)\cos\theta_1-2\gamma\dot\theta_1,\\
\ddot\theta_2&=-\frac gl\sin\theta_2+\frac km(\sin\theta_1-\sin\theta_2)\cos\theta_2-2\gamma\dot\theta_2.
\end{aligned}
\]
机械能与局部能量：
\[
E_1=\frac12ml^2\dot\theta_1^2+mgl(1-\cos\theta_1),\quad
E_2=\frac12ml^2\dot\theta_2^2+mgl(1-\cos\theta_2),
\]
\[
E_s=\frac12kl^2(\sin\theta_1-\sin\theta_2)^2,\quad E=E_1+E_2+E_s.
\]
\(\gamma>0\) 时引入 \(-2\gamma\dot\theta_i\) 阻尼，粘滞功率 \(2\gamma ml^2(\dot\theta_1^2+\dot\theta_2^2)\) 用 Simpson 积分累计为 \(E_{\rm diss}\)。

## 2. 数值方法

固定步长 RK4，每个小角固有周期至少 2000 步，输出至多约 1500 个等间隔样本。能量校验为 \(E+E_{\rm diss}\) 相对 \(E_0\) 的最大偏差。线性简正频率 \(\omega_s=\sqrt{g/l}\)、\(\omega_a=\sqrt{g/l+2k/m}\)，线性拍周期 \(2\pi/(\omega_a-\omega_s)\)；它们仅作微振动参考，实际运动由未线性化方程决定。

## 3. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| m | 单摆质量 | kg | 0.3--3 | 1 |
| l | 摆长 | m | 0.3--1.5 | 1 |
| k | 弹簧刚度 | N/m | 0.5--8 | 2 |
| theta1_deg | 摆 1 初角 | ° | 0--30 | 20 |
| theta2_deg | 摆 2 初角 | ° | -30--30 | 0 |
| damping | 阻尼系数 γ | 1/s | 0--0.2 | 0 |
| t_end | 模拟时长 | s | 4--30 | 12 |

## 4. 观测量与默认结果

两摆偏角、角速度、局部机械能 \(E_1,E_2\)、弹簧势能 \(E_s\)、总机械能、累计耗散、简正频率、线性拍周期与摆 2 最大能量交换比。

- 默认：\(m=l=1,k=2,\gamma=0,\theta_{10}=20^\circ,\theta_{20}=0\)；\(\omega_s=3.1316,\omega_a=3.7157\,\mathrm{rad/s}\)，线性拍周期 10.7557 s，摆 2 最大局部能量占比约 0.9914，能量残差 \(3.4\times10^{-13}\)。
- 同相释放 \(\theta_{10}=\theta_{20}=15^\circ\)：两摆角度与角速度逐点相同，偏差小于 \(10^{-10}\)。
- \(k=1\to4\,\mathrm{N/m}\)：拍周期缩短、交换更快；无阻尼能量残差均小于 \(10^{-8}\)。
- 阻尼 \(\gamma=0.05\)：机械能末值小于初值、耗散能大于零且平衡残差小于 \(10^{-8}\)，最大能量交换比下降。
- 只有两摆全静止时 \(E_0=0\)，能量偏差定义为零；超过 \(\pm30^\circ\) 的初角显式报错，避免把水平投影近似用于几何偏差过大的区域。

## 5. 已知局限

弹簧连接按两摆球间的水平投影长度计算，未含弹簧质量、摆杆转动惯量、非线性弹簧及真实斜弹簧的竖直几何差；因此未开放大角度预设，\(0\)--\(30^\circ\) 内仍可出现振幅相关频率漂移与不完全交换，线性简正模读数只作对照。阻尼为线性粘滞形式，不适用于干摩擦。
