import { InstallProvider } from "@/components/install-app-dialog";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<InstallProvider><App /></InstallProvider>);

if (window.isSecureContext && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(error => {
    console.error("Pastry Pro: service worker registration failed", error);
  });
}
