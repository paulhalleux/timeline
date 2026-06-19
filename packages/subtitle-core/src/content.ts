import type { SubtitleDiagnostic } from "./diagnostics";
import type { SubtitleExtensionMap } from "./extensions";
import type { SubtitleStyleId } from "./ids";
import type { InlineCueStyle } from "./styles";
import type { SubtitleTime } from "./time";

/** Plain text leaf in semantic cue content. */
export interface CueTextNode {
  readonly type: "text";
  readonly value: string;
}
/** Explicit line break in semantic cue content. */
export interface CueLineBreakNode {
  readonly type: "line-break";
}
/** Styled semantic content span. */
export interface CueSpanNode {
  readonly type: "span";
  readonly style: InlineCueStyle;
  readonly styleIds: readonly SubtitleStyleId[];
  readonly children: readonly CueContentNode[];
}
/** Speaker-attributed semantic content. */
export interface CueVoiceNode {
  readonly type: "voice";
  readonly name: string;
  readonly children: readonly CueContentNode[];
}
/** Ruby base text and annotation. */
export interface CueRubyNode {
  readonly type: "ruby";
  readonly base: readonly CueContentNode[];
  readonly annotation: readonly CueContentNode[];
}
/** Content that becomes active at an offset from cue start. */
export interface CueTimedNode {
  readonly type: "timed";
  readonly offset: SubtitleTime;
  readonly children: readonly CueContentNode[];
}
/** Extensible content node for format-specific semantics. */
export interface CueExtensionNode {
  readonly type: "extension";
  readonly extensions: SubtitleExtensionMap;
  readonly children: readonly CueContentNode[];
}

/** Every semantic node supported by canonical cue content. */
export type CueContentNode =
  | CueTextNode
  | CueLineBreakNode
  | CueSpanNode
  | CueVoiceNode
  | CueRubyNode
  | CueTimedNode
  | CueExtensionNode;

const childrenOf = (node: CueContentNode): readonly CueContentNode[] => {
  if (node.type === "text" || node.type === "line-break") return [];
  if (node.type === "ruby") return [...node.base, ...node.annotation];
  return node.children;
};

/** Flattens semantic cue content to readable plain text. */
export const cueContentToPlainText = (nodes: readonly CueContentNode[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") return node.value;
      if (node.type === "line-break") return "\n";
      if (node.type === "ruby") return cueContentToPlainText(node.base);
      return cueContentToPlainText(node.children);
    })
    .join("");

/** Recursively maps cue content from leaves to roots. */
export const mapCueContent = (
  nodes: readonly CueContentNode[],
  visitor: (node: CueContentNode) => CueContentNode,
): readonly CueContentNode[] =>
  Object.freeze(
    nodes.map((node) => {
      let mapped = node;
      if ("children" in node) {
        mapped = { ...node, children: mapCueContent(node.children, visitor) };
      } else if (node.type === "ruby") {
        mapped = {
          ...node,
          base: mapCueContent(node.base, visitor),
          annotation: mapCueContent(node.annotation, visitor),
        };
      }
      return Object.freeze(visitor(mapped));
    }),
  );

/** Removes empty text and merges adjacent text nodes. */
export const normalizeCueContent = (
  nodes: readonly CueContentNode[],
): readonly CueContentNode[] => {
  const normalized: CueContentNode[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      if (node.value.length === 0) continue;
      const previous = normalized[normalized.length - 1];
      if (previous?.type === "text") {
        normalized[normalized.length - 1] = Object.freeze({
          type: "text",
          value: previous.value + node.value,
        });
      } else normalized.push(Object.freeze(node));
      continue;
    }
    normalized.push(Object.freeze(node));
  }
  return Object.freeze(normalized);
};

/** Validates semantic content invariants. */
export const validateCueContent = (
  nodes: readonly CueContentNode[],
): readonly SubtitleDiagnostic[] => {
  const diagnostics: SubtitleDiagnostic[] = [];
  const visit = (node: CueContentNode): void => {
    if (node.type === "timed" && node.offset < 0) {
      diagnostics.push({
        code: "negative-timed-offset",
        severity: "error",
        message: "Timed cue content offsets must be non-negative.",
      });
    }
    childrenOf(node).forEach(visit);
  };
  nodes.forEach(visit);
  return Object.freeze(diagnostics);
};
