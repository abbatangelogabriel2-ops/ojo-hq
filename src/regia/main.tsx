import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../shared/ui.css";
import "../shared/fx";
import { registerSW } from "../shared/kit";
import App from "./App";

// Se qualcosa si rompe, la pagina lo dice (con il motivo) invece di restare vuota.
class Guardia extends Component<{ children: ReactNode }, { err: string }> {
  state = { err: "" };
  static getDerivedStateFromError(e: unknown) { return { err: String((e as any)?.message ?? e).slice(0, 200) }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="login">
        <p>REGIA non si è aperta su questo telefono.</p>
        <p className="small mute">{this.state.err}</p>
        <button className="btn mt" onClick={() => location.reload()}>Riprova</button>
      </div>
    );
  }
}
registerSW("./sw.js");
createRoot(document.getElementById("root")!).render(<Guardia><App /></Guardia>);
