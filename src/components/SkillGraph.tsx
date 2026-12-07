import { useMemo } from "react";
import type { PlanStep, SkillLink } from "../../shared/types";
import { CLUSTER_CENTERS, clusterForStage, clusterPositions, type ClusterKey } from "../lib/clusters";

const WIDTH = 900;
const HEIGHT = 600;

interface Node {
  key: string;
  label: string;
  owner: string;
  layer: string;
  stage: string;
  missing: boolean;
  firstStep: string;
}

function shortLabel(label: string): string {
  return label.length > 20 ? label.slice(0, 18).trimEnd() + "…" : label;
}

export default function SkillGraph({
  steps,
  links,
  selected,
  onSelect
}: {
  steps: PlanStep[];
  links: SkillLink[];
  selected: string | null;
  onSelect: (stepId: string) => void;
}) {
  const { nodes, planEdges } = useMemo(() => {
    const byKey = new Map<string, Node>();
    const stepKey = new Map<string, string>();

    for (const step of steps) {
      const key = step.skillId
        ? step.skillId
        : step.proposed
          ? "missing:" + step.proposed.id
          : "step:" + step.id;
      stepKey.set(step.id, key);
      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          label: step.missing ? step.proposed?.name ?? "Missing skill" : step.skillName ?? step.skillId ?? step.title,
          owner: step.missing ? "missing" : step.owner ?? "redhat",
          layer: step.layer ?? "Other",
          stage: step.stage ?? "",
          missing: Boolean(step.missing),
          firstStep: step.id
        });
      }
    }

    const edges: { from: string; to: string }[] = [];
    for (let i = 0; i < steps.length - 1; i++) {
      const a = stepKey.get(steps[i].id);
      const b = stepKey.get(steps[i + 1].id);
      if (a && b && a !== b) edges.push({ from: a, to: b });
    }

    return { nodes: [...byKey.values()], planEdges: edges };
  }, [steps]);

  const { positions, entryKeys, clusterLabels } = useMemo(() => {
    const items = nodes.map((node) => ({ id: node.key, cluster: clusterForStage(node.stage, node.key) }));
    const positions = clusterPositions(items);

    const entryKeys = new Set<string>();
    const seen = new Set<ClusterKey>();
    for (const item of items) {
      if (!seen.has(item.cluster)) {
        seen.add(item.cluster);
        entryKeys.add(item.id);
      }
    }

    const bounds = new Map<string, { sumX: number; minY: number; count: number }>();
    for (const node of nodes) {
      const pos = positions.get(node.key);
      if (!pos) continue;
      const cluster = clusterForStage(node.stage, node.key);
      const current = bounds.get(cluster) ?? { sumX: 0, minY: Number.POSITIVE_INFINITY, count: 0 };
      bounds.set(cluster, {
        sumX: current.sumX + pos.x,
        minY: Math.min(current.minY, pos.y),
        count: current.count + 1
      });
    }
    const clusterLabels = [...bounds.entries()].map(([cluster, b]) => ({
      key: cluster,
      label: CLUSTER_CENTERS[cluster as ClusterKey].label,
      x: b.sumX / b.count,
      y: b.minY - 62
    }));

    return { positions, entryKeys, clusterLabels };
  }, [nodes]);

  const selectedKey = useMemo(() => {
    const step = steps.find((s) => s.id === selected);
    if (!step) return null;
    return step.skillId ? step.skillId : step.proposed ? "missing:" + step.proposed.id : null;
  }, [steps, selected]);

  const planPairs = new Set(planEdges.map((e) => `${e.from}->${e.to}`));

  return (
    <svg
      className="skill-graph"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Skill web with ${nodes.length} skills, clustered by references`}
    >
      <defs>
        <marker id="ref-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--line-strong)" />
        </marker>
      </defs>

      {clusterLabels.map((label) => (
        <text className="g-cluster" key={label.key} x={label.x} y={label.y} textAnchor="middle">
          {label.label}
        </text>
      ))}

      {links.map((link, i) => {
        if (planPairs.has(`${link.from}->${link.to}`) || planPairs.has(`${link.to}->${link.from}`)) return null;
        const a = positions.get(link.from);
        const b = positions.get(link.to);
        if (!a || !b) return null;
        return (
          <line
            key={`ref-${i}`}
            className="g-ref-edge"
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            markerEnd="url(#ref-arrow)"
          />
        );
      })}

      {planEdges.map((edge, i) => {
        const a = positions.get(edge.from);
        const b = positions.get(edge.to);
        if (!a || !b) return null;
        const active = edge.from === selectedKey || edge.to === selectedKey;
        return (
          <line
            key={`plan-${i}`}
            className={"g-edge" + (active ? " active" : "")}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
          />
        );
      })}

      {nodes.map((node, index) => {
        const pos = positions.get(node.key);
        if (!pos) return null;
        const active = node.key === selectedKey;
        const above = index % 2 === 1;
        const isEntry = entryKeys.has(node.key);
        return (
          <g
            key={node.key}
            className={`g-node ${node.owner}${active ? " active" : ""}${isEntry ? " entry" : ""}`}
            transform={`translate(${pos.x} ${pos.y})`}
            onClick={() => onSelect(node.firstStep)}
            tabIndex={0}
            role="button"
            aria-label={`${node.label}, ${node.missing ? "missing skill" : node.owner}`}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(node.firstStep);
              }
            }}
          >
            <title>{node.label}</title>
            <circle className="g-halo" r={19} />
            <circle className="g-bubble" r={13} />
            {node.missing && <text className="g-plus" y={4} textAnchor="middle">+</text>}
            {isEntry && <text className="g-entry-mark" x={15} y={-11}>▸</text>}
            <text className="g-label" y={above ? -22 : 30} textAnchor="middle">
              {shortLabel(node.label)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
