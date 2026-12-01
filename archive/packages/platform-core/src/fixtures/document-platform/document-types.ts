/** Minimal domain state used by the integrated platform fixture. */
export interface DocumentState {
  readonly id?: string;
  readonly title?: string;
  readonly content: string;
  readonly dirty: boolean;
}

/** Import capability contributed by document format plugins. */
export interface DocumentImporter {
  readonly id: string;
  readonly title: string;
  import(source: string): DocumentState;
}

/** Export capability contributed by document format plugins. */
export interface DocumentExporter {
  readonly id: string;
  readonly title: string;
  export(document: DocumentState): string;
}
