import { useMemo } from "react";
import { MOCK_EDGES, MOCK_NODES, MOCK_NODE_BY_ID, MOCK_CLUSTER_OF } from "../mock/scenario";
import { CLUSTER_CENTERS, clusterPositions } from "../lib/clusters";

const WIDTH = 900;
const HEIGHT = 600;

export interface WebState {
  loaded: string[];
  current: string | null;
  traversed: string[];
  considering: string[];
}

export default function MockWeb({ state }: { state: WebState }) {
  const { positions, clusterLabels } = useMemo(() => {
    const positions = clusterPositions(
      MOCK_NODES.map((node) => ({ id: node.id, cluster: MOCK_CLUSTER_OF[node.id] ?? "data" }))
    );

    const bounds = new Map<string, { sumX: number; minY: number; count: number }>();
    for (const node of MOCK_NODES) {
      const pos = positions.get(node.id);
      if (!pos) continue;
      const cluster = MOCK_CLUSTER_OF[node.id] ?? "data";
      const current = bounds.get(cluster) ?? { sumX: 0, minY: Number.POSITIVE_INFINITY, count: 0 };
      bounds.set(cluster, {
        sumX: current.sumX + pos.x,
        minY: Math.min(current.minY, pos.y),
        count: current.count + 1
      });
    }
    const labels = [...bounds.entries()].map(([cluster, b]) => ({
      key: cluster,
      label: CLUSTER_CENTERS[cluster as keyof typeof CLUSTER_CENTERS].label,
      x: b.sumX / b.count,
      y: b.minY - 62
    }));

    return { positions, clusterLabels: labels };
  }, []);

  const current = state.current ? MOCK_NODE_BY_ID.get(state.current) : null;
  const loaded = new Set(state.loaded);
  const traversed = new Set(state.traversed);
  const considering = new Set(state.considering);

  return (
    <div className="mock-web">
      <div className="web-status">
        {current ? (
          <>
            <span className="web-now">now at</span>
            <strong>{current.label}</strong>
            <span className="web-note">{current.note}</span>
          </>
        ) : (
          <span className="web-note">starting the walk…</span>
        )}
        <span className="web-decided">▸ cluster entry · {loaded.size} skills decided</span>
      </div>

      <svg
        className="web-svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Skill web walkthrough: ${loaded.size} skills decided, currently at ${current?.label ?? "start"}`}
      >
        <defs>
          <marker id="web-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--red)" />
          </marker>
        </defs>

        {clusterLabels.map((label) => (
          <text className="web-cluster" key={label.key} x={label.x} y={label.y} textAnchor="middle">
            {label.label}
          </text>
        ))}

        {MOCK_EDGES.map((edge) => {
          const a = positions.get(edge.from);
          const b = positions.get(edge.to);
          if (!a || !b) return null;
          const cls = traversed.has(edge.id)
            ? "web-edge traversed"
            : considering.has(edge.id)
              ? "web-edge considering"
              : "web-edge";
          return (
            <line
              key={edge.id}
              className={cls}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              markerEnd={traversed.has(edge.id) ? "url(#web-arrow)" : undefined}
            />
          );
        })}

        {MOCK_NODES.map((node, index) => {
          const pos = positions.get(node.id);
          if (!pos) return null;
          const isCurrent = node.id === state.current;
          const isLoaded = loaded.has(node.id);
          const cls = ["web-node", node.owner, isLoaded ? "loaded" : "idle", isCurrent ? "current" : ""].join(" ");
          const above = index % 2 === 1;
          return (
            <g key={node.id} className={cls} transform={`translate(${pos.x} ${pos.y})`}>
              <title>{`${node.label}: ${node.note}`}</title>
              <circle className="web-halo" r={21} />
              <circle className="web-bubble" r={13} />
              {isCurrent && <circle className="web-pulse" r={19} />}
              {node.entry && <text className="web-entry-mark" x={16} y={-12}>▸</text>}
              <text className="web-label" y={above ? -22 : 31} textAnchor="middle">
                {node.label.length > 20 ? node.label.slice(0, 18) + "…" : node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
