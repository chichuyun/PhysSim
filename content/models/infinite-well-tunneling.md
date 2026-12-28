# 物理模型卡：infinite-well-tunneling

- 名称：薛定谔方程、无限深势阱与隧道效应
- 章节：第 7 章 近代物理 / 主线 / 标准
- 内核：`crates/phys-core/src/infinite_well_tunneling.rs`

## 模型

无限深势阱中定态解 ψn(x)=sqrt(2/L)sin(nπx/L)，能量En=π²hbar²n²/(2mL²)，n=1对应非零零点能。另对宽a、高V0的矩形势垒用定态散射公式：E<V0时T=1/[1+V0²sinh²(κa)/(4E(V0-E))]、κ=sqrt((V0-E)/K)，E>V0用sin项，E=V0取极限；输出能级n=1..max(10,n)、T(E)扫描、反射R=1-T和κ。

### 参数

| key | 范围 | 默认 |
|---|---:|---:|
| well_width_nm | 0.1--20 | 1 |
| quantum_number | 1--15 | 1 |
| barrier_height_ev | 0.01--20 | 1 |
| barrier_width_nm | 0--10 | 0.5 |
| particle_energy_ev | 0.01--20 | 0.5 |

## 默认验证

默认参数下的数值摘要：

```
{
  "ground_ev": 0.37603016,
  "selected_ev": 0.37603016,
  "transmission": 0.10136213,
  "reflection": 0.89863787,
  "decay_constant": 3.6226263,
  "n_levels": 10
}
```

`项目文档/data/p1_verification.json` 给出默认值、解析对照与扫描数据，`crates/phys-core/src/infinite_well_tunneling.rs` 的 4 项单元测试覆盖归一/守恒、标度单调、确定性/对称或极限以及非法参数。图示均由软件复算或参数扫描得到，未作学生论文逐点叠图。

## 局限

两部分模型独立：无限深势阱是理想无限高光滑边界一维定态；矩形势垒是单电子非相对论定态散射，不考虑自旋、多体、势垒内有效质量变化和有限势阱泄漏。T(E)公式来自理想单矩形势垒匹配边界；E=V0极限由连续极限给出但不是完全透射1。势阱能级只展示前10个，实际无限多个趋于连续。
