# 物理模型卡：thin-film-characteristic-matrix

- 名称：薄膜特征矩阵与增透增反膜
- 章节：第 6 章 波动光学 / 主线 / 标准
- 内核：`crates/phys-core/src/thin_film.rs`
- 验证数据：`项目文档/data/m33_verification.json`

## 模型与验证

交替低/高折射率层的特征矩阵 M_j=[[cosδ,i sinδ/η],[iη sinδ,cosδ]]，δ=2πn d cosθ/λ，η=n cosθ(TE)，由输入导纳Y=C/B得R、T；每对先低后高。默认 n_s1.52、n_H2.3、n_L1.38、dH59.78 nm、dL99.64 nm、1对、550 nm：R0.3807153、T0.6192847、吸收为浮点0；高反射层设0后单层低折射率增透膜R0.01260。验证R+T=1、AR设计、增对提高R、斜入射与确定性。局限：无吸收各向同性平行膜，仅TE标量特征矩阵，不含TM独立处理、色散、散射和厚度误差。
