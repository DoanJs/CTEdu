import {installMonitor} from "./shared/performance/monitor";
import {RouteMonitor} from "./shared/performance/RouteMonitor";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./features/auth/AuthProvider";
import { ConfirmProvider } from "./shared/components/ConfirmDialog";
import { OperationFeedback } from "./shared/components/OperationFeedback";
import { App } from "./app/App";
import "./shared/styles/global.css";
import "./shared/styles/ctedu.css";

installMonitor();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <ConfirmProvider>
          <RouteMonitor />
          <App />
          <OperationFeedback />
        </ConfirmProvider>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);
import "./shared/styles/phase02.css";

import "./shared/styles/phase03.css";
