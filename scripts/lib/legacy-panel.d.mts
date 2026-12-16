export interface LegacyState {
  hero: string;
  stage: number;
  have: Record<string, boolean>;
  extra: string[];
  inv: Record<string, number>;
}

export interface LegacyPanel {
  data: {
    H: Record<
      string,
      {
        name: string;
        souv: [string, string, string, string][];
        items: [string, string][];
        skills: string[];
        skillNote: string;
        exch: string[];
        aug: string;
      }
    >;
    PT: Record<string, string>;
    R: Record<string, [number] | [number, string[], number]>;
    TAG: Record<string, [string, string]>;
    TIER: Record<string, string>;
    HE: Record<string, [string, string]>;
    RN: Record<string, string>;
    PRE: [string[], string, number | null, string][];
    STEPS: [number, string, string][];
    B: [string, string, string[]][];
    FIN: string[];
  };
  html: string;
  cost(points: number): number;
  miss(name: string, inv: Record<string, number>): number;
  shop(name: string, inv: Record<string, number>): string[];
  applyInv(
    hero: string,
    inv: Record<string, number>,
    ops: ['add' | 'del', string][],
  ): Record<string, number>;
  todoHtml(state: LegacyState): string;
}

export function loadLegacyPanel(htmlPath: string): LegacyPanel;
