import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import "./index.css";
import { AppProviders } from "@/app/providers/AppProviders";
import { router } from "@/app/router/router";
import { applyThemeToDocument, useUIStore } from "@/stores/ui-store";

applyThemeToDocument(useUIStore.getState().theme);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
