import type {
  MeasureTextRun,
  ParagraphLayoutInput,
  ParagraphLayoutResult,
  SubtitleFontRequest,
  SubtitleFontResolver,
  SubtitleTextMeasurer,
} from "@subtitle/render-core";

const fontString = (input: MeasureTextRun): string =>
  `${input.style.italic ? "italic " : ""}${input.style.bold ? "700 " : "400 "}${input.style.fontSize}px ${input.style.fontFamily}`;

/** Canvas-backed browser text measurement adapter. */
export const createBrowserTextMeasurer = (): SubtitleTextMeasurer => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new TypeError("Canvas text measurement is unavailable");
  return {
    measureRun(input) {
      context.font = fontString(input);
      const metrics = context.measureText(input.text);
      return {
        width: metrics.width,
        height:
          metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent ||
          input.style.fontSize * 1.2,
        baseline: metrics.actualBoundingBoxAscent || input.style.fontSize * 0.8,
      };
    },
    layoutParagraph(input: ParagraphLayoutInput): ParagraphLayoutResult {
      const lines = input.runs.reduce<ParagraphLayoutResult["lines"][number][]>(
        (result, run) => {
          const current = result[result.length - 1]!;
          const currentWidth = current.runs.reduce(
            (width, candidate) =>
              width +
              this.measureRun({
                text: candidate.text,
                style: candidate.style,
              }).width,
            0,
          );
          const runWidth = this.measureRun({
            text: run.text,
            style: run.style,
          }).width;
          if (current.runs.length > 0 && currentWidth + runWidth > input.maxWidth) {
            result.push({ runs: [run] });
          } else {
            result[result.length - 1] = {
              runs: [...current.runs, run],
            };
          }
          return result;
        },
        [{ runs: [] }],
      );
      const fontSize = Math.max(1, ...input.runs.map((run) => run.style.fontSize));
      return {
        lines,
        width: input.maxWidth,
        height: lines.length * fontSize * 1.2,
        approximate: false,
      };
    },
  };
};

/** CSS/system-font resolver with explicit fallback diagnostics. */
export const browserFontResolver: SubtitleFontResolver = {
  async resolve(request: SubtitleFontRequest) {
    if (document.fonts.check(`16px "${request.family}"`)) {
      return { family: request.family, source: "system" };
    }
    const fallback = request.fallbackFamilies[0] ?? "sans-serif";
    return {
      family: fallback,
      source: "fallback",
      diagnostic: {
        code: "font-fallback",
        severity: "warning",
        message: `Font "${request.family}" was unavailable; using "${fallback}".`,
      },
    };
  },
};
