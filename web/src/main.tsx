// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** The page's entry: the app drawn into #root. */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
