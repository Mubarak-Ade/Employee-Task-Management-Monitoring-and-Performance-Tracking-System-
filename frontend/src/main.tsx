import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="grid min-h-screen place-items-center bg-slate-950 text-slate-100">
      <h1 className="text-2xl font-semibold">
        Employee Task Management System
      </h1>
    </main>
  </StrictMode>,
);
