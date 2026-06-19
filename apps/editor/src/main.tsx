import React from "react";
import ReactDOM from "react-dom/client";
import { HotkeysProvider, PlatformProvider } from "@ptl/platform-react";
import { App } from "@/components/app/app";
import { createEditorPlatform } from "@/platform/create-editor-platform";
import "@/index.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Editor root element was not found.");
}

const platform = await createEditorPlatform();

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <PlatformProvider platform={platform}>
      <HotkeysProvider>
        <App />
      </HotkeysProvider>
    </PlatformProvider>
  </React.StrictMode>,
);
