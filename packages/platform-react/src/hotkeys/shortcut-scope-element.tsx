import {
  forwardRef,
  useCallback,
  type ComponentPropsWithoutRef,
  type ElementType,
  type ForwardedRef,
  type ReactNode,
} from "react";
import type { ElementShortcutScope } from "@ptl/platform-core";

import { useShortcutScopeRef } from "./use-shortcut-scope-ref";

type ShortcutScopeElementProps = {
  readonly scope: ElementShortcutScope;
  readonly as?: ElementType;
  readonly children?: ReactNode;
  readonly disabled?: boolean;
} & Omit<ComponentPropsWithoutRef<"div">, "as">;

const assignRef = <TValue,>(ref: ForwardedRef<TValue>, value: TValue | null): void => {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
};

/** Polymorphic wrapper that mounts one typed element shortcut scope. */
export const ShortcutScopeElement = forwardRef<HTMLElement, ShortcutScopeElementProps>(
  ({ scope, as: Component = "div", disabled = false, ...props }, forwardedRef) => {
    const scopeRef = useShortcutScopeRef<HTMLElement>(scope, disabled);
    const ref = useCallback(
      (element: HTMLElement | null) => {
        scopeRef(element);
        assignRef(forwardedRef, element);
      },
      [forwardedRef, scopeRef],
    );
    return <Component {...props} ref={ref} />;
  },
);
