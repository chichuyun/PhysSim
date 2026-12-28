# 物理模型卡：spin-stern-gerlach

- 名称：电子自旋、施特恩–盖拉赫实验与四个量子数
- 章节：第 7 章 近代物理 / 主线 / 标准
- 内核：`crates/phys-core/src/spin_stern_gerlach.rs`

## 模型

自旋初态沿+z，自旋向上/向下通过与z轴夹角α的检偏方向的投影概率为P±=(1±cosα)/2，即cos²(α/2)与sin²(α/2)。银原子磁矩近似±μB，梯度∂Bz/∂z产生相反恒力±μB grad，飞行L、速度v时间t=L/v，偏移±(1/2)(μB grad/m_Ag)t²，分裂为两倍。量子数部分检查0<=l<n、|m_l|<=l，返回m_l=-l..l个数2l+1、亚壳容量2(2l+1)与主壳容量2n²。

### 参数

| key | 范围 | 默认 |
|---|---:|---:|
| analyzer_angle_deg | 0--180 | 45 |
| gradient_t_per_m | 1--5000 | 100 |
| flight_length_m | 0.01--20 | 1 |
| speed_m_s | 1--100000 | 500 |
| principal_n | 1--7 | 3 |
| orbital_l | 0--6 | 2 |
| magnetic_m | -6--6 | 0 |

## 默认验证

默认参数下的数值摘要：

```
{
  "probability_up": 0.853553,
  "probability_down": 0.146447,
  "deflection_up_mm": 10.3910477,
  "splitting_mm": 20.7820954,
  "shell_capacity": 18,
  "subshell_capacity": 10,
  "allowed_m": [
    -2,
    -1,
    0,
    1,
    2
  ]
}
```

`项目文档/data/p1_verification.json` 给出默认值、解析对照与扫描数据，`crates/phys-core/src/spin_stern_gerlach.rs` 的 4 项单元测试覆盖归一/守恒、标度单调、确定性/对称或极限以及非法参数。图示均由软件复算或参数扫描得到，未作学生论文逐点叠图。

## 局限

概率部分为理想自旋-1/2纯态投影，不含退相干、混合态密度矩阵或辐射修正；空间部分用半经典洛伦兹力/磁矩偏转，未积分完整自旋轨道耦合、磁场不均匀细节和银原子热速度分布。m_Ag近似固定银原子质量，μB为玻尔磁子，实际偏转需考虑炉温、碰撞与仪器展宽。壳层容量来自泡利不相容与量子数计数，是原子壳层教学规则；n=...多电子实际能级排列受屏蔽和洪特规则影响，不是简单2n²顺序填满。
