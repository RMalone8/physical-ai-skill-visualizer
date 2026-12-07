export type ClusterKey = "entry" | "data" | "training" | "eval" | "serving" | "hardware";

export const CLUSTER_CENTERS: Record<ClusterKey, { x: number; y: number; label: string }> = {
  entry: { x: 120, y: 110, label: "entry points" },
  data: { x: 310, y: 330, label: "data & contract" },
  training: { x: 610, y: 160, label: "fine-tuning" },
  eval: { x: 400, y: 500, label: "evaluation" },
  serving: { x: 800, y: 380, label: "serving" },
  hardware: { x: 800, y: 120, label: "hardware" }
};

export function clusterForStage(stage: string, key: string): ClusterKey {
  if (key.includes("platform")) return "entry";
  if (key.includes("deploy-model")) return "hardware";
  switch (stage) {
    case "Curate":
    case "Select":
    case "Ingest":
    case "Augment":
    case "Label":
      return "data";
    case "Fine-Tune":
      return "training";
    case "Optimize":
      return "hardware";
    case "Evaluate":
      return "eval";
    case "Deploy":
    case "Infer":
    case "Post-Process":
    case "Deliver":
      return "serving";
    case "Monitor":
      return key.includes("jetson") ? "hardware" : "serving";
    default:
      return "entry";
  }
}

function hash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Compact clumps: each cluster's skills sit on a small ring around its
 * centre, with deterministic jitter so the result reads as a scatter.
 */
export function clusterPositions(items: { id: string; cluster: ClusterKey }[]): Map<string, { x: number; y: number }> {
  const groups = new Map<ClusterKey, string[]>();
  for (const item of items) {
    const list = groups.get(item.cluster) ?? [];
    list.push(item.id);
    groups.set(item.cluster, list);
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const [cluster, ids] of groups) {
    const center = CLUSTER_CENTERS[cluster];
    const radius = ids.length === 1 ? 0 : Math.min(64, 26 + ids.length * 9);
    ids.forEach((id, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / ids.length;
      const jitterX = (hash(id) % 9) - 4;
      const jitterY = (Math.floor(hash(id) / 9) % 9) - 4;
      positions.set(id, {
        x: Math.round(center.x + Math.cos(angle) * radius + jitterX),
        y: Math.round(center.y + Math.sin(angle) * radius + jitterY)
      });
    });
  }
  return positions;
}
