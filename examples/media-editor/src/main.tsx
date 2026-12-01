import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@timeline/ui/styles.css";

import "./index.css";
import { App } from "./app.tsx";

const root = document.querySelector("#root");
if (root === null) throw new Error("The page has no root.");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
