/* AUTO-GENERATED from manifest.v0.1.schema.json by json-schema-to-typescript. Do not edit by hand. */

export type ChapterName =
  | "力学基础"
  | "简谐振动与机械波"
  | "热力学与气体动理论"
  | "静电场"
  | "磁场与电磁感应"
  | "波动光学"
  | "相对论"
  | "量子理论";
export type Engine = "ode-event" | "grid-field" | "spectral" | "particle-mc" | "matrix-linear";
export type ResultFigureKind = "paper_redraw" | "software_recompute" | "overlay_residual" | "sweep_or_validation";
export type Level = "flagship" | "standard";
export type SchemaVersion = "0.1";
export type Track = "main" | "parallel";

/**
 * Single source of truth for PhysSim instance manifests; generated from crates/phys-schema.
 */
export interface PhysSimSimulationManifestV01 {
  chapter: ChapterName;
  chapter_id: number;
  engine: Engine;
  /**
   * 实例唯一标识(kebab-case)，与清单文件名一致。
   */
  id: string;
  info: Info;
  /**
   * @minItems 3
   * @maxItems 6
   */
  knowledge_points:
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string];
  level: Level;
  linkage: Linkage;
  /**
   * 物理模型标识；多个实例可共享同一模型，但只能有一份实现。
   */
  model_id: string;
  /**
   * @minItems 1
   * @maxItems 8
   */
  params:
    | [ParamSpec]
    | [ParamSpec, ParamSpec]
    | [ParamSpec, ParamSpec, ParamSpec]
    | [ParamSpec, ParamSpec, ParamSpec, ParamSpec]
    | [ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec]
    | [ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec]
    | [ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec]
    | [ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec, ParamSpec];
  /**
   * @minItems 2
   * @maxItems 8
   */
  presets:
    | [Preset, Preset]
    | [Preset, Preset, Preset]
    | [Preset, Preset, Preset, Preset]
    | [Preset, Preset, Preset, Preset, Preset]
    | [Preset, Preset, Preset, Preset, Preset, Preset]
    | [Preset, Preset, Preset, Preset, Preset, Preset, Preset]
    | [Preset, Preset, Preset, Preset, Preset, Preset, Preset, Preset];
  /**
   * 教师审定标记；未审定草稿不得进入构建产物。
   */
  reviewed: boolean;
  schema_version: SchemaVersion;
  teaching: Teaching;
  title: string;
  track: Track;
  verification: Verification;
  /**
   * @minItems 2
   */
  views: [string, string, ...string[]];
}
export interface Info {
  /**
   * @minItems 1
   * @maxItems 3
   */
  credits: [Credit] | [Credit, Credit] | [Credit, Credit, Credit];
  /**
   * @minItems 1
   * @maxItems 4
   */
  formulas: [Formula] | [Formula, Formula] | [Formula, Formula, Formula] | [Formula, Formula, Formula, Formula];
  pitfall: string;
  predict: string;
  /**
   * @minItems 2
   * @maxItems 4
   */
  result_figures:
    | [ResultFigure, ResultFigure]
    | [ResultFigure, ResultFigure, ResultFigure]
    | [ResultFigure, ResultFigure, ResultFigure, ResultFigure];
  summary: string;
  tools: Tools;
}
/**
 * 致谢只允许班级与姓名(1-3 人)，不包含学号。
 */
export interface Credit {
  class: string;
  name: string;
  role: string;
}
/**
 * 关键公式。`latex` 只允许构建白名单内的宏，禁止链接与外部资源。
 */
export interface Formula {
  /**
   * 公式成立条件，例如 "仅 k=0、同高度落点"。
   */
  condition: string;
  id: string;
  latex: string;
  no: number;
  /**
   * @minItems 1
   */
  symbols: [SymbolDef, ...SymbolDef[]];
}
export interface SymbolDef {
  meaning: string;
  symbol: string;
  unit?: string | null;
}
/**
 * 结果图条目。图像文件按 id 由构建流程归档；不得使用未授权截图。
 */
export interface ResultFigure {
  caption: string;
  id: string;
  kind: ResultFigureKind;
  source: string;
}
export interface Tools {
  /**
   * @minItems 1
   */
  implementation: [string, ...string[]];
  /**
   * @minItems 1
   */
  student_reported: [string, ...string[]];
}
/**
 * 动画、图表、读数与公式高亮共享同一 cursor 的绑定声明。
 */
export interface Linkage {
  /**
   * @minItems 2
   */
  cursor_views: [string, string, ...string[]];
  ghost: boolean;
  param_formulas: {
    [k: string]: string[];
  };
  /**
   * @minItems 1
   */
  param_readouts: [string, ...string[]];
}
/**
 * 可调参数。内核使用 SI 数值；`unit` 为界面显示与序列化单位。
 */
export interface ParamSpec {
  advanced?: boolean;
  default: number;
  key: string;
  label: string;
  max: number;
  min: number;
  step?: number | null;
  unit: string;
}
/**
 * 预设：固定的一组参数值，供一键切换或课堂对比。
 */
export interface Preset {
  description?: string | null;
  id: string;
  label: string;
  params: {
    [k: string]: number;
  };
}
export interface Teaching {
  quiz: boolean;
}
export interface Verification {
  /**
   * 解析解或已知极限的标识；无解析解时可省略。
   */
  analytic?: string | null;
  /**
   * @minItems 1
   */
  checks: [string, ...string[]];
  expected_order?: number | null;
  tolerance: number;
}
