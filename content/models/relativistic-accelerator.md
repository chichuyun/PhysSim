# 物理模型卡：relativistic-accelerator

- 名称：相对论动力学与质能关系(粒子加速器)
- 章节：第 7 章 近代物理 / 主线 / 标准
- 内核：`crates/phys-core/src/relativistic_dynamics.rs`

## 模型

以c=1的自然单位把能量、动量都用MeV表示。总能量E=K+mc²、动量p=sqrt(K(K+2mc²))、速度β=p/E。均匀加速段内场力F=qU/L；用RK4积分 dp/dt=F、dx/dt=β(p)，直到x达到L，记录时间、位置、动能、动量与β轨迹；与解析总能Kf=K0+qU及βf=pf/Ef比较，并扫描加速电压。

### 参数

| key | 范围 | 默认 |
|---|---:|---:|
| rest_energy_mev | 0.01--2000 | 0.511 |
| potential_kv | 0--1000000 | 200 |
| initial_kinetic_mev | 0--1000000 | 0 |
| length_m | 0.001--1000 | 0.2 |
| steps | 50--5000 | 600 |

## 默认验证

默认参数下的数值摘要：

```
{
  "final_kinetic_mev": 0.2002588,
  "analytic_mev": 0.2,
  "beta_final": 0.695314,
  "gamma_final": 1.3913894,
  "momentum_final": 0.4947405,
  "energy_balance_rel_error": 3.15e-14,
  "steps_used": 516
}
```

`项目文档/data/p1_verification.json` 给出默认值、解析对照与扫描数据，`crates/phys-core/src/relativistic_dynamics.rs` 的 4 项单元测试覆盖归一/守恒、标度单调、确定性/对称或极限以及非法参数。图示均由软件复算或参数扫描得到，未作学生论文逐点叠图。

## 局限

固定靶点、一维匀强有效加速场、忽略辐射反作用、空间电荷、磁聚焦与边缘场；电子始终是非约束经典点粒子，未处理量子隧穿或真空击穿。用c=1单位时时间单位m/c，图中横轴已标为m/c；E=p²/(2m)等牛顿公式不适用于本模型的高能区。
