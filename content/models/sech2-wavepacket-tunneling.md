# 物理模型卡：sech2-wavepacket-tunneling

- 名称：sech²势垒中电子波包的隧穿：透射率、分裂与参数敏感性
- 章节：第 7 章 近代物理 / 主线 / 标准
- 内核：`crates/phys-core/src/sech2_wavepacket_tunneling.rs`

## 模型

在 512 点均匀网格上以分裂步 Fourier 法推进含时薛定谔方程，电子初态为带平均动量 k0=sqrt(E0/K) 的高斯波包，势能 V(x)=V0 sech²(x/a)。每个时间步依次乘 V 的半相位、在动量空间乘 e^{-i K k² dt/hbar}、再乘 V 半相位。输出初末概率密度、动量谱、左右透射/反射概率与范数误差。

### 参数

| key | 范围 | 默认 |
|---|---:|---:|
| energy_ev | 0.05--2 | 0.5 |
| barrier_ev | 0.1--3 | 1 |
| barrier_width_nm | 0.4--5 | 1 |
| packet_width_nm | 2--20 | 8 |
| x_span_nm | 60--300 | 160 |
| duration_fs | 20--200 | 80 |

## 默认验证

默认参数下的数值摘要：

```
{
  "energy_ev": 0.5,
  "barrier_ev": 1.0,
  "transmission": 0.00010816,
  "reflection": 0.99989184,
  "norm_error": 1.032e-11,
  "steps": 1600,
  "grid_points": 512,
  "momentum_norm": 1.0
}
```

`项目文档/data/p1_verification.json` 给出默认值、解析对照与扫描数据，`crates/phys-core/src/sech2_wavepacket_tunneling.rs` 的 4 项单元测试覆盖归一/守恒、标度单调、确定性/对称或极限以及非法参数。图示均由软件复算或参数扫描得到，未作学生论文逐点叠图。

## 局限

一维定态/含时标量电子模型，忽略自旋、相对论、声子与多电子效应；sech²势是平滑模型不是实际半导体异质结势。FFT 网格参数 K=hbar²/(2m_e)，需保证动量谱覆盖 k0，当前 512点/160nm 对默认及高能预设满足。概率密度为模拟末时刻快照，颜色图只表示几率不含相位；数值弱反射的干涉纹可能对网格分辨率和区间截断敏感。
