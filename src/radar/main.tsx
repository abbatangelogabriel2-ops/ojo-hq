import { createRoot } from "react-dom/client";
import "../shared/ui.css";
import "../shared/fx";
import { registerSW } from "../shared/kit";
import App from "./App";
registerSW("./sw.js");
createRoot(document.getElementById("root")!).render(<App />);
