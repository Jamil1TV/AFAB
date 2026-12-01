"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Panel,
  useEdges,
  useNodes,
  useReactFlow,
  useViewport,
  useViewportStore,
  type Edge,
  type Node,
} from "@xyflow/react";
import {
  CheckCircle2,
  ChevronDown,
  Compass,
  Maximize2,
  Minimize2,
  XCircle,
} from "lucide-react";
import type { FinancialNodeRenderData } from "./FinancialStudioNode";
import {
  STUDIO_CATEGORY_STYLES,
  resolveStudioNodeTitle,
} from "./studio-theme";

interface StudioNavigatorMapProps {
  isArabic: boolean;
  runningSimulation?: boolean;
  onSelectNode?: (nodeId: string) => void;
}

const DEFAULT_NODE_W = 292;
const DEFAULT_NODE_H = 195;

function statusDotColor(status: FinancialNodeRenderData["status"]): string {
  switch (status) {
    case "succeeded":
      return "#10b981";
    case "failed":
      return "#f43f5e";
    case "warning":
      return "#f59e0b";
    case "running":
      return "#E5A93D";
    default:
      return "#64748b";
  }
}

export function StudioNavigatorMap({
  isArabic,
  runningSimulation = false,
  onSelectNode,
}: StudioNavigatorMapProps) {
  const nodes = useNodes<Node<FinancialNodeRenderData>>();
  const edges = useEdges<Edge>();
  const viewport = useViewport();
  const containerW = useViewportStore((s) => s.width);
  const containerH = useViewportStore((s) => s.height);
  const rf = useReactFlow();

  const [collapsed, setCollapsed] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingMapRef = useRef(false);

  // Normalized geometry for every node in world canvas coordinates
  const nodeBoxes = useMemo(() => {
    return nodes.map((n) => {
      const w = n.measured?.width ?? n.width ?? DEFAULT_NODE_W;
      const h = n.measured?.height ?? n.height ?? DEFAULT_NODE_H;
      const d = n.data;
      const cat = d?.descriptor?.category ?? "CALCULATION";
      const style = STUDIO_CATEGORY_STYLES[cat];
      const title =
        resolveStudioNodeTitle(d?.studioNode, d?.descriptor, isArabic) || n.id;

      return {
        id: n.id,
        x: n.position.x,
        y: n.position.y,
        w,
        h,
        selected: Boolean(n.selected),
        disabled: Boolean(d?.studioNode?.disabled),
        status: d?.status ?? "idle",
        accentHex: style?.accentHex ?? "#E5A93D",
        categoryTag: isArabic ? style?.labelAr : style?.labelEn,
        title,
      };
    });
  }, [nodes, isArabic]);

  const boxById = useMemo(() => {
    const map = new Map<string, (typeof nodeBoxes)[number]>();
    for (const b of nodeBoxes) map.set(b.id, b);
    return map;
  }, [nodeBoxes]);

  // Camera viewport in world coordinates
  const camRect = useMemo(() => {
    const z = Math.max(viewport.zoom || 1, 0.1);
    const w = (containerW || 900) / z;
    const h = (containerH || 540) / z;
    return {
      x: -viewport.x / z,
      y: -viewport.y / z,
      w,
      h,
      zoomPct: Math.round(z * 100),
    };
  }, [viewport.x, viewport.y, viewport.zoom, containerW, containerH]);

  // World SVG viewBox framing all nodes cleanly + keeping active viewport visible
  const worldBounds = useMemo(() => {
    let minX = camRect.x;
    let minY = camRect.y;
    let maxX = camRect.x + camRect.w;
    let maxY = camRect.y + camRect.h;

    if (nodeBoxes.length > 0) {
      let nMinX = Infinity;
      let nMinY = Infinity;
      let nMaxX = -Infinity;
      let nMaxY = -Infinity;
      for (const b of nodeBoxes) {
        if (b.x < nMinX) nMinX = b.x;
        if (b.y < nMinY) nMinY = b.y;
        if (b.x + b.w > nMaxX) nMaxX = b.x + b.w;
        if (b.y + b.h > nMaxY) nMaxY = b.y + b.h;
      }
      const span = Math.max(nMaxX - nMinX, nMaxY - nMinY, 400);
      const pad = Math.max(220, Math.min(520, span * 0.25));
      minX = Math.min(minX, nMinX - pad);
      minY = Math.min(minY, nMinY - pad);
      maxX = Math.max(maxX, nMaxX + pad);
      maxY = Math.max(maxY, nMaxY + pad);
    }

    const width = Math.max(400, maxX - minX);
    const height = Math.max(240, maxY - minY);
    return { x: minX, y: minY, w: width, h: height };
  }, [nodeBoxes, camRect]);

  const wirePaths = useMemo(() => {
    return edges
      .map((edge) => {
        const src = boxById.get(edge.source);
        const dst = boxById.get(edge.target);
        if (!src || !dst) return null;
        const sx = src.x + src.w;
        const sy = src.y + src.h * 0.56;
        const tx = dst.x;
        const ty = dst.y + dst.h * 0.44;
        const dx = Math.max(Math.abs(tx - sx) * 0.48, 80);
        const d = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
        const stroke =
          typeof edge.style?.stroke === "string"
            ? edge.style.stroke
            : src.accentHex;
        return {
          id: edge.id,
          d,
          stroke,
          selected: Boolean(edge.selected),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [edges, boxById]);

  const statusCounts = useMemo(() => {
    let ok = 0;
    let err = 0;
    for (const b of nodeBoxes) {
      if (b.status === "succeeded") ok++;
      if (b.status === "failed") err++;
    }
    return { ok, err };
  }, [nodeBoxes]);

  const hoveredNode = hoveredNodeId ? boxById.get(hoveredNodeId) ?? null : null;

  const panToClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      void rf.setCenter(pt.x, pt.y, {
        zoom: viewport.zoom || 1,
        duration: 0,
      });
    },
    [rf, viewport.zoom]
  );

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    draggingMapRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    panToClientPoint(e.clientX, e.clientY);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingMapRef.current) return;
    panToClientPoint(e.clientX, e.clientY);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingMapRef.current) return;
    draggingMapRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleFocusNode = (
    e: React.MouseEvent,
    b: (typeof nodeBoxes)[number]
  ) => {
    e.stopPropagation();
    onSelectNode?.(b.id);
    void rf.setCenter(b.x + b.w / 2, b.y + b.h / 2, {
      zoom: Math.max(viewport.zoom || 0.9, 0.9),
      duration: 260,
    });
  };

  if (collapsed) {
    return (
      <Panel
        position="bottom-right"
        style={{ margin: 14 }}
        className="hidden sm:block"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          dir={isArabic ? "rtl" : "ltr"}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-gray-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0b1120]/95 backdrop-blur-xl shadow-xl text-[11px] font-semibold text-gray-800 dark:text-slate-100 hover:border-[#E5A93D]/60 transition-colors"
        >
          <Compass className="w-3.5 h-3.5 text-[#E5A93D]" />
          <span>{isArabic ? "خريطة التدفق" : "Flow Radar"}</span>
          <span className="font-mono text-[10px] text-gray-500 dark:text-slate-400">
            {nodeBoxes.length}n · {camRect.zoomPct}%
          </span>
          <Minimize2 className="w-3 h-3 rotate-45 text-gray-400" />
        </button>
      </Panel>
    );
  }

  const strokeUnit = Math.max(2.5, Math.min(8, worldBounds.w * 0.0026));

  return (
    <Panel
      position="bottom-right"
      style={{ margin: 14 }}
      className="hidden sm:block"
    >
      <div
        data-studio-tour="radar"
        dir={isArabic ? "rtl" : "ltr"}
        className="relative w-[236px] lg:w-[260px] rounded-2xl border border-gray-200/90 dark:border-white/[0.14] bg-white/95 dark:bg-[#090f1f]/95 backdrop-blur-xl shadow-[0_14px_38px_rgba(0,0,0,0.45)] overflow-hidden select-none"
      >
        {/* Hover Node Preview Floating Strip */}
        {hoveredNode && (
          <div className="absolute top-8 start-2 end-2 z-20 pointer-events-none px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 bg-white/95 dark:bg-[#111a31]/95 shadow-lg flex items-center justify-between gap-2 text-[10.5px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: hoveredNode.accentHex }}
              />
              <span className="font-semibold text-gray-900 dark:text-slate-100 truncate">
                {hoveredNode.title}
              </span>
            </div>
            <span className="text-[9.5px] font-mono text-[#E5A93D] shrink-0">
              {isArabic ? "انقر للتركيز" : "Click to focus"}
            </span>
          </div>
        )}

        {/* Header Bar */}
        <div className="h-7 px-2.5 border-b border-gray-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 bg-gray-50/80 dark:bg-white/[0.025]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Compass className="w-3.5 h-3.5 text-[#E5A93D] shrink-0" />
            <span className="text-[10.5px] font-bold tracking-tight text-gray-800 dark:text-slate-100 truncate">
              {isArabic ? "خريطة التدفق" : "Flow Radar"}
            </span>
            <span className="px-1.5 py-[1px] rounded bg-gray-200/70 dark:bg-white/[0.07] text-[9.5px] font-mono text-gray-600 dark:text-slate-300 shrink-0">
              {nodeBoxes.length}n · {wirePaths.length}e
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="px-1.5 py-[1px] rounded text-[9.5px] font-mono font-semibold text-[#b77c15] dark:text-[#E5A93D] bg-[#E5A93D]/12">
              {camRect.zoomPct}%
            </span>
            <button
              type="button"
              onClick={() =>
                void rf.fitView({ padding: 0.22, maxZoom: 1, duration: 240 })
              }
              title={isArabic ? "ملاءمة جميع العقد" : "Fit all nodes"}
              className="p-1 rounded hover:bg-gray-200/70 dark:hover:bg-white/10 text-gray-500 dark:text-slate-300"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title={isArabic ? "تصغير الخريطة" : "Minimize map"}
              className="p-1 rounded hover:bg-gray-200/70 dark:hover:bg-white/10 text-gray-500 dark:text-slate-300"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Interactive Radar Viewport */}
        <div
          dir="ltr"
          className="relative h-[134px] w-full bg-slate-100/90 dark:bg-[#0c1427]"
        >
          <svg
            ref={svgRef}
            viewBox={`${worldBounds.x} ${worldBounds.y} ${worldBounds.w} ${worldBounds.h}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            className="w-full h-full cursor-crosshair block"
          >
            <defs>
              <pattern
                id="afab-radar-grid"
                width={Math.max(120, worldBounds.w / 10)}
                height={Math.max(120, worldBounds.w / 10)}
                patternUnits="userSpaceOnUse"
              >
                <circle
                  cx={Math.max(60, worldBounds.w / 20)}
                  cy={Math.max(60, worldBounds.w / 20)}
                  r={Math.max(3.5, strokeUnit * 0.9)}
                  fill="rgba(148, 163, 184, 0.25)"
                />
              </pattern>

              {/* Dim area strictly outside active camera viewport */}
              <mask id="afab-radar-viewport-mask">
                <rect
                  x={worldBounds.x - worldBounds.w}
                  y={worldBounds.y - worldBounds.h}
                  width={worldBounds.w * 3}
                  height={worldBounds.h * 3}
                  fill="white"
                />
                <rect
                  x={camRect.x}
                  y={camRect.y}
                  width={camRect.w}
                  height={camRect.h}
                  rx={strokeUnit * 3}
                  fill="black"
                />
              </mask>
            </defs>

            {/* Subtle Radar Dot Matrix */}
            <rect
              x={worldBounds.x}
              y={worldBounds.y}
              width={worldBounds.w}
              height={worldBounds.h}
              fill="url(#afab-radar-grid)"
            />

            {/* Real Bezier Wires Connecting Flow Graph */}
            {wirePaths.map((wire) => (
              <path
                key={wire.id}
                d={wire.d}
                fill="none"
                stroke={wire.selected ? "#E5A93D" : wire.stroke}
                strokeWidth={strokeUnit * (wire.selected ? 2.4 : 1.7)}
                strokeOpacity={0.85}
                strokeDasharray={
                  runningSimulation
                    ? `${strokeUnit * 5} ${strokeUnit * 3}`
                    : undefined
                }
                strokeLinecap="round"
              />
            ))}

            {/* Rich Mini Node Cards (Not Flat Squares!) */}
            {nodeBoxes.map((b) => {
              const dotCol = statusDotColor(b.status);
              const headerH = Math.min(36, Math.max(24, b.h * 0.22));
              const nodeFont = Math.max(24, Math.min(32, b.w * 0.11));
              const maxChars = Math.max(8, Math.floor((b.w - 36) / (nodeFont * 0.56)));
              const shortName =
                b.title.length > maxChars
                  ? `${b.title.slice(0, maxChars - 1)}…`
                  : b.title;
              const safeClipId = `afab-radar-clip-${b.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
              return (
                <g
                  key={b.id}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseEnter={() => setHoveredNodeId(b.id)}
                  onMouseLeave={() =>
                    setHoveredNodeId((prev) => (prev === b.id ? null : prev))
                  }
                  onClick={(e) => handleFocusNode(e, b)}
                  className="cursor-pointer"
                >
                  <defs>
                    <clipPath id={safeClipId}>
                      <rect x={b.x + 8} y={b.y} width={Math.max(20, b.w - 16)} height={b.h} rx={16} />
                    </clipPath>
                  </defs>

                  {/* Card Shell */}
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    rx={18}
                    fill="#111a30"
                    fillOpacity={b.disabled ? 0.48 : 0.94}
                    stroke={
                      b.selected
                        ? "#E5A93D"
                        : b.status === "failed"
                        ? "#f43f5e"
                        : b.accentHex
                    }
                    strokeWidth={
                      b.selected ? strokeUnit * 2.5 : strokeUnit * 1.45
                    }
                  />

                  {/* Top Category Accent Band */}
                  <rect
                    x={b.x + strokeUnit}
                    y={b.y + strokeUnit}
                    width={Math.max(10, b.w - strokeUnit * 2)}
                    height={headerH}
                    rx={12}
                    fill={b.accentHex}
                    fillOpacity={0.28}
                  />

                  {/* Status Beacon Dot */}
                  <circle
                    cx={b.x + b.w - strokeUnit * 5.5}
                    cy={b.y + headerH * 0.55 + strokeUnit}
                    r={Math.max(7, strokeUnit * 2.1)}
                    fill={dotCol}
                  />

                  {/* Mini Category Indicator Bar Inside Header */}
                  <rect
                    x={b.x + strokeUnit * 4}
                    y={b.y + headerH * 0.35 + strokeUnit}
                    width={Math.max(26, b.w * 0.28)}
                    height={Math.max(7, headerH * 0.32)}
                    rx={4}
                    fill={b.accentHex}
                    fillOpacity={0.88}
                  />

                  {/* Port Anchors */}
                  <circle
                    cx={b.x}
                    cy={b.y + b.h * 0.44}
                    r={Math.max(5.5, strokeUnit * 1.5)}
                    fill={b.accentHex}
                  />
                  <circle
                    cx={b.x + b.w}
                    cy={b.y + b.h * 0.56}
                    r={Math.max(5.5, strokeUnit * 1.5)}
                    fill={b.accentHex}
                  />

                  {/* Clipped Crisp Node Title */}
                  <text
                    x={b.x + b.w * 0.07}
                    y={b.y + b.h * 0.64}
                    fill="#e2e8f0"
                    fontSize={nodeFont}
                    fontWeight="700"
                    clipPath={`url(#${safeClipId})`}
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                  >
                    {shortName}
                  </text>
                </g>
              );
            })}

            {/* Out-of-viewport Shaded Overlay */}
            <rect
              x={worldBounds.x - worldBounds.w}
              y={worldBounds.y - worldBounds.h}
              width={worldBounds.w * 3}
              height={worldBounds.h * 3}
              fill="rgba(3, 6, 14, 0.52)"
              mask="url(#afab-radar-viewport-mask)"
              pointerEvents="none"
            />

            {/* Active Camera Viewport Gold Frame */}
            <rect
              x={camRect.x}
              y={camRect.y}
              width={camRect.w}
              height={camRect.h}
              rx={strokeUnit * 3}
              fill="rgba(229, 169, 61, 0.04)"
              stroke="#E5A93D"
              strokeWidth={strokeUnit * 1.5}
              strokeOpacity={0.92}
              pointerEvents="none"
            />
          </svg>
        </div>

        {/* Status Footer Bar */}
        <div className="px-2.5 py-1 border-t border-gray-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[9.5px] text-gray-500 dark:text-slate-400 bg-gray-50/70 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2 min-w-0">
            {statusCounts.ok > 0 && (
              <span className="inline-flex items-center gap-0.5 text-emerald-500 font-semibold">
                <CheckCircle2 className="w-2.5 h-2.5" />
                {statusCounts.ok}
              </span>
            )}
            {statusCounts.err > 0 && (
              <span className="inline-flex items-center gap-0.5 text-rose-500 font-semibold">
                <XCircle className="w-2.5 h-2.5" />
                {statusCounts.err}
              </span>
            )}
            {statusCounts.ok === 0 && statusCounts.err === 0 && (
              <span className="truncate">
                {isArabic
                  ? "انقر عقدة أو اسحب"
                  : "Click node or drag map"}
              </span>
            )}
          </div>
          <span className="font-mono text-[9px] text-gray-400 shrink-0">
            {isArabic ? "تفاعلي" : "LIVE RADAR"}
          </span>
        </div>
      </div>
    </Panel>
  );
}
