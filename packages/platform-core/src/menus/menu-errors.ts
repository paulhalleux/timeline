/** Indicates that a menu definition is unavailable in the platform instance. */
export class UnknownMenuError extends Error {
  readonly menuId: string;

  constructor(menuId: string) {
    super(`Unknown menu "${menuId}"`);
    this.name = "UnknownMenuError";
    this.menuId = menuId;
  }
}

/** Indicates that two active menu definitions use the same identifier. */
export class DuplicateMenuIdError extends Error {
  readonly menuId: string;
  readonly existingOwnerId: string;
  readonly newOwnerId: string;

  constructor(menuId: string, existingOwnerId: string, newOwnerId: string) {
    super(`Menu "${menuId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateMenuIdError";
    this.menuId = menuId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}

/** Indicates that two active menu items use the same identifier. */
export class DuplicateMenuItemIdError extends Error {
  readonly itemId: string;
  readonly existingOwnerId: string;
  readonly newOwnerId: string;

  constructor(itemId: string, existingOwnerId: string, newOwnerId: string) {
    super(`Menu item "${itemId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateMenuItemIdError";
    this.itemId = itemId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}

/** Indicates that an item cannot currently be invoked. */
export class MenuItemNotInvokableError extends Error {
  readonly itemId: string;

  constructor(itemId: string) {
    super(`Menu item "${itemId}" is not invokable`);
    this.name = "MenuItemNotInvokableError";
    this.itemId = itemId;
  }
}
