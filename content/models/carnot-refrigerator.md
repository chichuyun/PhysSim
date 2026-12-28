# 物理模型卡：carnot-refrigerator

- 实例：`carnot-refrigerator`(卡诺循环、制冷机与热力学第二定律)
- 章节：第 3 章 热力学与气体动理论 / 主线 / 标准
- 内核：`crates/phys-core/src/carnot_cycle.rs`
- 验证数据：`项目文档/data/m22_verification.json` 的 `carnot` 段

## 1. 循环、制冷与不可逆模型

1 mol 理想气体，在高温热源 \(T_h\) 与低温热源 \(T_c\) 之间按 1→2 等温膨胀、2→3 绝热膨胀、3→4 等温压缩、4→1 绝热压缩运行。等温膨胀比 \(r=V_2/V_1=V_3/V_4\)。状态体积：\(V_1\) 取 1 个任意参考体积，\(V_2=rV_1\)，\(V_3=V_2(T_h/T_c)^{1/(\gamma-1)}\)，\(V_4=V_3/r\)，各状态压力 \(p_i=RT_i/V_i\)。

可逆结果：\(Q_h=RT_h\ln r\)、\(Q_c=RT_c\ln r\)、\(W_{\rm rev}=R(T_h-T_c)\ln r\)、\(\eta_C=1-T_c/T_h\)、制冷系数 \(\mathrm{COP}_{c,rev}=T_c/(T_h-T_c)\)、热泵系数 \(\mathrm{COP}_{h,rev}=T_h/(T_h-T_c)\)。模型用损失比例 \(\lambda_s\in[0,0.8]\) 表示不可逆性，且**分热机与制冷两条支路**。热机保持吸热 \(Q_h\) 不变，输出功 \(W_{\rm out}=W_{\rm rev}(1-\lambda_s)\)，向冷源放热 \(Q_c=Q_h-W_{\rm out}\)，熵产 \(S_{\rm gen,eng}=Q_c/T_c-Q_h/T_h=\lambda_s W_{\rm rev}/T_c\ge0\)。制冷机保持移走的热量 \(Q_{c,\rm fr}=RT_c\ln r\)，所需输入功 \(W_{\rm in}=W_{\rm rev}/(1-\lambda_s)\)，向高温热源放热 \(Q_{h,\rm fr}=Q_{c,\rm fr}+W_{\rm in}\)，熵产 \(S_{\rm gen,fr}=Q_{h,\rm fr}/T_h-Q_{c,\rm fr}/T_c\ge0\)。制冷支路有 \(\mathrm{COP}_c=Q_{c,\rm fr}/W_{\rm in}=\mathrm{COP}_{c,rev}(1-\lambda_s)\)、\(\mathrm{COP}_h=1+\mathrm{COP}_c\)；不能把可逆热泵系数简单乘 \(1-\lambda_s\)。p--V 和 T--S 路径始终是可逆循环参考轨迹，实际热机/制冷机净功与参考循环面积不同。

## 2. 参数与默认值

| key | 含义 | 单位 | 范围 | 默认 |
|---|---|---|---:|---:|
| t_hot_k | 高温热源 Th | K | 400--1200 | 600 |
| t_cold_k | 低温热源 Tc | K | 180--1000 | 300 |
| volume_ratio | 等温膨胀比 r | 1 | 1.2--8 | 2 |
| gamma | 比热比 γ | 1 | 1.2--1.6 | 1.4 |
| loss_fraction | 不可逆损失比例 λs | 1 | 0--0.8 | 0 |
| samples | 每过程节点数 n | 1 | 100--2000(偶数) | 600 |

约束 \(T_c<T_h-20\) K。

## 3. 默认结果与验证

默认损失为 0 时两支路重合：\(Q_h=3457.888\) J、\(W=Q_c=1728.944\) J、效率 0.5、\(\mathrm{COP}_c=1\)、\(\mathrm{COP}_h=2\)、两支路熵产均为 0；数值循环功相对误差 \(1.8\times10^{-15}\)。\(\lambda_s=0.3\) 时：热机 \(W_{\rm out}/W_{\rm rev}=0.7\)、效率 0.35、熵产 \(S_{\rm gen,eng}>0\)；制冷支路 \(W_{\rm in}/W_{\rm rev}=1/0.7\)、\(\mathrm{COP}_c=0.7\)、\(\mathrm{COP}_h=1.7\)、\(S_{\rm gen,fr}>0\)。测试直接检查 \(\mathrm{COP}_c=Q_{c,\rm fr}/W_{\rm in}\)、\(\mathrm{COP}_h=Q_{h,\rm fr}/W_{\rm in}\) 及两支路熵产正值，避免把热机支路的 \(Q_c/W_{\rm out}\) 当作制冷系数。各状态满足 \(pV=RT\)，绝热状态满足 \(pV^\gamma\) 常数；四段闭合，T--S 循环熵变为零。参数非法或 \(T_c\ge T_h-20\) 显式拒绝。

## 4. 局限

损失比例是现象学模型，不是具体传热热阻/摩擦的动力学模拟；热机允许输出功 \(W_{\rm out}\le W_{\rm rev}\)，制冷机则需要输入功 \(W_{\rm in}\ge W_{\rm rev}\)，两者不能共用同一组 \(Q_c\)、\(W\) 数据。卡诺循环是上限基准，不描述真实工质、有限速率过程、相变或泄漏；对于制冷机，COP>1 不意味着违反能量守恒或第二定律。p--V/T--S 图展示的是两热源间的可逆参考循环，不是把不可逆损失追踪为真实路径。
