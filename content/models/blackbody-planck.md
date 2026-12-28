# 物理模型卡：blackbody-planck

- 名称：黑体辐射与普朗克公式(温度、峰值与总辐出度)
- 章节：第 7 章 近代物理 / 主线 / 标准
- 内核：`crates/phys-core/src/blackbody.rs`

## 模型

用普朗克定律 Mλ=2πhc²/[λ^5(exp(hc/(λkT))-1)] 计算黑体单色辐出度(W m^-2 nm^-1)；同一图中叠加Rayleigh-Jeans经典式作紫外灾难对照。解析给出Wien峰值λmax=b/T、总辐出度M=σT^4，并对数值曲线做梯形积分验证Stefan-Boltzmann；返回不同温度谱和谱峰。

### 参数

| key | 范围 | 默认 |
|---|---:|---:|
| temperature_k | 100--20000 | 5800 |
| wavelength_max_nm | 500--10000 | 2000 |
| samples | 100--5000 | 800 |

## 默认验证

默认参数下的数值摘要：

```
{
  "temperature_k": 5800.0,
  "peak_nm": 499.6158543,
  "peak_numeric_nm": 500.6508135,
  "peak_exitance": 84453.041,
  "total_w_m2": 64168769.0,
  "integrated_w_m2": 60332263.0,
  "stefan_rel_error": 0.059788
}
```

`项目文档/data/p1_verification.json` 给出默认值、解析对照与扫描数据，`crates/phys-core/src/blackbody.rs` 的 4 项单元测试覆盖归一/守恒、标度单调、确定性/对称或极限以及非法参数。图示均由软件复算或参数扫描得到，未作学生论文逐点叠图。

## 局限

模型为真空黑体/理想热辐射体，发射率ε=1、各向同性且无介质吸收/反射；实际恒星有光谱线、大气吸收和非黑体连续谱。数值梯形积分在默认波长上限仅到2000 nm，会少计长波尾部约6%，因此验证Stefan-Boltzmann时需提高wavelength_max_nm到5000 nm；解析总辐出度独立于波长采样范围。
