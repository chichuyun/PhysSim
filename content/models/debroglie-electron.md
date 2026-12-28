# 物理模型卡：debroglie-electron

- 名称：德布罗意波与电子衍射(戴维孙–革末实验)
- 章节：第 7 章 近代物理 / 主线 / 标准
- 内核：`crates/phys-core/src/de_broglie_diffraction.rs`

## 模型

将加速电子动能视为eU，用非相对论关系λ=h/sqrt(2m_eeU)≈1.226426 nm/sqrt(U/V)。按布拉格条件2d sinθ_n=nλ求允许级次θ_n，散射峰出现在2θ_n方向，用固定宽度3°的高斯峰叠加画出相对强度。输出λ、电子动量、首级布拉格角θ1、散射角2θ1、允许级次和随电压扫描的λ与2θ。

### 参数

| key | 范围 | 默认 |
|---|---:|---:|
| accelerating_voltage_v | 1--10000 | 54 |
| crystal_spacing_nm | 0.05--2 | 0.215 |
| order_max | 1--4 | 3 |
| angle_span_deg | 20--180 | 120 |
| samples | 100--2000 | 600 |

## 默认验证

默认参数下的数值摘要：

```
{
  "voltage_v": 54.0,
  "wavelength_nm": 0.16689544,
  "momentum": 3.9701926e-24,
  "bragg_theta_deg": 22.8381256,
  "scattering_angle_deg": 45.6762512,
  "orders": [
    1,
    2
  ],
  "kinetic_ev": 54.0
}
```

`项目文档/data/p1_verification.json` 给出默认值、解析对照与扫描数据，`crates/phys-core/src/de_broglie_diffraction.rs` 的 4 项单元测试覆盖归一/守恒、标度单调、确定性/对称或极限以及非法参数。图示均由软件复算或参数扫描得到，未作学生论文逐点叠图。

## 局限

采用非相对论动能和理想晶格镜面反射布拉格模型，峰形用高斯示意而非从第一性原理原子散射结构因子计算；真实戴维孙-革末使用镍多晶表面，峰强与角度、德拜-瓦尔效应、晶体结构有关。高电压下电子速度可能需相对论修正；模型只给首级/不同级次峰位，不替代实验拟合。
