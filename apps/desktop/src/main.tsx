import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./one.css";
import { installDevShim } from "./devshim";

if (import.meta.env.DEV && !("nova" in window)) installDevShim();

createRoot(document.getElementById("root")!).render(<App />);
