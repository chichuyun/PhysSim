//! Manifest schema v0.1 for PhysSim.
//!
//! This crate is the single source of truth for instance metadata. The JSON
//! Schema is generated from these Rust types by `schemars`; TypeScript types
//! are generated from that JSON Schema. Semantic rules that JSON Schema cannot
//! express (cross-field links, parameter ranges, uniqueness) are checked by
//! `scripts/validate_content.py`.

use std::collections::BTreeMap;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub enum SchemaVersion {
    #[serde(rename = "0.1")]
    V0_1,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub enum ChapterName {
    #[serde(rename = "力学基础")]
    Ch1,
    #[serde(rename = "简谐振动与机械波")]
    Ch2,
    #[serde(rename = "热力学与气体动理论")]
    Ch3,
    #[serde(rename = "静电场")]
    Ch4,
    #[serde(rename = "磁场与电磁感应")]
    Ch5,
    #[serde(rename = "波动光学")]
    Ch6,
    #[serde(rename = "相对论")]
    Ch7,
    #[serde(rename = "量子理论")]
    Ch8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Track {
    /// 第 1-6 章，按 PPT 顺序开发。
    Main,
    /// 第 7、8 章，相对论与量子理论拓展。
    Parallel,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Level {
    /// 旗舰：完整联动、对比、导出、课件嵌入与全类验证。
    Flagship,
    /// 标准：统一引擎与模板实现。
    Standard,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "kebab-case")]
pub enum Engine {
    OdeEvent,
    GridField,
    Spectral,
    ParticleMc,
    MatrixLinear,
}

/// 可调参数。内核使用 SI 数值；`unit` 为界面显示与序列化单位。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ParamSpec {
    pub key: String,
    pub label: String,
    pub unit: String,
    pub min: f64,
    pub max: f64,
    pub default: f64,
    #[serde(default)]
    pub step: Option<f64>,
    #[serde(default)]
    pub advanced: bool,
}

/// 预设：固定的一组参数值，供一键切换或对比观察。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Preset {
    pub id: String,
    pub label: String,
    pub params: BTreeMap<String, f64>,
    #[serde(default)]
    pub description: Option<String>,
}

/// 动画、图表、读数与公式高亮共享同一 cursor 的绑定声明。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Linkage {
    #[schemars(length(min = 2))]
    pub cursor_views: Vec<String>,
    pub param_formulas: BTreeMap<String, Vec<String>>,
    #[schemars(length(min = 1))]
    pub param_readouts: Vec<String>,
    pub ghost: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SymbolDef {
    pub symbol: String,
    pub meaning: String,
    #[serde(default)]
    pub unit: Option<String>,
}

/// 关键公式。`latex` 只允许构建白名单内的宏，禁止链接与外部资源。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Formula {
    pub id: String,
    pub no: u32,
    pub latex: String,
    /// 公式成立条件，例如 "仅 k=0、同高度落点"。
    pub condition: String,
    #[schemars(length(min = 1))]
    pub symbols: Vec<SymbolDef>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum ResultFigureKind {
    PaperRedraw,
    SoftwareRecompute,
    OverlayResidual,
    SweepOrValidation,
}

/// 结果图条目。图像文件按 id 由构建流程归档；不得使用未授权截图。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ResultFigure {
    pub id: String,
    pub caption: String,
    pub kind: ResultFigureKind,
    pub source: String,
}

/// 致谢只允许班级与姓名，不包含学号。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Credit {
    pub class: String,
    pub name: String,
    pub role: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Tools {
    #[schemars(length(min = 1))]
    pub student_reported: Vec<String>,
    #[schemars(length(min = 1))]
    pub implementation: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Info {
    pub summary: String,
    pub predict: String,
    pub pitfall: String,
    #[schemars(length(min = 1))]
    pub formulas: Vec<Formula>,
    #[schemars(length(min = 2))]
    pub result_figures: Vec<ResultFigure>,
    #[schemars(length(min = 1))]
    pub credits: Vec<Credit>,
    pub tools: Tools,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Verification {
    /// 解析解或已知极限的标识；无解析解时可省略。
    #[serde(default)]
    pub analytic: Option<String>,
    pub tolerance: f64,
    #[serde(default)]
    pub expected_order: Option<u32>,
    #[schemars(length(min = 1))]
    pub checks: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Teaching {
    pub quiz: bool,
}

/// 一个仿真实例的完整清单。`id` 唯一，`model_id` 指向唯一 Rust 模型实现。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    pub schema_version: SchemaVersion,
    /// 实例唯一标识(kebab-case)，与清单文件名一致。
    pub id: String,
    /// 物理模型标识；多个实例可共享同一模型，但只能有一份实现。
    pub model_id: String,
    pub title: String,
    pub chapter_id: u8,
    pub chapter: ChapterName,
    pub track: Track,
    pub level: Level,
    #[schemars(length(min = 1, max = 1))]
    pub knowledge_points: Vec<String>,
    pub engine: Engine,
    #[schemars(length(min = 1, max = 8))]
    pub params: Vec<ParamSpec>,
    #[schemars(length(min = 2, max = 8))]
    pub presets: Vec<Preset>,
    #[schemars(length(min = 2))]
    pub views: Vec<String>,
    pub linkage: Linkage,
    pub info: Info,
    pub verification: Verification,
    pub teaching: Teaching,
    /// 内容审定标记；未审定草稿不得进入构建产物。
    pub reviewed: bool,
}

/// Generate the JSON Schema (Draft 7) for manifest v0.1.
pub fn schema_json() -> String {
    let mut root = schemars::schema_for!(Manifest);
    root.schema.metadata = Some(Box::new(schemars::schema::Metadata {
        title: Some("PhysSim Simulation Manifest v0.1".to_string()),
        description: Some(
            "Single source of truth for PhysSim instance manifests; generated from crates/phys-schema."
                .to_string(),
        ),
        ..Default::default()
    }));
    serde_json::to_string_pretty(&root).expect("schema serialization")
}

#[cfg(test)]
mod tests {
    use super::*;
    use schemars::schema_for;

    #[test]
    fn schema_is_stable_and_has_required_fields() {
        let value = serde_json::to_value(schema_for!(Manifest)).unwrap();
        let schema_str = serde_json::to_string(&value).unwrap();
        for key in [
            "\"schema_version\"",
            "\"model_id\"",
            "\"linkage\"",
            "\"formulas\"",
            "\"result_figures\"",
            "\"credits\"",
            "\"verification\"",
        ] {
            assert!(schema_str.contains(key), "missing {key} in schema");
        }
        assert!(schema_str.matches("\"additionalProperties\":false").count() >= 10);
    }
}
