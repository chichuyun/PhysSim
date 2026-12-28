# 物理模型卡：jones-polarization

- 名称：偏振光与波片 Jones 矩阵
- 章节：第 6 章 波动光学 / 主线 / 标准
- 内核：`crates/phys-core/src/jones_polarization.rs`
- 验证数据：`项目文档/data/m33_verification.json`

## 模型与验证

二维复 Jones 矢量经入射线偏振、快轴旋转、波片 diag(1,e^{-iδ}) 与检偏投影；同时输出 Stokes S0–S3、椭圆取向与椭率。默认入射线偏振 0°、δ=90°、快轴45°、检偏90°：输出总强度1、Stokes (1,0,0,-1)、椭率-45°，检偏后强度0.5，圆偏振特征。验证马吕斯定律、四分之一波片圆偏振、半波片翻转与确定性。局限：仅完全相干单色完全偏振光，理想无吸收波片，不含 Mueller 去偏振与色散。
