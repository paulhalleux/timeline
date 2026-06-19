import type {
  CueContentNode,
  SubtitleCue,
  SubtitleCueId,
  SubtitleDocument,
  SubtitleStyleId,
  SubtitleTime,
  SubtitleTrackId,
} from "@subtitle/core";

/** Physical viewport targeted by a renderer-neutral subtitle scene. */
export interface SubtitleRenderViewport {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
}

/** User and host settings applied while planning a scene. */
export interface SubtitleRenderSettings {
  readonly trackIds?: readonly SubtitleTrackId[];
  readonly fontScale?: number;
  readonly safeArea?: number;
}

/** Complete input required to plan one subtitle scene. */
export interface SubtitleRenderInput {
  readonly document: SubtitleDocument;
  readonly time: SubtitleTime;
  readonly viewport: SubtitleRenderViewport;
  readonly settings: SubtitleRenderSettings;
}

/** Renderer feature support used for diagnostics and fallback decisions. */
export interface SubtitleRendererCapabilities {
  readonly text: boolean;
  readonly ruby: boolean;
  readonly verticalText: boolean;
  readonly images: boolean;
  readonly drawings: boolean;
  readonly clipping: boolean;
  readonly animations: boolean;
  readonly approximateMeasurement: boolean;
  readonly extensionIds: readonly string[];
}

/** Pixel-space point in a subtitle render scene. */
export interface RenderPoint {
  readonly x: number;
  readonly y: number;
}

/** Pixel-space rectangle in a subtitle render scene. */
export interface RenderBox extends RenderPoint {
  readonly width: number;
  readonly height: number;
}

/** Fully resolved backend-neutral text style. */
export interface ResolvedRenderTextStyle {
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  readonly strikeThrough: boolean;
  readonly foregroundColor: string;
  readonly backgroundColor: string;
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly opacity: number;
}

/** Optional ruby annotation attached to one render run. */
export interface SubtitleRenderRuby {
  readonly annotation: string;
}

/** Timed-fragment state attached to a render run. */
export interface SubtitleRenderAnimation {
  readonly active: boolean;
  readonly progress: number;
}

/** Styled text fragment in a planned subtitle line. */
export interface SubtitleRenderRun {
  readonly text: string;
  readonly style: ResolvedRenderTextStyle;
  readonly ruby?: SubtitleRenderRuby;
  readonly voice?: string;
  readonly animation?: SubtitleRenderAnimation;
}

/** Ordered line of renderer-neutral text runs. */
export interface SubtitleRenderLine {
  readonly runs: readonly SubtitleRenderRun[];
}

/** Canonical text block emitted for one active cue. */
export interface SubtitleTextBlockNode {
  readonly type: "text-block";
  readonly id: string;
  readonly cueId: SubtitleCueId;
  readonly box: RenderBox;
  readonly origin: RenderPoint;
  readonly writingMode: "horizontal" | "vertical-rl" | "vertical-lr";
  readonly direction: "ltr" | "rtl" | "auto";
  readonly textAlign: "start" | "center" | "end";
  readonly lines: readonly SubtitleRenderLine[];
  readonly opacity: number;
  readonly zIndex: number;
}

/** Backend-neutral image node. */
export interface SubtitleImageNode {
  readonly type: "image";
  readonly id: string;
  readonly cueId: SubtitleCueId;
  readonly sourceAttachmentId: string;
  readonly box: RenderBox;
  readonly opacity: number;
  readonly zIndex: number;
}

/** Backend-neutral vector drawing node. */
export interface SubtitleDrawingNode {
  readonly type: "drawing";
  readonly id: string;
  readonly cueId: SubtitleCueId;
  readonly path: string;
  readonly box: RenderBox;
  readonly zIndex: number;
}

/** Ordered node group with an optional transform. */
export interface SubtitleGroupNode {
  readonly type: "group";
  readonly id: string;
  readonly children: readonly SubtitleRenderNode[];
  readonly translate?: RenderPoint;
  readonly opacity?: number;
  readonly zIndex: number;
}

/** Clipping wrapper around scene children. */
export interface SubtitleClipNode {
  readonly type: "clip";
  readonly id: string;
  readonly box: RenderBox;
  readonly children: readonly SubtitleRenderNode[];
  readonly zIndex: number;
}

/** Typed escape hatch planned by a registered render extension. */
export interface SubtitleExtensionRenderNode {
  readonly type: "extension";
  readonly id: string;
  readonly extensionId: string;
  readonly cueId: SubtitleCueId;
  readonly payload: unknown;
  readonly fallback: readonly SubtitleRenderNode[];
  readonly zIndex: number;
}

/** Every renderer-neutral node supported by render-core. */
export type SubtitleRenderNode =
  | SubtitleTextBlockNode
  | SubtitleImageNode
  | SubtitleDrawingNode
  | SubtitleGroupNode
  | SubtitleClipNode
  | SubtitleExtensionRenderNode;

/** Structured render warning or error. */
export interface SubtitleRenderDiagnostic {
  readonly code: string;
  readonly severity: "info" | "warning" | "error";
  readonly message: string;
  readonly cueId?: SubtitleCueId;
  readonly extensionId?: string;
}

/** Immutable renderer-neutral scene. */
export interface SubtitleRenderScene {
  readonly viewport: SubtitleRenderViewport;
  readonly nodes: readonly SubtitleRenderNode[];
  readonly diagnostics: readonly SubtitleRenderDiagnostic[];
}

/** Active cue paired with deterministic track and cue ordering. */
export interface ActiveSubtitleCue {
  readonly cue: SubtitleCue;
  readonly trackId: SubtitleTrackId;
  readonly trackIndex: number;
  readonly cueIndex: number;
}

/** Metadata describing document changes relevant to render caches. */
export interface SubtitleDocumentChange {
  readonly addedCueIds: readonly SubtitleCueId[];
  readonly removedCueIds: readonly SubtitleCueId[];
  readonly timingChangedCueIds: readonly SubtitleCueId[];
  readonly contentChangedCueIds: readonly SubtitleCueId[];
  readonly styleChangedIds: readonly SubtitleStyleId[];
}

/** Context passed to format- or plugin-specific render extensions. */
export interface SubtitleRenderExtensionContext {
  readonly input: SubtitleRenderInput;
  readonly cue: SubtitleCue;
  readonly canonicalFallback: readonly SubtitleRenderNode[];
}

/** Result contributed by one render extension. */
export interface SubtitleRenderExtensionResult {
  readonly nodes: readonly SubtitleRenderNode[];
  readonly diagnostics?: readonly SubtitleRenderDiagnostic[];
}

/** Renderer-neutral format/plugin extension evaluator. */
export interface SubtitleRenderExtension {
  readonly id: string;
  readonly extensionId: string;
  applies(cue: SubtitleCue): boolean;
  plan(context: SubtitleRenderExtensionContext): SubtitleRenderExtensionResult;
}

/** Public renderer contract. */
export interface SubtitleRenderer {
  readonly capabilities: SubtitleRendererCapabilities;
  createScene(input: SubtitleRenderInput): SubtitleRenderScene;
}

/** Paragraph run accepted by environment-specific text measurement. */
export interface MeasureTextRun {
  readonly text: string;
  readonly style: ResolvedRenderTextStyle;
}

/** Concrete metrics for one measured text run. */
export interface MeasuredTextRun {
  readonly width: number;
  readonly height: number;
  readonly baseline: number;
}

/** Semantic paragraph layout request. */
export interface ParagraphLayoutInput {
  readonly runs: readonly SubtitleRenderRun[];
  readonly maxWidth: number;
  readonly writingMode: SubtitleTextBlockNode["writingMode"];
  readonly direction: SubtitleTextBlockNode["direction"];
  readonly textAlign: SubtitleTextBlockNode["textAlign"];
}

/** Concrete paragraph layout result supplied by a backend adapter. */
export interface ParagraphLayoutResult {
  readonly lines: readonly SubtitleRenderLine[];
  readonly width: number;
  readonly height: number;
  readonly approximate: boolean;
}

/** Environment-specific text measurement and paragraph layout adapter. */
export interface SubtitleTextMeasurer {
  measureRun(input: MeasureTextRun): MeasuredTextRun;
  layoutParagraph(input: ParagraphLayoutInput): ParagraphLayoutResult;
}

/** Font resolution request independent of browser font objects. */
export interface SubtitleFontRequest {
  readonly family: string;
  readonly fallbackFamilies: readonly string[];
  readonly document: SubtitleDocument;
}

/** Backend-specific resolved font identity and diagnostics. */
export interface ResolvedSubtitleFont {
  readonly family: string;
  readonly source: "system" | "attachment" | "project" | "plugin" | "fallback";
  readonly diagnostic?: SubtitleRenderDiagnostic;
}

/** Environment-specific asynchronous font resolver. */
export interface SubtitleFontResolver {
  resolve(request: SubtitleFontRequest): Promise<ResolvedSubtitleFont>;
}

/** Internal content-planning request exported for extension reuse. */
export interface PlanCueContentInput {
  readonly nodes: readonly CueContentNode[];
  readonly time: SubtitleTime;
  readonly cueStart: SubtitleTime;
}
