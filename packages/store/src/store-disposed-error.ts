export class StoreDisposedError extends Error {
  readonly storeName?: string;

  constructor(storeName?: string) {
    super(storeName ? `Store "${storeName}" has been disposed` : "Store has been disposed");
    this.name = "StoreDisposedError";
    this.storeName = storeName;
  }
}
