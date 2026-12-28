# 物理模型卡：diffraction-aperture

- 名称：单缝与圆孔角谱衍射
- 章节：第 6 章 波动光学 / 主线 / 标准
- 内核：`crates/phys-core/src/diffraction.rs`
- 验证数据：`项目文档/data/m33_verification.json`

## 模型与验证

远场角谱(Fourier)关系给单缝 sinc² 与圆孔 Airy [2J1(x)/x]²；用 60 项 J1 级数、奇数角采样和半高宽插值。默认 λ532 nm、a10 μm、R10 μm：单缝第一极小3.049575°、Airy 第一极小1.859689°、Airy 中央 FWHM 1.568344°。测试第一极小、中心峰1、Bessel 根、波长反比与对称。局限：Fraunhofer 远场理想标量孔径，不含近场传播、厚度、偏振与像差。
