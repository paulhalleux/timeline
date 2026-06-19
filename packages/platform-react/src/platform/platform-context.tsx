import { createContext, useContext, type PropsWithChildren } from "react";
import type { Platform } from "@ptl/platform-core";

const PlatformContext = createContext<Platform | undefined>(undefined);

/** Provides one isolated platform instance to a React subtree. */
export const PlatformProvider = ({
  platform,
  children,
}: PropsWithChildren<{ readonly platform: Platform }>) => (
  <PlatformContext value={platform}>{children}</PlatformContext>
);

/** Returns the platform instance bound to the current React tree. */
export const usePlatform = (): Platform => {
  const platform = useContext(PlatformContext);
  if (!platform) {
    throw new Error("usePlatform must be used inside PlatformProvider");
  }
  return platform;
};
