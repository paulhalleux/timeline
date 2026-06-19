import {
  normalizeCueContent,
  subtitleColor,
  type CueContentNode,
  type InlineCueStyle,
} from "@subtitle/core";

interface OpenTag {
  readonly name: string;
  readonly style: InlineCueStyle;
  readonly children: CueContentNode[];
}

const decodeEntities = (value: string): string =>
  value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll("&nbsp;", "\u00a0");

const styleForTag = (tag: string): InlineCueStyle | undefined => {
  const name = tag.match(/^<\s*([biu])\s*>$/i)?.[1]?.toLowerCase();
  if (name === "b") return { bold: true };
  if (name === "i") return { italic: true };
  if (name === "u") return { underline: true };
  const color = tag.match(/^<\s*font\b[^>]*\bcolor\s*=\s*["']?(#[0-9a-f]{6})["']?[^>]*>$/i)?.[1];
  if (color) return { foregroundColor: subtitleColor(color) };
  return undefined;
};

/** Parses supported SubRip inline tags into semantic cue content. */
export const parseSrtContent = (
  lines: readonly string[],
): {
  readonly content: readonly CueContentNode[];
  readonly nonStandardTags: readonly string[];
} => {
  const root: CueContentNode[] = [];
  const stack: OpenTag[] = [];
  const nonStandardTags = new Set<string>();
  const output = (): CueContentNode[] => stack[stack.length - 1]?.children ?? root;
  const source = lines.join("\n");
  let offset = 0;
  for (const match of source.matchAll(/<[^>]*>/g)) {
    if (match.index! > offset) {
      output().push({
        type: "text",
        value: decodeEntities(source.slice(offset, match.index)),
      });
    }
    const tag = match[0];
    const close = tag.match(/^<\s*\/\s*(b|i|u|font)\s*>$/i)?.[1]?.toLowerCase();
    if (close) {
      const open = stack.pop();
      if (!open || open.name !== close) {
        nonStandardTags.add(tag);
        output().push({ type: "text", value: tag });
      } else {
        output().push({
          type: "span",
          style: open.style,
          styleIds: [],
          children: normalizeCueContent(open.children),
        });
      }
    } else {
      const style = styleForTag(tag);
      if (style) {
        stack.push({
          name: /^<\s*font/i.test(tag) ? "font" : tag.match(/^<\s*([biu])/i)![1]!.toLowerCase(),
          style,
          children: [],
        });
      } else {
        nonStandardTags.add(tag);
        output().push({ type: "text", value: tag });
      }
    }
    offset = match.index! + tag.length;
  }
  if (offset < source.length) {
    output().push({ type: "text", value: decodeEntities(source.slice(offset)) });
  }
  while (stack.length > 0) {
    const open = stack.pop()!;
    output().push({
      type: "span",
      style: open.style,
      styleIds: [],
      children: normalizeCueContent(open.children),
    });
  }
  const withBreaks: CueContentNode[] = [];
  for (const node of normalizeCueContent(root)) {
    if (node.type !== "text" || !node.value.includes("\n")) {
      withBreaks.push(node);
      continue;
    }
    node.value.split("\n").forEach((part, index) => {
      if (index > 0) withBreaks.push({ type: "line-break" });
      if (part) withBreaks.push({ type: "text", value: part });
    });
  }
  return {
    content: normalizeCueContent(withBreaks),
    nonStandardTags: Object.freeze([...nonStandardTags]),
  };
};

const escapeText = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Prints canonical cue content using the inline subset supported by SubRip. */
export const printSrtContent = (nodes: readonly CueContentNode[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") return escapeText(node.value);
      if (node.type === "line-break") return "\n";
      if (node.type !== "span") {
        if (node.type === "ruby") return printSrtContent(node.base);
        return printSrtContent(node.children);
      }
      let content = printSrtContent(node.children);
      if (node.style.foregroundColor) {
        content = `<font color="${node.style.foregroundColor}">${content}</font>`;
      }
      if (node.style.underline) content = `<u>${content}</u>`;
      if (node.style.italic) content = `<i>${content}</i>`;
      if (node.style.bold) content = `<b>${content}</b>`;
      return content;
    })
    .join("");
