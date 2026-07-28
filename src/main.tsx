import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import InstallerQuoteApp from "./InstallerQuoteApp";
import type { Locale } from "./lib/i18n";
import "./styles.css";

function Demo() {
  const initialLocale: Locale = new URLSearchParams(window.location.search).get(
    "lang"
  ) === "bg"
    ? "bg"
    : "en";
  return (
    <InstallerQuoteApp
      locale={initialLocale}
      userEmail="prospect@demosolar.example"
      userName="Demo User"
    />
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
