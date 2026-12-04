import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { Shell } from "./components/layout/Shell";
import { usePlatformStore } from "./core/store/platformStore";
import { CerebellumPage } from "./modules/cerebellum/CerebellumPage";
import { CortexPage } from "./modules/cortex/CortexPage";
import { HippocampusPage } from "./modules/hippocampus/HippocampusPage";
import { PrefrontalPage } from "./modules/prefrontal/PrefrontalPage";
import { ThalamusPage } from "./modules/thalamus/ThalamusPage";

export function App() {
  const hydrate = usePlatformStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <BrowserRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Navigate to="/cortex" replace />} />
          <Route path="/cortex" element={<CortexPage />} />
          <Route path="/thalamus" element={<ThalamusPage />} />
          <Route path="/hippocampus" element={<HippocampusPage />} />
          <Route path="/cerebellum" element={<CerebellumPage />} />
          <Route path="/prefrontal" element={<PrefrontalPage />} />
          <Route path="*" element={<Navigate to="/cortex" replace />} />
        </Routes>
      </Shell>
    </BrowserRouter>
  );
}
