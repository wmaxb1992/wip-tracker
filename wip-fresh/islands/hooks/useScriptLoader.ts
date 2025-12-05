import { useEffect, useState } from "preact/hooks";

declare global {
  interface Window {
    // deno-lint-ignore no-explicit-any
    Tabulator: any;
    // deno-lint-ignore no-explicit-any
    jspdf: any;
  }
}

export const loadScript = (src: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    // Check if already loaded
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = reject;
    document.head.appendChild(script);
  });
};

export const loadStylesheet = (href: string): void => {
  if (!document.querySelector(`link[href*="${href}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }
};

export function useScriptLoader() {
  const [scriptsLoaded, setScriptsLoaded] = useState(false);

  useEffect(() => {
    const loadAll = async () => {
      // Load Font Awesome
      loadStylesheet("https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css");
      
      // Only load table scripts on desktop
      if (window.innerWidth >= 768) {
        // Load Tabulator CSS
        loadStylesheet("https://unpkg.com/tabulator-tables@5.5.0/dist/css/tabulator.min.css");

        // Load Tabulator JS
        if (!window.Tabulator) {
          await loadScript("https://unpkg.com/tabulator-tables@5.5.0/dist/js/tabulator.min.js");
        }

        // Load jsPDF
        if (!window.jspdf) {
          await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
          await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.1/jspdf.plugin.autotable.min.js");
        }
      }
      
      setScriptsLoaded(true);
    };

    loadAll();
  }, []);

  return scriptsLoaded;
}

