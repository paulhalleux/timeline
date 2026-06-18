export interface Disposable {
  dispose(): void;
}

export const disposable = (dispose: () => void): Disposable => {
  let disposed = false;

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      dispose();
    },
  };
};
