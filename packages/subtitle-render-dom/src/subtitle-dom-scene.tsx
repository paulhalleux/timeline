import { memo, type CSSProperties, type ReactNode } from "react";
import type {
  SubtitleRenderNode,
  SubtitleRenderRun,
  SubtitleRenderScene,
  SubtitleTextBlockNode,
} from "@subtitle/render-core";

const runStyle = (run: SubtitleRenderRun): CSSProperties => ({
  color: run.style.foregroundColor,
  backgroundColor: run.style.backgroundColor,
  fontFamily: run.style.fontFamily,
  fontSize: run.style.fontSize,
  fontWeight: run.style.bold ? 700 : 400,
  fontStyle: run.style.italic ? "italic" : "normal",
  textDecoration: [
    run.style.underline ? "underline" : "",
    run.style.strikeThrough ? "line-through" : "",
  ]
    .filter(Boolean)
    .join(" "),
  opacity: run.animation && !run.animation.active ? 0.35 : run.style.opacity,
});

const RenderRun = ({ run }: { readonly run: SubtitleRenderRun }) =>
  run.ruby ? (
    <ruby style={runStyle(run)}>
      {run.text}
      <rt>{run.ruby.annotation}</rt>
    </ruby>
  ) : (
    <span style={runStyle(run)} data-voice={run.voice}>
      {run.text}
    </span>
  );

const TextBlock = memo(
  ({
    node,
    onCueClick,
  }: {
    readonly node: SubtitleTextBlockNode;
    readonly onCueClick?: (cueId: string) => void;
  }) => (
    <button
      type="button"
      data-subtitle-cue-id={node.cueId}
      dir={node.direction === "auto" ? undefined : node.direction}
      className="border-0 bg-transparent p-0"
      style={{
        position: "absolute",
        left: node.box.x,
        top: node.box.y,
        width: node.box.width,
        minHeight: node.box.height,
        writingMode: node.writingMode === "horizontal" ? "horizontal-tb" : node.writingMode,
        opacity: node.opacity,
        zIndex: node.zIndex,
        textAlign: node.textAlign,
        lineHeight: 1.2,
        pointerEvents: onCueClick ? "auto" : "none",
      }}
      onClick={() => onCueClick?.(node.cueId)}
    >
      {node.lines.map((line, lineIndex) => (
        <div key={`${node.id}:line:${lineIndex}`}>
          {line.runs.map((run, runIndex) => (
            <RenderRun key={`${node.id}:run:${lineIndex}:${runIndex}`} run={run} />
          ))}
        </div>
      ))}
    </button>
  ),
);

const RenderNode = ({
  node,
  onCueClick,
}: {
  readonly node: SubtitleRenderNode;
  readonly onCueClick?: (cueId: string) => void;
}): ReactNode => {
  if (node.type === "text-block") {
    return <TextBlock node={node} onCueClick={onCueClick} />;
  }
  if (node.type === "image") {
    return null;
  }
  if (node.type === "drawing") {
    return (
      <svg
        key={node.id}
        viewBox={`0 0 ${node.box.width} ${node.box.height}`}
        style={{
          position: "absolute",
          left: node.box.x,
          top: node.box.y,
          width: node.box.width,
          height: node.box.height,
          zIndex: node.zIndex,
        }}
      >
        <path d={node.path} fill="currentColor" />
      </svg>
    );
  }
  const children = node.type === "extension" ? node.fallback : node.children;
  return (
    <div
      key={node.id}
      style={{
        position: "absolute",
        inset: node.type === "clip" ? undefined : 0,
        left: node.type === "clip" ? node.box.x : undefined,
        top: node.type === "clip" ? node.box.y : undefined,
        width: node.type === "clip" ? node.box.width : undefined,
        height: node.type === "clip" ? node.box.height : undefined,
        overflow: node.type === "clip" ? "hidden" : undefined,
        transform:
          node.type === "group" && node.translate
            ? `translate(${node.translate.x}px, ${node.translate.y}px)`
            : undefined,
        opacity: node.type === "group" ? node.opacity : undefined,
        zIndex: node.zIndex,
      }}
    >
      {children.map((child) => (
        <RenderNode key={child.id} node={child} onCueClick={onCueClick} />
      ))}
    </div>
  );
};

/** Renders an immutable subtitle scene into positioned DOM elements. */
export const SubtitleDomScene = ({
  scene,
  className,
  onCueClick,
}: {
  readonly scene: SubtitleRenderScene;
  readonly className?: string;
  readonly onCueClick?: (cueId: string) => void;
}) => (
  <div
    className={className}
    style={{
      position: "absolute",
      inset: 0,
      width: scene.viewport.width,
      height: scene.viewport.height,
      pointerEvents: "none",
      transformOrigin: "top left",
    }}
  >
    {scene.nodes.map((node) => (
      <RenderNode key={node.id} node={node} onCueClick={onCueClick} />
    ))}
  </div>
);
