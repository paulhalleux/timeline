import type {
  CueContentNode,
  InlineCueStyle,
  SubtitleCue,
  SubtitleDocument,
  SubtitleStyle,
} from "@subtitle/core";

import type {
  ResolvedRenderTextStyle,
  SubtitleRenderDiagnostic,
  SubtitleRenderExtension,
  SubtitleRenderInput,
  SubtitleRenderLine,
  SubtitleRenderNode,
  SubtitleRenderRun,
  SubtitleTextBlockNode,
} from "./render-types";

const defaultStyle: ResolvedRenderTextStyle = {
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  foregroundColor: "#ffffff",
  backgroundColor: "#00000000",
  fontFamily: "sans-serif",
  fontSize: 42,
  opacity: 1,
};

const applyStyle = (
  base: ResolvedRenderTextStyle,
  style: InlineCueStyle,
  fontScale: number,
): ResolvedRenderTextStyle => ({
  bold: style.bold ?? base.bold,
  italic: style.italic ?? base.italic,
  underline: style.underline ?? base.underline,
  strikeThrough: style.strikeThrough ?? base.strikeThrough,
  foregroundColor: style.foregroundColor ?? base.foregroundColor,
  backgroundColor: style.backgroundColor ?? base.backgroundColor,
  fontFamily: style.fontFamily ?? base.fontFamily,
  fontSize:
    style.fontSize?.value ??
    (base.fontSize === defaultStyle.fontSize ? defaultStyle.fontSize * fontScale : base.fontSize),
  opacity: style.opacity ?? base.opacity,
});

const resolveNamedStyle = (
  document: SubtitleDocument,
  style: SubtitleStyle,
  seen = new Set<string>(),
): InlineCueStyle => {
  if (seen.has(style.id)) return style.declarations;
  seen.add(style.id);
  const parent = style.basedOn
    ? document.styles.find((candidate) => candidate.id === style.basedOn)
    : undefined;
  return {
    ...(parent ? resolveNamedStyle(document, parent, seen) : {}),
    ...style.declarations,
  };
};

const cueStyle = (
  document: SubtitleDocument,
  cue: SubtitleCue,
  fontScale: number,
  diagnostics: SubtitleRenderDiagnostic[],
): ResolvedRenderTextStyle => {
  let resolved = applyStyle(defaultStyle, {}, fontScale);
  for (const styleId of cue.styleIds) {
    const style = document.styles.find((candidate) => candidate.id === styleId);
    if (!style) {
      diagnostics.push({
        code: "unresolved-style",
        severity: "warning",
        message: `Cue references missing style "${styleId}".`,
        cueId: cue.id,
      });
      continue;
    }
    resolved = applyStyle(resolved, resolveNamedStyle(document, style), fontScale);
  }
  return resolved;
};

interface ContentContext {
  readonly input: SubtitleRenderInput;
  readonly cue: SubtitleCue;
  readonly diagnostics: SubtitleRenderDiagnostic[];
  readonly voice?: string;
  readonly animation?: SubtitleRenderRun["animation"];
}

const appendContent = (
  nodes: readonly CueContentNode[],
  lines: SubtitleRenderRun[][],
  style: ResolvedRenderTextStyle,
  context: ContentContext,
): void => {
  for (const node of nodes) {
    if (node.type === "text") {
      lines[lines.length - 1]!.push({
        text: node.value,
        style,
        voice: context.voice,
        animation: context.animation,
      });
    } else if (node.type === "line-break") {
      lines.push([]);
    } else if (node.type === "span") {
      let next = style;
      for (const styleId of node.styleIds) {
        const named = context.input.document.styles.find((candidate) => candidate.id === styleId);
        if (named) {
          next = applyStyle(
            next,
            resolveNamedStyle(context.input.document, named),
            context.input.settings.fontScale ?? 1,
          );
        }
      }
      appendContent(
        node.children,
        lines,
        applyStyle(next, node.style, context.input.settings.fontScale ?? 1),
        context,
      );
    } else if (node.type === "voice") {
      appendContent(node.children, lines, style, {
        ...context,
        voice: node.name,
      });
    } else if (node.type === "ruby") {
      const text = node.base.map((child) => (child.type === "text" ? child.value : "")).join("");
      const annotation = node.annotation
        .map((child) => (child.type === "text" ? child.value : ""))
        .join("");
      lines[lines.length - 1]!.push({
        text,
        style,
        ruby: { annotation },
        voice: context.voice,
      });
    } else if (node.type === "timed") {
      const elapsed = context.input.time - context.cue.timing.start;
      const active = elapsed >= node.offset;
      const cueDuration = context.cue.timing.end - context.cue.timing.start;
      appendContent(node.children, lines, style, {
        ...context,
        animation: {
          active,
          progress: Math.max(
            0,
            Math.min(1, Number(elapsed - node.offset) / Math.max(1, cueDuration)),
          ),
        },
      });
    } else {
      appendContent(node.children, lines, style, context);
    }
  }
};

const cueBox = (cue: SubtitleCue, input: SubtitleRenderInput, lineCount: number) => {
  const safeArea = input.settings.safeArea ?? 0.05;
  const safeX = input.viewport.width * safeArea;
  const safeY = input.viewport.height * safeArea;
  const width =
    cue.settings.size?.width?.unit === "%"
      ? (input.viewport.width * cue.settings.size.width.value) / 100
      : (cue.settings.size?.width?.value ?? input.viewport.width - safeX * 2);
  const height =
    cue.settings.size?.height?.unit === "%"
      ? (input.viewport.height * cue.settings.size.height.value) / 100
      : (cue.settings.size?.height?.value ?? Math.max(64, lineCount * 54));
  const x =
    cue.settings.position?.x?.unit === "%"
      ? (input.viewport.width * cue.settings.position.x.value) / 100
      : (cue.settings.position?.x?.value ?? safeX);
  const y =
    cue.settings.position?.y?.unit === "%"
      ? (input.viewport.height * cue.settings.position.y.value) / 100
      : (cue.settings.position?.y?.value ??
        (cue.settings.verticalAlign === "top"
          ? safeY
          : cue.settings.verticalAlign === "middle"
            ? (input.viewport.height - height) / 2
            : input.viewport.height - safeY - height));
  return { x, y, width, height };
};

/** Plans canonical cue semantics and registered extensions into scene nodes. */
export const planSubtitleScene = (
  input: SubtitleRenderInput,
  activeCues: readonly {
    readonly cue: SubtitleCue;
    readonly trackIndex: number;
    readonly cueIndex: number;
  }[],
  extensions: readonly SubtitleRenderExtension[],
) => {
  const diagnostics: SubtitleRenderDiagnostic[] = [];
  const nodes: SubtitleRenderNode[] = [];
  for (const active of activeCues) {
    const cue = active.cue;
    const lines: SubtitleRenderRun[][] = [[]];
    appendContent(
      cue.payload.content,
      lines,
      cueStyle(input.document, cue, input.settings.fontScale ?? 1, diagnostics),
      { input, cue, diagnostics },
    );
    const renderLines: SubtitleRenderLine[] = lines.map((runs) => ({
      runs: Object.freeze(runs),
    }));
    const box = cueBox(cue, input, renderLines.length);
    const canonical: SubtitleTextBlockNode = {
      type: "text-block",
      id: `cue:${cue.id}`,
      cueId: cue.id,
      box,
      origin: { x: box.x, y: box.y },
      writingMode: cue.settings.writingMode ?? "horizontal",
      direction: cue.settings.direction ?? "auto",
      textAlign: cue.settings.horizontalAlign ?? "center",
      lines: Object.freeze(renderLines),
      opacity: 1,
      zIndex: active.trackIndex * 100_000 + active.cueIndex,
    };
    let contributed = false;
    for (const extension of extensions) {
      if (!extension.applies(cue)) continue;
      const result = extension.plan({
        input,
        cue,
        canonicalFallback: [canonical],
      });
      nodes.push(...result.nodes);
      diagnostics.push(...(result.diagnostics ?? []));
      contributed = true;
    }
    if (!contributed) nodes.push(canonical);
  }
  nodes.sort((left, right) => left.zIndex - right.zIndex);
  return {
    nodes: Object.freeze(nodes),
    diagnostics: Object.freeze(diagnostics),
  };
};
