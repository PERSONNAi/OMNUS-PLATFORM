import { get, set } from "idb-keyval";
import { create } from "zustand";
import { SINGLETON_KINDS, type ArtifactKind, type ArtifactOf, type ImportedArtifact } from "../importers/types";

export type ThemeMode = "dark" | "light";

const STORAGE_KEY = "omnus-platform:v0.1";

interface PersistedState {
  artifacts: ImportedArtifact[];
  theme: ThemeMode;
  checklist: Record<string, boolean>;
  checklistNotes: Record<string, string>;
}

export interface PlatformState extends PersistedState {
  hydrated: boolean;
  drawerOpen: boolean;
  hydrate: () => Promise<void>;
  setDrawerOpen: (open: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  addArtifact: (artifact: ImportedArtifact) => void;
  removeArtifact: (id: string) => void;
  clearArtifacts: () => void;
  toggleChecklist: (id: string) => void;
  setChecklistNote: (id: string, note: string) => void;
}

function applyThemeToDocument(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function persist(state: PersistedState) {
  void set(STORAGE_KEY, state).catch(() => {
    // Em ambientes sem IndexedDB (ex.: navegação restrita), mantém estado em memória.
  });
}

export const usePlatformStore = create<PlatformState>((setState, getState) => ({
  artifacts: [],
  theme: "dark",
  checklist: {},
  checklistNotes: {},
  hydrated: false,
  drawerOpen: false,

  hydrate: async () => {
    try {
      const saved = await get<Partial<PersistedState>>(STORAGE_KEY);
      if (saved) {
        const theme: ThemeMode = saved.theme === "light" ? "light" : "dark";
        applyThemeToDocument(theme);
        setState({
          artifacts: Array.isArray(saved.artifacts) ? saved.artifacts : [],
          theme,
          checklist: saved.checklist ?? {},
          checklistNotes: saved.checklistNotes ?? {},
          hydrated: true,
        });
        return;
      }
    } catch {
      // Ignora erro de leitura inicial.
    }
    applyThemeToDocument(getState().theme);
    setState({ hydrated: true });
  },

  setDrawerOpen: (open) => setState({ drawerOpen: open }),

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    setState({ theme });
    const s = getState();
    persist({ artifacts: s.artifacts, theme, checklist: s.checklist, checklistNotes: s.checklistNotes });
  },

  toggleTheme: () => {
    const next: ThemeMode = getState().theme === "dark" ? "light" : "dark";
    getState().setTheme(next);
  },

  addArtifact: (artifact) => {
    const current = getState().artifacts;
    const filtered = SINGLETON_KINDS.includes(artifact.kind)
      ? current.filter((a) => a.kind !== artifact.kind)
      : current;
    const artifacts = [...filtered, artifact];
    setState({ artifacts });
    const s = getState();
    persist({ artifacts, theme: s.theme, checklist: s.checklist, checklistNotes: s.checklistNotes });
  },

  removeArtifact: (id) => {
    const artifacts = getState().artifacts.filter((a) => a.id !== id);
    setState({ artifacts });
    const s = getState();
    persist({ artifacts, theme: s.theme, checklist: s.checklist, checklistNotes: s.checklistNotes });
  },

  clearArtifacts: () => {
    setState({ artifacts: [] });
    const s = getState();
    persist({ artifacts: [], theme: s.theme, checklist: s.checklist, checklistNotes: s.checklistNotes });
  },

  toggleChecklist: (id) => {
    const checklist = { ...getState().checklist, [id]: !getState().checklist[id] };
    setState({ checklist });
    const s = getState();
    persist({ artifacts: s.artifacts, theme: s.theme, checklist, checklistNotes: s.checklistNotes });
  },

  setChecklistNote: (id, note) => {
    const checklistNotes = { ...getState().checklistNotes, [id]: note };
    setState({ checklistNotes });
    const s = getState();
    persist({ artifacts: s.artifacts, theme: s.theme, checklist: s.checklist, checklistNotes });
  },
}));

export function getLatestArtifact<K extends ArtifactKind>(
  artifacts: ImportedArtifact[],
  kind: K,
): ArtifactOf<K> | undefined {
  for (let i = artifacts.length - 1; i >= 0; i--) {
    const item = artifacts[i];
    if (item && item.kind === kind) return item as ArtifactOf<K>;
  }
  return undefined;
}
