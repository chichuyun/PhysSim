import "@tokens/physsim.tokens.v0.1.css";
import "katex/dist/katex.min.css";
import "./styles/fonts.generated.css";
import "./styles/base.css";
import "./styles/views.css";
import { mount } from "svelte";
import App from "./App.svelte";

const target = document.getElementById("app");
if (!target) throw new Error("missing #app mount point");

mount(App, { target });
