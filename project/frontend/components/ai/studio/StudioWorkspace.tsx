"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  type Connection,
  type Edge,
  type Node,
  type OnEdgesChange,
  type OnNodesChange,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type ELKType from "elkjs";
import {
  AlertTriangle,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FlaskConical,
  FolderOpen,
  GitCompare,
  HelpCircle,
  History,
  Layers,
  LayoutGrid,
  Loader2,
  Maximize2,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Redo2,
  Save,
  ShieldAlert,
  Sparkles,
  Target,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { ChartContainer } from "@/components/ui/chart-container";
import { chartTooltipStyle } from "@/lib/design-tokens";
import {
  DecisionStudioApi,
  type GraphValidationReport,
  type NodeCatalogResponse,
  type NodeTypeDescriptor,
  type StudioAiPatchOp,
  type StudioAiProposal,
  type StudioCompareResponse,
  type StudioDetail,
  type StudioEdge,
  type StudioGraphDocument,
  type StudioNode,
  type StudioNodeTrace,
  type StudioRun,
  type StudioSummary,
  type StudioVariant,
  type StudioVersion,
  STUDIO_SCHEMA_VERSION,
} from "@/lib/api/decision-studio";
import {
  FinancialStudioNode,
  type FinancialNodeRenderData,
} from "./FinancialStudioNode";
import { StudioLibrarySidebar } from "./StudioLibrarySidebar";
import { StudioInspectorAndAiPanel } from "./StudioInspectorAndAiPanel";
import { StudioNavigatorMap } from "./StudioNavigatorMap";
import { StudioResultsDrawer } from "./StudioResultsDrawer";
import {
  StudioGuidedTour,
  type StudioTourStep,
} from "./StudioGuidedTour";
import { StudioImportModal } from "./StudioImportModal";
import { StudioShareModal } from "./StudioShareModal";
import { StudioGoalSeekModal } from "./StudioGoalSeekModal";
import {
  PORT_TYPE_VISUALS,
  STUDIO_CATEGORY_STYLES,
  arePortsClientCompatible,
  computeNodeStatusesFromReport,
  remapCopiedSelection,
  wouldEdgeCreateCycle,
} from "./studio-theme";

export interface StudioWorkspaceProps {
  initialStudioId?: string | null;
  initialTemplateKey?: string | null;
  isArabic: boolean;
  onStudioActivated?: (studioId: string) => void;
  onAskCopilot?: (question: string) => void;
}

type SaveState = "saved" | "unsaved" | "saving" | "conflict" | "error";

const FAVORITES_STORAGE_KEY = "afab.decisionStudio.favorites.v1";
const TOUR_SEEN_STORAGE_KEY = "afab.decisionStudio.tourSeen.v1";

const NODE_TYPES = {
  financialNode: FinancialStudioNode,
};

function createEmptyGraph(name: string): StudioGraphDocument {
  return {
    schemaVersion: STUDIO_SCHEMA_VERSION,
    name,
    baseCurrency: "USD",
    timeHorizon: { unit: "MONTH", count: 6 },
    nodes: [],
    edges: [],
    groups: [],
    annotations: [],
    variants: [
      {
        id: "base",
        name: "Base Case",
        kind: "BASE",
        description: "Baseline edited model parameters",
        nodeParameterOverrides: {},
      },
    ],
    metadata: { createdFrom: "BLANK" },
  };
}

function buildEffectiveGraphForVariant(
  baseGraph: StudioGraphDocument,
  variantId: string | null
): StudioGraphDocument {
  if (!variantId || variantId === "base") return baseGraph;
  const variant = (baseGraph.variants || []).find((v) => v.id === variantId);
  if (!variant || !variant.nodeParameterOverrides) return baseGraph;
  return {
    ...baseGraph,
    nodes: baseGraph.nodes.map((node) => {
      const overrides = variant.nodeParameterOverrides[node.id];
      if (!overrides) return node;
      return {
        ...node,
        parameters: {
          ...(node.parameters || {}),
          ...overrides,
        },
      };
    }),
  };
}

function StudioWorkspaceInner({
  initialStudioId,
  initialTemplateKey,
  isArabic,
  onStudioActivated,
  onAskCopilot,
}: StudioWorkspaceProps) {
  const [catalog, setCatalog] = useState<NodeCatalogResponse | null>(null);
  const [studios, setStudios] = useState<StudioSummary[]>([]);
  const [studioDetail, setStudioDetail] = useState<StudioDetail | null>(null);
  const [graph, setGraph] = useState<StudioGraphDocument>(() =>
    createEmptyGraph(isArabic ? "نموذج مالي جديد" : "Untitled Decision Flow")
  );
  const [loadingInit, setLoadingInit] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>("saved");

  // Selection, Undo/Redo & clipboard
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [undoStack, setUndoStack] = useState<StudioGraphDocument[]>([]);
  const [redoStack, setRedoStack] = useState<StudioGraphDocument[]>([]);
  const clipboardRef = useRef<{ nodes: StudioNode[]; edges: StudioEdge[] } | null>(
    null
  );

  // Clean responsive panel state: left palette collapsible, right inspector opens contextually
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [rightOpen, setRightOpen] = useState(false);
  const [rightTab, setRightTab] = useState<"inspector" | "ai">("inspector");
  const [goalSeekModalOpen, setGoalSeekModalOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [flowsMenuOpen, setFlowsMenuOpen] = useState(false);
  const [horizonMenuOpen, setHorizonMenuOpen] = useState(false);
  const [variantMenuOpen, setVariantMenuOpen] = useState(false);
  const [validationMenuOpen, setValidationMenuOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    const defaults = [
      "afab.data.baseline",
      "afab.assumption.hire_employee",
      "afab.calc.cashflow_projection",
      "afab.sim.monte_carlo",
      "afab.output.kpi_card",
    ];
    if (typeof window === "undefined") return defaults;
    try {
      const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return defaults;
  });

  // Modals
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingPrompt, setOnboardingPrompt] = useState("");
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importTargetNodeId, setImportTargetNodeId] = useState<string | null>(
    null
  );
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [versionsModalOpen, setVersionsModalOpen] = useState(false);
  const [versions, setVersions] = useState<StudioVersion[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareRunsList, setCompareRunsList] = useState<StudioRun[]>([]);
  const [selectedCompareRunIds, setSelectedCompareRunIds] = useState<string[]>(
    []
  );
  const [compareResult, setCompareResult] =
    useState<StudioCompareResponse | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  // Variants
  const [activeVariantId, setActiveVariantId] = useState<string>("base");
  const [creatingVariant, setCreatingVariant] = useState(false);

  // Validation & execution
  const [validation, setValidation] = useState<GraphValidationReport | null>(
    null
  );
  const [activeRun, setActiveRun] = useState<StudioRun | null>(null);
  const [traces, setTraces] = useState<StudioNodeTrace[]>([]);
  const [runningSimulation, setRunningSimulation] = useState(false);
  const [launchingTestBuild, setLaunchingTestBuild] = useState(false);

  // AI Assistant
  const [aiProposal, setAiProposal] = useState<StudioAiProposal | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // React Flow stateful nodes/edges preserving `measured` dimensions (fixes React Flow error #015!)
  const [rfNodes, setRfNodes] = useState<Node<FinancialNodeRenderData>[]>([]);
  const [rfEdges, setRfEdges] = useState<Edge[]>([]);
  const rfNodesRef = useRef<Node<FinancialNodeRenderData>[]>([]);
  const rfEdgesRef = useRef<Edge[]>([]);

  useEffect(() => {
    rfNodesRef.current = rfNodes;
    rfEdgesRef.current = rfEdges;
  }, [rfNodes, rfEdges]);

  const [rfInstance, setRfInstance] = useState<ReactFlowInstance<
    Node<FinancialNodeRenderData>,
    Edge
  > | null>(null);
  const rfInstanceRef = useRef<ReactFlowInstance<
    Node<FinancialNodeRenderData>,
    Edge
  > | null>(null);
  const onStudioActivatedRef = useRef(onStudioActivated);
  const activeStudioIdRef = useRef<string | null>(null);
  const loadedOnceRef = useRef(false);
  const mountedRef = useRef(true);
  const needsFitViewRef = useRef(false);
  const isArabicRef = useRef(isArabic);
  const dupNodeRef = useRef<(nodeId: string) => void>(() => {});
  const toggleBypassRef = useRef<(nodeId: string) => void>(() => {});
  const delNodeRef = useRef<(nodeId: string) => void>(() => {});
  const askAiRef = useRef<(nodeId?: string, question?: string) => void>(
    () => {}
  );
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInitialMountSaveSkipRef = useRef(true);
  const conflictGraphRef = useRef<StudioGraphDocument | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const flowsMenuRef = useRef<HTMLDivElement | null>(null);
  const horizonMenuRef = useRef<HTMLDivElement | null>(null);
  const variantMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    rfInstanceRef.current = rfInstance;
  }, [rfInstance]);

  useEffect(() => {
    onStudioActivatedRef.current = onStudioActivated;
  }, [onStudioActivated]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    isArabicRef.current = isArabic;
  }, [isArabic]);

  useEffect(() => {
    const closeMenu = (e: MouseEvent) => {
      const target = e.target as globalThis.Node;
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (flowsMenuRef.current && !flowsMenuRef.current.contains(target)) {
        setFlowsMenuOpen(false);
      }
      if (horizonMenuRef.current && !horizonMenuRef.current.contains(target)) {
        setHorizonMenuOpen(false);
      }
      if (variantMenuRef.current && !variantMenuRef.current.contains(target)) {
        setVariantMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", closeMenu);
    return () => window.removeEventListener("mousedown", closeMenu);
  }, []);

  const descriptorMap = useMemo(() => {
    const m = new Map<string, NodeTypeDescriptor>();
    for (const d of catalog?.nodes || []) {
      m.set(d.type, d);
    }
    return m;
  }, [catalog]);

  const effectiveGraph = useMemo(
    () => buildEffectiveGraphForVariant(graph, activeVariantId),
    [graph, activeVariantId]
  );

  const toggleFavorite = useCallback((type: string) => {
    setFavorites((prev) => {
      const next = prev.includes(type)
        ? prev.filter((t) => t !== type)
        : [...prev, type];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const loadRunDetails = useCallback(
    async (studioId: string, run: StudioRun | null | undefined) => {
      if (!run) {
        setActiveRun(null);
        setTraces([]);
        return;
      }
      setActiveRun(run);
      try {
        const tr = await DecisionStudioApi.getRunTrace(studioId, run.id);
        setTraces(tr || []);
      } catch {
        setTraces([]);
      }
    },
    []
  );

  const applyLoadedStudio = useCallback(
    async (detail: StudioDetail) => {
      isInitialMountSaveSkipRef.current = true;
      activeStudioIdRef.current = detail.id;
      needsFitViewRef.current = true;
      setStudioDetail(detail);
      setLoadingInit(false);
      setGraph(detail.graph);
      setValidation(detail.validation);
      setSaveState("saved");
      setUndoStack([]);
      setRedoStack([]);
      setSelectedNodeIds([]);
      setRightOpen(false);
      setAiProposal(null);
      setActiveVariantId("base");
      await loadRunDetails(detail.id, detail.latestRun);
      setLoadingInit(false);
      onStudioActivatedRef.current?.(detail.id);
      setTimeout(() => {
        if (needsFitViewRef.current && rfInstanceRef.current) {
          rfInstanceRef.current.fitView({ padding: 0.25, maxZoom: 1, duration: 200 });
          needsFitViewRef.current = false;
        }
      }, 100);
    },
    [loadRunDetails]
  );

  const refreshStudiosList = useCallback(async () => {
    try {
      const list = await DecisionStudioApi.listStudios(false);
      setStudios(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (
        loadedOnceRef.current &&
        !initialTemplateKey &&
        (!initialStudioId || initialStudioId === activeStudioIdRef.current)
      ) {
        if (!cancelled) setLoadingInit(false);
        return;
      }

      const isColdBoot = !loadedOnceRef.current;
      if (isColdBoot) {
        setLoadingInit(true);
      }
      try {
        let currentList: StudioSummary[] | null = null;
        if (isColdBoot) {
          const [cat, list] = await Promise.all([
            DecisionStudioApi.getCatalog(),
            DecisionStudioApi.listStudios(false),
          ]);
          if (cancelled) return;
          setCatalog(cat);
          setStudios(list);
          currentList = list;
        }

        if (initialTemplateKey) {
          const created = await DecisionStudioApi.createStudio({
            sourceType: "TEMPLATE",
            templateKey: initialTemplateKey,
          });
          if (!cancelled) {
            loadedOnceRef.current = true;
            await refreshStudiosList();
            await applyLoadedStudio(created);
          }
          return;
        }

        if (initialStudioId) {
          const detail = await DecisionStudioApi.getStudio(initialStudioId);
          if (!cancelled) {
            loadedOnceRef.current = true;
            await applyLoadedStudio(detail);
          }
          return;
        }

        if (currentList && currentList.length > 0) {
          const detail = await DecisionStudioApi.getStudio(currentList[0].id);
          if (!cancelled) {
            loadedOnceRef.current = true;
            await applyLoadedStudio(detail);
          }
        } else if (isColdBoot) {
          loadedOnceRef.current = true;
          setShowOnboarding(true);
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : isArabicRef.current
            ? "تعذر تحميل استوديو التدفقات"
            : "Failed to load Decision Flow Studio"
        );
      } finally {
        if (mountedRef.current) setLoadingInit(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [
    initialStudioId,
    initialTemplateKey,
    applyLoadedStudio,
    refreshStudiosList,
  ]);

  const commitGraphUpdate = useCallback(
    (
      updater: (prev: StudioGraphDocument) => StudioGraphDocument,
      pushHistory = true
    ) => {
      setGraph((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (pushHistory) {
          setUndoStack((u) => [...u.slice(-39), prev]);
          setRedoStack([]);
        }
        isInitialMountSaveSkipRef.current = false;
        setSaveState("unsaved");
        return next;
      });
    },
    []
  );

  const persistDraft = useCallback(
    async (createVersionSnapshot = false, changeSummary?: string) => {
      if (!studioDetail) return null;
      setSaveState("saving");
      try {
        const updated = await DecisionStudioApi.saveDraft(studioDetail.id, {
          name: graph.name,
          description: graph.metadata?.description || studioDetail.description,
          expectedDraftVersion: studioDetail.draftVersion,
          createVersionSnapshot,
          changeSummary,
          graph,
        });
        setStudioDetail(updated);
        setValidation(updated.validation);
        setSaveState("saved");
        refreshStudiosList();
        return updated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("409") || msg.toLowerCase().includes("conflict")) {
          conflictGraphRef.current = graph;
          setSaveState("conflict");
          toast.error(
            isArabic
              ? "تعارض إصدارات: تم تعديل الاستوديو من نافذة أخرى."
              : "Version conflict: studio modified elsewhere. Choose Reload or Overwrite."
          );
        } else {
          setSaveState("error");
          toast.error(msg || (isArabic ? "فشل الحفظ" : "Save failed"));
        }
        return null;
      }
    },
    [studioDetail, graph, refreshStudiosList, isArabic]
  );

  useEffect(() => {
    if (isInitialMountSaveSkipRef.current) return;
    if (!studioDetail || saveState !== "unsaved") return;

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      persistDraft(false);
    }, 1400);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [graph, saveState, studioDetail, persistDraft]);

  const handleForceOverwrite = useCallback(async () => {
    if (!studioDetail) return;
    setSaveState("saving");
    try {
      const updated = await DecisionStudioApi.saveDraft(studioDetail.id, {
        name: graph.name,
        description: studioDetail.description,
        createVersionSnapshot: true,
        changeSummary: "Resolved conflict by overwriting server draft",
        graph,
      });
      setStudioDetail(updated);
      setValidation(updated.validation);
      setSaveState("saved");
      toast.success(isArabic ? "تم حفظ مسودتك" : "Draft overwritten & saved");
    } catch (err) {
      setSaveState("error");
      toast.error(err instanceof Error ? err.message : "Failed to overwrite");
    }
  }, [studioDetail, graph, isArabic]);

  const handleReloadLatest = useCallback(async () => {
    if (!studioDetail) return;
    const latest = await DecisionStudioApi.getStudio(studioDetail.id);
    await applyLoadedStudio(latest);
    toast.success(isArabic ? "تم تحميل أحدث نسخة" : "Reloaded latest version");
  }, [studioDetail, applyLoadedStudio, isArabic]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      setRedoStack((r) => [graph, ...r.slice(0, 39)]);
      setGraph(restored);
      isInitialMountSaveSkipRef.current = false;
      setSaveState("unsaved");
      return prev.slice(0, -1);
    });
  }, [graph]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[0];
      setUndoStack((u) => [...u.slice(-39), graph]);
      setGraph(restored);
      isInitialMountSaveSkipRef.current = false;
      setSaveState("unsaved");
      return prev.slice(1);
    });
  }, [graph]);

  const handleCreateStudio = useCallback(
    async (payload: {
      name?: string;
      sourceType: "BLANK" | "TEMPLATE" | "AI_DRAFT";
      templateKey?: string;
    }) => {
      try {
        const created = await DecisionStudioApi.createStudio(payload);
        await refreshStudiosList();
        await applyLoadedStudio(created);
        setShowOnboarding(false);
        setTimeout(() => rfInstance?.fitView({ padding: 0.2 }), 120);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to create studio"
        );
      }
    },
    [refreshStudiosList, applyLoadedStudio, rfInstance]
  );

  const createNodeInstance = useCallback(
    (desc: NodeTypeDescriptor, pos: { x: number; y: number }): StudioNode => {
      const defaults: Record<string, unknown> = {};
      for (const p of desc.parameters || []) {
        if (p.defaultValue !== undefined && p.defaultValue !== null) {
          defaults[p.key] = p.defaultValue;
        }
      }
      const uniqueId = `n_${desc.type
        .replace(/[^a-zA-Z0-9]/g, "_")
        .slice(0, 14)}_${Math.random().toString(36).slice(2, 6)}`;
      return {
        id: uniqueId,
        type: desc.type,
        typeVersion: desc.typeVersion || 1,
        label: isArabic ? desc.titleAr : desc.titleEn,
        position: { x: Math.round(pos.x), y: Math.round(pos.y) },
        parameters: defaults,
        disabled: false,
      };
    },
    [isArabic]
  );

  const handleAddNodeClick = useCallback(
    (desc: NodeTypeDescriptor) => {
      const nodes = graph.nodes;
      let pos = { x: 120, y: 120 };
      if (nodes.length > 0) {
        if (desc.category === "DATA_SOURCE") {
          const sources = nodes.filter(
            (n) => descriptorMap.get(n.type)?.category === "DATA_SOURCE"
          );
          if (sources.length > 0) {
            const minX = Math.min(...sources.map((n) => n.position?.x ?? 120));
            const maxY = Math.max(...sources.map((n) => n.position?.y ?? 120));
            pos = { x: minX, y: maxY + 260 };
          } else {
            const minX = Math.min(...nodes.map((n) => n.position?.x ?? 120));
            const baseY = nodes[0].position?.y ?? 120;
            pos = { x: Math.max(40, minX - 350), y: baseY };
          }
        } else {
          const selectedAnchor =
            selectedNodeIds.length === 1
              ? nodes.find((n) => n.id === selectedNodeIds[0])
              : undefined;
          const rightmost = nodes.reduce((best, cur) =>
            (cur.position?.x ?? 0) > (best.position?.x ?? 0) ? cur : best
          );
          const anchor = selectedAnchor || rightmost;
          const targetX = (anchor.position?.x ?? 120) + 350;
          let targetY = anchor.position?.y ?? 120;
          while (
            nodes.some(
              (n) =>
                Math.abs((n.position?.x ?? 0) - targetX) < 220 &&
                Math.abs((n.position?.y ?? 0) - targetY) < 180
            )
          ) {
            targetY += 230;
          }
          pos = { x: targetX, y: targetY };
        }
      }
      const newNode = createNodeInstance(desc, pos);
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: [...prev.nodes, newNode],
      }));
      setSelectedNodeIds([newNode.id]);
      setRightOpen(true);
      setRightTab("inspector");
      requestAnimationFrame(() => {
        rfInstanceRef.current?.fitView({
          padding: 0.25,
          maxZoom: 0.95,
          duration: 240,
        });
      });
    },
    [graph.nodes, descriptorMap, selectedNodeIds, createNodeInstance, commitGraphUpdate]
  );

  const handleUpdateNodeParam = useCallback(
    (nodeId: string, key: string, value: unknown) => {
      if (activeVariantId !== "base") {
        commitGraphUpdate((prev) => ({
          ...prev,
          variants: (prev.variants || []).map((v) => {
            if (v.id !== activeVariantId) return v;
            return {
              ...v,
              nodeParameterOverrides: {
                ...(v.nodeParameterOverrides || {}),
                [nodeId]: {
                  ...((v.nodeParameterOverrides || {})[nodeId] || {}),
                  [key]: value,
                },
              },
            };
          }),
        }));
      } else {
        commitGraphUpdate((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === nodeId
              ? { ...n, parameters: { ...(n.parameters || {}), [key]: value } }
              : n
          ),
        }));
      }
    },
    [activeVariantId, commitGraphUpdate]
  );

  const handleUpdateNodeLabel = useCallback(
    (nodeId: string, label: string) => {
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)),
      }));
    },
    [commitGraphUpdate]
  );

  const handleUpdateNodeNotes = useCallback(
    (nodeId: string, notes: string) => {
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, ui: { ...(n.ui || {}), notes } } : n
        ),
      }));
    },
    [commitGraphUpdate]
  );

  const handleToggleBypass = useCallback(
    (nodeId: string) => {
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, disabled: !n.disabled } : n
        ),
      }));
    },
    [commitGraphUpdate]
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const target = graph.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const cloned = remapCopiedSelection([target], graph.edges);
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...cloned.nodes],
      }));
      if (cloned.nodes[0]) {
        setSelectedNodeIds([cloned.nodes[0].id]);
        setRightOpen(true);
      }
    },
    [graph.nodes, graph.edges, commitGraphUpdate]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: prev.nodes.filter((n) => n.id !== nodeId),
        edges: prev.edges.filter(
          (e) => e.sourceNodeId !== nodeId && e.targetNodeId !== nodeId
        ),
      }));
      setSelectedNodeIds((prev) => {
        const next = prev.filter((id) => id !== nodeId);
        if (next.length === 0) setRightOpen(false);
        return next;
      });
    },
    [commitGraphUpdate]
  );

  const handleAskAiExplainNode = useCallback(
    async (nodeId?: string, question?: string) => {
      if (!studioDetail) return;
      setRightOpen(true);
      setRightTab("ai");
      setAiLoading(true);
      try {
        const proposal = await DecisionStudioApi.aiExplain(
          studioDetail.id,
          {
            nodeId,
            runId: activeRun?.id,
            question,
            currentGraph: effectiveGraph,
          },
          isArabic ? "ar" : "en"
        );
        setAiProposal(proposal);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "AI explanation failed"
        );
      } finally {
        setAiLoading(false);
      }
    },
    [studioDetail, activeRun, effectiveGraph, isArabic]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT"
      ) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (mod && e.key.toLowerCase() === "y") ||
        (mod && e.shiftKey && e.key.toLowerCase() === "z")
      ) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === "c") {
        if (selectedNodeIds.length > 0) {
          const pickedNodes = graph.nodes.filter((n) =>
            selectedNodeIds.includes(n.id)
          );
          clipboardRef.current = { nodes: pickedNodes, edges: graph.edges };
          toast.success(
            isArabic
              ? `تم نسخ ${pickedNodes.length} عقدة`
              : `Copied ${pickedNodes.length} node(s)`
          );
        }
      } else if (mod && e.key.toLowerCase() === "v") {
        if (clipboardRef.current && clipboardRef.current.nodes.length > 0) {
          e.preventDefault();
          const { nodes, edges } = remapCopiedSelection(
            clipboardRef.current.nodes,
            clipboardRef.current.edges
          );
          commitGraphUpdate((prev) => ({
            ...prev,
            nodes: [...prev.nodes, ...nodes],
            edges: [...prev.edges, ...edges],
          }));
          setSelectedNodeIds(nodes.map((n) => n.id));
        }
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeIds.length > 0) {
          e.preventDefault();
          const delSet = new Set(selectedNodeIds);
          commitGraphUpdate((prev) => ({
            ...prev,
            nodes: prev.nodes.filter((n) => !delSet.has(n.id)),
            edges: prev.edges.filter(
              (ed) =>
                !delSet.has(ed.sourceNodeId) && !delSet.has(ed.targetNodeId)
            ),
          }));
          setSelectedNodeIds([]);
          setRightOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    selectedNodeIds,
    graph,
    handleUndo,
    handleRedo,
    commitGraphUpdate,
    isArabic,
  ]);

  const nodeStatusMap = useMemo(() => {
    const traceStatusMap: Record<string, string> = {};
    for (const t of traces) {
      traceStatusMap[t.nodeId] = t.status;
    }
    const base = computeNodeStatusesFromReport(
      effectiveGraph,
      validation,
      traceStatusMap
    );
    if (runningSimulation) {
      for (const n of effectiveGraph.nodes) {
        if (!n.disabled) base[n.id] = "running";
      }
    }
    return base;
  }, [effectiveGraph, validation, traces, runningSimulation]);

  const traceByNodeId = useMemo(() => {
    const map = new Map<string, StudioNodeTrace>();
    for (const t of traces) map.set(t.nodeId, t);
    return map;
  }, [traces]);

  useEffect(() => {
    dupNodeRef.current = handleDuplicateNode;
    toggleBypassRef.current = handleToggleBypass;
    delNodeRef.current = handleDeleteNode;
    askAiRef.current = handleAskAiExplainNode;
  }, [
    handleDuplicateNode,
    handleToggleBypass,
    handleDeleteNode,
    handleAskAiExplainNode,
  ]);

  const onDuplicateNodeStable = useCallback(
    (nid: string) => dupNodeRef.current(nid),
    []
  );
  const onToggleBypassStable = useCallback(
    (nid: string) => toggleBypassRef.current(nid),
    []
  );
  const onDeleteNodeStable = useCallback(
    (nid: string) => delNodeRef.current(nid),
    []
  );
  const onAskAiExplainStable = useCallback(
    (nid: string) => askAiRef.current(nid),
    []
  );

  const activeVariant = useMemo(
    () => (graph.variants || []).find((v) => v.id === activeVariantId),
    [graph.variants, activeVariantId]
  );

  // Synchronize canonical `effectiveGraph` -> React Flow `rfNodes` / `rfEdges`
  // CRITICAL: Preserve `measured`, `width`, `height`, `dragging` from existing nodes so React Flow never throws #015!
  useEffect(() => {
    // Synchronize canonical graph state with React Flow's stateful nodes preserving `measured` dimensions.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRfNodes((prevRfNodes) => {
      const existingById = new Map(prevRfNodes.map((n) => [n.id, n]));
      const baseNodes = (effectiveGraph.nodes || []).map((sn) => {
        const prev = existingById.get(sn.id);
        const overrideCount =
          activeVariantId !== "base"
            ? Object.keys(activeVariant?.nodeParameterOverrides?.[sn.id] || {})
                .length
            : 0;
        return {
          id: sn.id,
          type: "financialNode",
          position: prev?.dragging
            ? prev.position
            : sn.position || { x: 100, y: 100 },
          selected: selectedNodeIds.includes(sn.id),
          measured: prev?.measured,
          width: prev?.width,
          height: prev?.height,
          dragging: prev?.dragging,
          data: {
            studioNode: sn,
            descriptor: descriptorMap.get(sn.type),
            trace: traceByNodeId.get(sn.id),
            status: nodeStatusMap[sn.id] || "idle",
            isArabic,
            variantOverrideCount: overrideCount,
            onDuplicateNode: onDuplicateNodeStable,
            onToggleBypass: onToggleBypassStable,
            onDeleteNode: onDeleteNodeStable,
            onAskAiExplain: onAskAiExplainStable,
          },
        };
      });

      const realIds = new Set(baseNodes.map((n) => n.id));
      const ghostNodes: Node<FinancialNodeRenderData>[] = (
        aiProposal?.patches || []
      )
        .filter(
          (p) => p.op === "ADD_NODE" && p.nodeToAdd && !realIds.has(p.nodeToAdd.id)
        )
        .map((p) => {
          const gn = p.nodeToAdd!;
          const prev = existingById.get(gn.id);
          return {
            id: gn.id,
            type: "financialNode",
            position: gn.position || { x: 80, y: 180 },
            selectable: false,
            draggable: false,
            measured: prev?.measured,
            width: prev?.width,
            height: prev?.height,
            data: {
              studioNode: gn,
              descriptor: descriptorMap.get(gn.type),
              status: "idle" as const,
              isArabic,
              isGhost: true,
            },
          };
        });

      return [...baseNodes, ...ghostNodes];
    });
  }, [
    effectiveGraph.nodes,
    selectedNodeIds,
    activeVariantId,
    activeVariant,
    aiProposal,
    descriptorMap,
    traceByNodeId,
    nodeStatusMap,
    isArabic,
    onDuplicateNodeStable,
    onToggleBypassStable,
    onDeleteNodeStable,
    onAskAiExplainStable,
  ]);

  useEffect(() => {
    if (!needsFitViewRef.current || !rfInstance || rfNodes.length === 0) {
      return;
    }
    const rafId = requestAnimationFrame(() => {
      rfInstance.fitView({ padding: 0.25, maxZoom: 1, duration: 200 });
      needsFitViewRef.current = false;
    });
    return () => cancelAnimationFrame(rafId);
  }, [rfInstance, rfNodes.length, studioDetail?.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRfEdges((prevRfEdges) => {
      const selIds = new Set(
        prevRfEdges.filter((e) => e.selected).map((e) => e.id)
      );
      const removedIds = new Set(
        (aiProposal?.patches || [])
          .filter((p) => p.op === "REMOVE_EDGE")
          .map((p) => p.edgeToAdd?.id || p.targetNodeId)
      );

      const baseEdges: Edge[] = (effectiveGraph.edges || []).map((se) => {
        const srcNode = effectiveGraph.nodes.find(
          (n) => n.id === se.sourceNodeId
        );
        const srcDesc = srcNode ? descriptorMap.get(srcNode.type) : undefined;
        const srcPort = srcDesc?.outputs?.find((p) => p.id === se.sourcePortId);
        const portMeta = srcPort
          ? PORT_TYPE_VISUALS[srcPort.portType]
          : PORT_TYPE_VISUALS.MONEY;
        const isPendingRemoval = removedIds.has(se.id);
        return {
          id: se.id,
          source: se.sourceNodeId,
          sourceHandle: se.sourcePortId,
          target: se.targetNodeId,
          targetHandle: se.targetPortId,
          type: "smoothstep",
          selected: selIds.has(se.id),
          animated: runningSimulation,
          label: se.label || undefined,
          style: isPendingRemoval
            ? {
                stroke: "#f43f5e",
                strokeWidth: 2,
                strokeDasharray: "4 4",
                opacity: 0.45,
              }
            : {
                stroke: portMeta.colorHex,
                strokeWidth: 2.2,
              },
        };
      });

      const ghostEdges: Edge[] = (aiProposal?.patches || [])
        .filter((p) => p.op === "ADD_EDGE" && p.edgeToAdd)
        .map((p) => {
          const ge = p.edgeToAdd!;
          return {
            id: `__ghost-edge-${ge.id}`,
            source: ge.sourceNodeId,
            sourceHandle: ge.sourcePortId,
            target: ge.targetNodeId,
            targetHandle: ge.targetPortId,
            type: "smoothstep",
            animated: true,
            style: {
              stroke: "#E5A93D",
              strokeWidth: 2.5,
              strokeDasharray: "6 4",
            },
          };
        });

      return [...baseEdges, ...ghostEdges];
    });
  }, [
    effectiveGraph.edges,
    effectiveGraph.nodes,
    aiProposal,
    descriptorMap,
    runningSimulation,
  ]);

  // React Flow v13 Changeset Handlers (preserves node.measured at all times!)
  const onNodesChange: OnNodesChange<Node<FinancialNodeRenderData>> =
    useCallback(
      (changes) => {
        const updatedRfNodes = changes.applyTo(rfNodesRef.current);
        rfNodesRef.current = updatedRfNodes;
        setRfNodes(updatedRfNodes);

        const changeList = Array.from(changes);
        const selectionChanged = changeList.some((c) => c.type === "select");
        const removeChanged = changeList.some((c) => c.type === "remove");
        const dragFinished = changeList.some(
          (c) => c.type === "position" && "dragging" in c && c.dragging === false
        );

        if (selectionChanged) {
          const nextSel = updatedRfNodes
            .filter((n) => n.selected)
            .map((n) => n.id);
          setSelectedNodeIds(nextSel);
          if (nextSel.length === 1) {
            setRightOpen(true);
            setRightTab("inspector");
          }
        }

        if (removeChanged) {
          const remainingIds = new Set(updatedRfNodes.map((n) => n.id));
          commitGraphUpdate((prev) => ({
            ...prev,
            nodes: prev.nodes.filter((n) => remainingIds.has(n.id)),
            edges: prev.edges.filter(
              (e) =>
                remainingIds.has(e.sourceNodeId) &&
                remainingIds.has(e.targetNodeId)
            ),
          }));
          return;
        }

        if (dragFinished) {
          const posById = new Map<string, { x: number; y: number }>(
            updatedRfNodes.map((n) => [
              n.id,
              { x: Math.round(n.position.x), y: Math.round(n.position.y) },
            ])
          );
          commitGraphUpdate(
            (prev) => ({
              ...prev,
              nodes: prev.nodes.map((n) => {
                const nextPos = posById.get(n.id);
                return nextPos ? { ...n, position: nextPos } : n;
              }),
            }),
            true
          );
        }
      },
      [commitGraphUpdate]
    );

  const onEdgesChange: OnEdgesChange<Edge> = useCallback(
    (changes) => {
      const nextRfEdges = changes.applyTo(rfEdgesRef.current);
      rfEdgesRef.current = nextRfEdges;
      setRfEdges(nextRfEdges);

      const changeList = Array.from(changes);
      const removedIds = new Set(
        changeList.filter((c) => c.type === "remove").map((c) => c.id)
      );
      if (removedIds.size > 0) {
        commitGraphUpdate((prev) => ({
          ...prev,
          edges: prev.edges.filter((e) => !removedIds.has(e.id)),
        }));
      }
    },
    [commitGraphUpdate]
  );

  const checkConnectionReason = useCallback(
    (conn: Connection): { valid: boolean; reason?: string } => {
      if (
        !conn.source ||
        !conn.target ||
        !conn.sourceHandle ||
        !conn.targetHandle
      ) {
        return { valid: false, reason: "Missing source or target port" };
      }
      if (conn.source === conn.target) {
        return {
          valid: false,
          reason: isArabic
            ? "لا يمكن توصيل العقدة بنفسها"
            : "Cannot connect a node to itself",
        };
      }
      if (wouldEdgeCreateCycle(graph.edges, conn.source, conn.target)) {
        return {
          valid: false,
          reason: isArabic
            ? "هذا الربط ينشئ حلقة دائرية (Cycle)"
            : "Connection would create a cycle in the DAG",
        };
      }
      const srcNode = graph.nodes.find((n) => n.id === conn.source);
      const dstNode = graph.nodes.find((n) => n.id === conn.target);
      const srcDesc = srcNode ? descriptorMap.get(srcNode.type) : undefined;
      const dstDesc = dstNode ? descriptorMap.get(dstNode.type) : undefined;
      const srcPort = srcDesc?.outputs?.find((p) => p.id === conn.sourceHandle);
      const dstPort = dstDesc?.inputs?.find((p) => p.id === conn.targetHandle);

      if (srcPort && dstPort) {
        if (
          !arePortsClientCompatible(
            srcPort.portType,
            dstPort.portType,
            dstPort.acceptedTypes
          )
        ) {
          return {
            valid: false,
            reason: isArabic
              ? `نوع المنفذ غير متوافق (${srcPort.portType} ← ${dstPort.portType})`
              : `Incompatible port types (${srcPort.portType} -> ${dstPort.portType})`,
          };
        }
        if (!dstPort.allowMultiple) {
          const alreadyConnected = graph.edges.some(
            (e) =>
              e.targetNodeId === conn.target &&
              e.targetPortId === conn.targetHandle
          );
          if (alreadyConnected) {
            return {
              valid: false,
              reason: isArabic
                ? "هذا المنفذ يقبل اتصالاً واحداً فقط"
                : `Port "${dstPort.labelEn}" accepts a single input`,
            };
          }
        }
      }
      return { valid: true };
    },
    [graph.edges, graph.nodes, descriptorMap, isArabic]
  );

  const isValidConnection = useCallback(
    (conn: Edge | Connection) => {
      return checkConnectionReason(conn as Connection).valid;
    },
    [checkConnectionReason]
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      const check = checkConnectionReason(conn);
      if (!check.valid) {
        if (check.reason) toast.error(check.reason);
        return;
      }
      const edgeId = `e_${conn.source}_${conn.target}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const newEdge: StudioEdge = {
        id: edgeId,
        sourceNodeId: conn.source!,
        sourcePortId: conn.sourceHandle!,
        targetNodeId: conn.target!,
        targetPortId: conn.targetHandle!,
      };
      commitGraphUpdate((prev) => ({
        ...prev,
        edges: [...prev.edges, newEdge],
      }));
      addEdge(conn, rfEdgesRef.current);
    },
    [checkConnectionReason, commitGraphUpdate]
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const nodeType = e.dataTransfer.getData("application/afab-studio-node");
      if (!nodeType) return;
      const desc = descriptorMap.get(nodeType);
      if (!desc) return;
      const pos = rfInstance
        ? rfInstance.screenToFlowPosition({ x: e.clientX, y: e.clientY })
        : { x: 240, y: 180 };
      const created = createNodeInstance(desc, pos);
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: [...prev.nodes, created],
      }));
      setSelectedNodeIds([created.id]);
      setRightOpen(true);
      setRightTab("inspector");
    },
    [descriptorMap, rfInstance, createNodeInstance, commitGraphUpdate]
  );

  const handleAutoArrange = useCallback(async () => {
    if (graph.nodes.length === 0) return;
    try {
      const elkModule = (await import("elkjs/lib/elk.bundled.js")) as unknown as {
        default: typeof ELKType;
      };
      const elk = new elkModule.default();
      const layout = await elk.layout({
        id: "root",
        layoutOptions: {
          "elk.algorithm": "layered",
          "elk.direction": "RIGHT",
          "elk.spacing.nodeNode": "52",
          "elk.layered.spacing.nodeNodeBetweenLayers": "96",
        },
        children: graph.nodes.map((n) => ({
          id: n.id,
          width: 292,
          height: 220,
        })),
        edges: graph.edges.map((e) => ({
          id: e.id,
          sources: [e.sourceNodeId],
          targets: [e.targetNodeId],
        })),
      });
      const coords = new Map<string, { x: number; y: number }>();
      for (const child of layout.children || []) {
        if (child.x !== undefined && child.y !== undefined) {
          coords.set(child.id, {
            x: Math.round(child.x),
            y: Math.round(child.y),
          });
        }
      }
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          const c = coords.get(n.id);
          return c ? { ...n, position: c } : n;
        }),
      }));
      setTimeout(() => rfInstance?.fitView({ padding: 0.18, duration: 250 }), 80);
      toast.success(
        isArabic ? "تم ترتيب العقد تلقائياً" : "Auto-arranged nodes"
      );
    } catch {
      commitGraphUpdate((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n, idx) => ({
          ...n,
          position: {
            x: 80 + (idx % 4) * 300,
            y: 80 + Math.floor(idx / 4) * 210,
          },
        })),
      }));
      setTimeout(() => rfInstance?.fitView({ padding: 0.18 }), 60);
    }
  }, [graph.nodes, graph.edges, commitGraphUpdate, rfInstance, isArabic]);

  const handleValidate = useCallback(async () => {
    if (!studioDetail) return null;
    try {
      const report = await DecisionStudioApi.validateGraph(
        studioDetail.id,
        effectiveGraph
      );
      setValidation(report);
      if (report.valid) {
        toast.success(
          isArabic
            ? `النموذج صالح (${report.warningCount} تنبيه)`
            : `Graph valid (${report.warningCount} warning(s))`
        );
      } else {
        toast.error(
          isArabic
            ? `${report.errorCount} أخطاء في النموذج`
            : `${report.errorCount} validation error(s)`
        );
      }
      return report;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Validation failed");
      return null;
    }
  }, [studioDetail, effectiveGraph, isArabic]);

  const executeStudioRun = useCallback(
    async (
      detail: StudioDetail,
      graphDoc: StudioGraphDocument,
      variantId: string
    ) => {
      setRunningSimulation(true);
      try {
        let run = await DecisionStudioApi.runStudio(
          detail.id,
          {
            graphOverride: graphDoc,
            variantId,
            includeAiBrief: true,
            idempotencyKey: `run_${detail.id}_${Date.now()}`,
          },
          isArabic ? "ar" : "en"
        );

        let polls = 0;
        while (
          (run.status === "QUEUED" || run.status === "RUNNING") &&
          polls < 20
        ) {
          await new Promise((r) => setTimeout(r, 400));
          run = await DecisionStudioApi.getRun(detail.id, run.id);
          polls++;
        }

        if (run.validationIssues?.length > 0) {
          setValidation({
            valid: run.status !== "FAILED",
            errorCount: run.validationIssues.filter((i) => i.severity === "ERROR")
              .length,
            warningCount: run.validationIssues.filter(
              (i) => i.severity === "WARNING"
            ).length,
            topologicalOrder: [],
            issues: run.validationIssues,
          });
        }

        await loadRunDetails(detail.id, run);
        refreshStudiosList();

        if (run.status === "FAILED") {
          toast.error(
            run.errorMessage ||
              (isArabic ? "فشل تشغيل المحاكاة" : "Simulation failed")
          );
        } else {
          toast.success(
            isArabic ? "اكتمل التشغيل المالي بنجاح" : "Simulation completed"
          );
        }
        return run;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Simulation failed");
        return null;
      } finally {
        setRunningSimulation(false);
      }
    },
    [isArabic, loadRunDetails, refreshStudiosList]
  );

  const handleRunSimulation = useCallback(async () => {
    if (!studioDetail) return;
    if (saveState === "unsaved") {
      await persistDraft(false);
    }
    await executeStudioRun(studioDetail, effectiveGraph, activeVariantId);
  }, [
    studioDetail,
    saveState,
    persistDraft,
    executeStudioRun,
    effectiveGraph,
    activeVariantId,
  ]);

  const launchShowcaseBuild = useCallback(
    async (templateKey: string, autoDiagnoseWithAi: boolean) => {
      setLaunchingTestBuild(true);
      try {
        const created = await DecisionStudioApi.createStudio({
          sourceType: "TEMPLATE",
          templateKey,
        });
        await refreshStudiosList();
        await applyLoadedStudio(created);
        setShowOnboarding(false);
        setFlowsMenuOpen(false);
        const run = await executeStudioRun(created, created.graph, "base");
        if (autoDiagnoseWithAi) {
          setRightOpen(true);
          setRightTab("ai");
          setAiLoading(true);
          try {
            const proposal = await DecisionStudioApi.aiSuggest(
              created.id,
              {
                goal: "Liquidity Recovery",
                runId: run?.id,
                currentGraph: created.graph,
              },
              isArabic ? "ar" : "en"
            );
            setAiProposal(proposal);
          } finally {
            setAiLoading(false);
          }
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : isArabic
            ? "تعذر إنشاء نموذج الاختبار"
            : "Failed to launch test simulation"
        );
      } finally {
        setLaunchingTestBuild(false);
      }
    },
    [refreshStudiosList, applyLoadedStudio, executeStudioRun, isArabic]
  );

  const handleLaunchTestBuild = useCallback(
    () => launchShowcaseBuild("simulation-test-lab", false),
    [launchShowcaseBuild]
  );

  const handleLaunchBadTestBuild = useCallback(
    () => launchShowcaseBuild("bad-deficit-stress-lab", true),
    [launchShowcaseBuild]
  );

  const handleAiCompose = useCallback(
    async (prompt: string) => {
      setAiLoading(true);
      try {
        let targetStudio = studioDetail;
        if (!targetStudio) {
          targetStudio = await DecisionStudioApi.createStudio({
            name: prompt.slice(0, 60),
            sourceType: "AI_DRAFT",
          });
          await refreshStudiosList();
          await applyLoadedStudio(targetStudio);
        }
        const proposal = await DecisionStudioApi.aiCompose(
          targetStudio.id,
          prompt,
          graph.nodes.length > 0 ? graph : undefined,
          isArabic ? "ar" : "en"
        );
        setAiProposal(proposal);
        setShowOnboarding(false);
        setRightOpen(true);
        setRightTab("ai");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "AI compose failed");
      } finally {
        setAiLoading(false);
      }
    },
    [studioDetail, graph, refreshStudiosList, applyLoadedStudio, isArabic]
  );

  const handleAiSuggestPatches = useCallback(
    async (goal?: string) => {
      if (!studioDetail) return;
      setRightOpen(true);
      setRightTab("ai");
      setAiLoading(true);
      try {
        const proposal = await DecisionStudioApi.aiSuggest(
          studioDetail.id,
          {
            goal,
            runId: activeRun?.id,
            currentGraph: effectiveGraph,
          },
          isArabic ? "ar" : "en"
        );
        setAiProposal(proposal);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "AI diagnose failed");
      } finally {
        setAiLoading(false);
      }
    },
    [studioDetail, activeRun, effectiveGraph, isArabic]
  );

  const handleAiDocumentRun = useCallback(async () => {
    if (!studioDetail) return;
    setRightOpen(true);
    setRightTab("ai");
    setAiLoading(true);
    try {
      const proposal = await DecisionStudioApi.aiDocument(
        studioDetail.id,
        { runId: activeRun?.id, currentGraph: effectiveGraph },
        isArabic ? "ar" : "en"
      );
      setAiProposal(proposal);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI document failed");
    } finally {
      setAiLoading(false);
    }
  }, [studioDetail, activeRun, effectiveGraph, isArabic]);

  const handleApplyAiProposal = useCallback(
    async (proposal: StudioAiProposal) => {
      if (!studioDetail) return;
      setAiLoading(true);
      try {
        const updated = await DecisionStudioApi.aiApplyProposal(studioDetail.id, {
          proposalId: proposal.proposalId,
          baseGraph: graph,
          approvedGraphDraft: proposal.graphDraft || undefined,
          approvedPatches: proposal.patches || undefined,
          saveVersionSnapshot: true,
          changeSummary: `Applied AI proposal (${proposal.intent})`,
        });
        setAiProposal(null);
        await applyLoadedStudio(updated);
        toast.success(
          isArabic
            ? "تم تطبيق التعديلات وإعادة تشغيل المحاكاة"
            : "AI fixes approved — re-running simulation..."
        );
        await executeStudioRun(updated, updated.graph, activeVariantId);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to apply AI proposal"
        );
      } finally {
        setAiLoading(false);
      }
    },
    [studioDetail, graph, applyLoadedStudio, executeStudioRun, activeVariantId, isArabic]
  );

  const handleApplyGoalSeekPatches = useCallback(
    async (patches: StudioAiPatchOp[], summary: string) => {
      if (!studioDetail) return;
      let payload: Parameters<typeof DecisionStudioApi.aiApplyProposal>[1];
      if (activeVariantId !== "base") {
        const nextGraph: StudioGraphDocument = {
          ...graph,
          variants: (graph.variants || []).map((v) => {
            if (v.id !== activeVariantId) return v;
            const nextOv: Record<string, Record<string, unknown>> = {
              ...(v.nodeParameterOverrides || {}),
            };
            for (const p of patches) {
              if (p.op === "UPDATE_PARAM" && p.parameterKey) {
                nextOv[p.targetNodeId] = {
                  ...(nextOv[p.targetNodeId] || {}),
                  [p.parameterKey]: p.afterValue,
                };
              }
            }
            return { ...v, nodeParameterOverrides: nextOv };
          }),
        };
        payload = {
          proposalId: `goalseek-${Date.now()}`,
          approvedGraphDraft: nextGraph,
          saveVersionSnapshot: true,
          changeSummary: summary,
        };
      } else {
        payload = {
          proposalId: `goalseek-${Date.now()}`,
          baseGraph: graph,
          approvedPatches: patches,
          saveVersionSnapshot: true,
          changeSummary: summary,
        };
      }
      const updated = await DecisionStudioApi.aiApplyProposal(
        studioDetail.id,
        payload
      );
      await applyLoadedStudio(updated);
      toast.success(
        isArabic
          ? "تم تطبيق حل الهدف وإعادة تشغيل المحاكاة"
          : "Goal-Seek solution applied — running simulation..."
      );
      await executeStudioRun(updated, updated.graph, activeVariantId);
    },
    [studioDetail, graph, applyLoadedStudio, executeStudioRun, activeVariantId, isArabic]
  );

  const handleConfirmImportIntoNode = useCallback(
    (
      attachmentId: string,
      filename: string,
      monthlyFallbackAmount: number
    ) => {
      if (importTargetNodeId) {
        commitGraphUpdate((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === importTargetNodeId
              ? {
                  ...n,
                  parameters: {
                    ...(n.parameters || {}),
                    attachmentId,
                    monthlyFallbackAmount,
                  },
                }
              : n
          ),
        }));
      } else {
        const desc = descriptorMap.get("afab.data.imported_document");
        if (desc) {
          const newNode = createNodeInstance(desc, { x: 140, y: 200 });
          newNode.label = filename;
          newNode.parameters = {
            ...newNode.parameters,
            attachmentId,
            monthlyFallbackAmount,
          };
          commitGraphUpdate((prev) => ({
            ...prev,
            nodes: [...prev.nodes, newNode],
          }));
          setSelectedNodeIds([newNode.id]);
          setRightOpen(true);
        }
      }
    },
    [importTargetNodeId, descriptorMap, createNodeInstance, commitGraphUpdate]
  );

  const handleExportPng = useCallback(() => {
    const nodes = effectiveGraph.nodes || [];
    if (nodes.length === 0) {
      toast.info(isArabic ? "لا توجد عقد للتصدير" : "No nodes to export");
      return;
    }
    const minX = Math.min(...nodes.map((n) => n.position.x)) - 60;
    const minY = Math.min(...nodes.map((n) => n.position.y)) - 80;
    const maxX = Math.max(...nodes.map((n) => n.position.x + 260)) + 60;
    const maxY = Math.max(...nodes.map((n) => n.position.y + 170)) + 100;

    const width = Math.max(960, Math.min(2600, maxX - minX));
    const height = Math.max(600, Math.min(1800, maxY - minY));
    const scale = 2;

    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(scale, scale);

    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#1e293b";
    for (let gx = 24; gx < width; gx += 28) {
      for (let gy = 24; gy < height; gy += 28) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    ctx.fillStyle = "#E5A93D";
    ctx.font = "bold 18px Inter, sans-serif";
    ctx.fillText(`AFAB Decision Flow Studio — ${graph.name}`, 28, 36);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px Inter, sans-serif";
    ctx.fillText(
      `${graph.baseCurrency} · ${graph.timeHorizon?.count || 6}M · Variant: ${activeVariantId}${
        activeRun?.result
          ? ` · Verdict: ${activeRun.result.verdict} (${activeRun.result.endingScenario} ${graph.baseCurrency})`
          : ""
      }`,
      28,
      56
    );

    const nodeLookup = new Map(nodes.map((n) => [n.id, n]));
    for (const e of effectiveGraph.edges || []) {
      const src = nodeLookup.get(e.sourceNodeId);
      const dst = nodeLookup.get(e.targetNodeId);
      if (!src || !dst) continue;
      const sx = src.position.x - minX + 244;
      const sy = src.position.y - minY + 70;
      const tx = dst.position.x - minX;
      const ty = dst.position.y - minY + 70;
      const dx = Math.abs(tx - sx) * 0.45 + 30;

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + dx, sy, tx - dx, ty, tx, ty);
      ctx.stroke();
    }

    for (const n of nodes) {
      const desc = descriptorMap.get(n.type);
      const style = desc ? STUDIO_CATEGORY_STYLES[desc.category] : null;
      const x = n.position.x - minX;
      const y = n.position.y - minY;
      const w = 244;
      const h = 116;

      ctx.fillStyle = "#0d1424";
      ctx.strokeStyle = style?.accentHex || "#6366f1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = style?.accentHex || "#6366f1";
      ctx.fillRect(x, y, w, 5);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px Inter, sans-serif";
      ctx.fillText((n.label || n.type).slice(0, 26), x + 14, y + 32);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px monospace";
      ctx.fillText(n.type, x + 14, y + 52);

      const tr = traceByNodeId.get(n.id);
      if (tr) {
        ctx.fillStyle =
          tr.status === "FAILED"
            ? "#f43f5e"
            : tr.status === "WARNING"
            ? "#f59e0b"
            : "#10b981";
        ctx.font = "bold 11px Inter, sans-serif";
        ctx.fillText(`${tr.status} (${tr.durationMs}ms)`, x + 14, y + 92);
      }
    }

    const link = document.createElement("a");
    link.download = `afab-flow-${(graph.name || "studio")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success(isArabic ? "تم تصدير صورة التدفق" : "Blueprint PNG exported");
  }, [
    effectiveGraph,
    graph,
    activeVariantId,
    activeRun,
    descriptorMap,
    traceByNodeId,
    isArabic,
  ]);

  const handleOpenVersions = useCallback(async () => {
    if (!studioDetail) return;
    setVersionsModalOpen(true);
    try {
      const list = await DecisionStudioApi.listVersions(studioDetail.id);
      setVersions(list);
    } catch {
      setVersions([]);
    }
  }, [studioDetail]);

  const handleRestoreVersion = useCallback(
    async (versionId: string) => {
      if (!studioDetail) return;
      try {
        const restored = await DecisionStudioApi.restoreVersion(
          studioDetail.id,
          versionId
        );
        await applyLoadedStudio(restored);
        setVersionsModalOpen(false);
        toast.success(
          isArabic ? "تمت استعادة النسخة" : "Version snapshot restored"
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Restore failed");
      }
    },
    [studioDetail, applyLoadedStudio, isArabic]
  );

  const handleOpenCompare = useCallback(async () => {
    if (!studioDetail) return;
    setCompareModalOpen(true);
    setCompareResult(null);
    try {
      const runs = await DecisionStudioApi.listRuns(studioDetail.id);
      const succeeded = runs.filter((r) => r.status === "SUCCEEDED");
      setCompareRunsList(succeeded);
      setSelectedCompareRunIds(succeeded.slice(0, 3).map((r) => r.id));
    } catch {
      setCompareRunsList([]);
    }
  }, [studioDetail]);

  const handleExecuteCompare = useCallback(async () => {
    if (!studioDetail || selectedCompareRunIds.length < 2) {
      toast.info(
        isArabic
          ? "اختر تشغيلين على الأقل للمقارنة"
          : "Select 2 to 4 runs to compare"
      );
      return;
    }
    setCompareLoading(true);
    try {
      const res = await DecisionStudioApi.compareRuns(
        studioDetail.id,
        {
          runIds: selectedCompareRunIds.slice(0, 4),
          includeAiNarrative: true,
        },
        isArabic ? "ar" : "en"
      );
      setCompareResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Compare failed");
    } finally {
      setCompareLoading(false);
    }
  }, [studioDetail, selectedCompareRunIds, isArabic]);

  const handleAddVariant = useCallback(() => {
    setCreatingVariant(true);
    const idx = (graph.variants?.length || 1) + 1;
    const newVar: StudioVariant = {
      id: `var_${Date.now().toString(36)}`,
      name: isArabic ? `بديل ${idx}` : `Variant ${idx}`,
      kind: "CUSTOM",
      description: "Custom parameter branch",
      nodeParameterOverrides: {},
    };
    commitGraphUpdate((prev) => ({
      ...prev,
      variants: [...(prev.variants || []), newVar],
    }));
    setActiveVariantId(newVar.id);
    setCreatingVariant(false);
    toast.success(
      isArabic
        ? "تم إنشاء فرع بديل — أي تعديل معاملات سيُسجل فيه"
        : "Created What-If variant — parameter edits now override Base"
    );
  }, [graph.variants?.length, commitGraphUpdate, isArabic]);

  const primarySelectedNode = useMemo(() => {
    if (selectedNodeIds.length !== 1) return null;
    return effectiveGraph.nodes.find((n) => n.id === selectedNodeIds[0]) || null;
  }, [selectedNodeIds, effectiveGraph.nodes]);

  // Interactive First-Time Walkthrough Tour
  const [tourOpen, setTourOpen] = useState(false);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    try {
      localStorage.setItem(TOUR_SEEN_STORAGE_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  }, []);

  useEffect(() => {
    if (loadingInit || showOnboarding) return;
    let seen = false;
    try {
      seen = localStorage.getItem(TOUR_SEEN_STORAGE_KEY) === "1";
    } catch {
      seen = true;
    }
    if (seen) return;
    const t = setTimeout(() => {
      setTourOpen(true);
    }, 450);
    return () => clearTimeout(t);
  }, [loadingInit, showOnboarding]);

  const tourSteps = useMemo<StudioTourStep[]>(
    () => [
      {
        id: "flows",
        targetKey: "flows",
        titleEn: "1. Start or Load a Flow",
        titleAr: "١. ابدأ أو حمّل نموذجاً",
        hintEn:
          "Click Flows to switch between models, or launch the 14-node Test Lab or Bad Crisis Lab to test AI fixes in one click.",
        hintAr:
          "اضغط النماذج للتبديل بين المشاريع، أو شغّل معمل الاختبار (14 عقدة) أو اختبار الأزمة لرؤية توصيات الذكاء الاصطناعي فوراً.",
        actionEn: "Click Flows (above) or Next →",
        actionAr: "اضغط النماذج بالأعلى أو التالي",
        placement: "bottom",
        onEnter: () => {
          setFlowsMenuOpen(false);
          setHorizonMenuOpen(false);
          setVariantMenuOpen(false);
        },
      },
      {
        id: "palette",
        targetKey: "palette",
        titleEn: "2. Add Financial Blocks",
        titleAr: "٢. أضف العقد المالية",
        hintEn:
          "Drag any block onto the canvas—or click + next to a block to auto-place it left-to-right in sequence.",
        hintAr:
          "اسحب أي عقدة إلى اللوحة — أو اضغط + لإضافتها تلقائياً بالترتيب من اليسار إلى اليمين.",
        actionEn: "Drag a block or click +",
        actionAr: "اسحب عقدة أو اضغط +",
        placement: "right",
        onEnter: () => setLeftOpen(true),
      },
      {
        id: "canvas",
        targetKey: "canvas",
        titleEn: "3. Connect Wires & Configure",
        titleAr: "٣. اربط الأسلاك وعدّل الأرقام",
        hintEn:
          "Drag colored port dots from right outputs to left inputs to connect logic. Click any card to edit its numbers.",
        hintAr:
          "اسحب نقاط المنافذ الملونة من المخرجات إلى المدخلات لربط الحسابات، واضغط أي بطاقة لتعديل معاملاتها.",
        actionEn: "Click any card on canvas to inspect",
        actionAr: "اضغط أي بطاقة على اللوحة لتعديلها",
        placement: "inside-top",
        onEnter: () => {
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            setLeftOpen(false);
          }
        },
      },
      {
        id: "horizon",
        targetKey: "horizon",
        titleEn: "4. Pick Forecast Horizon",
        titleAr: "٤. حدد أفق التوقع الزمني",
        hintEn:
          "Switch between 3M–24M horizons here, and branch What-If Variants on the right to compare alternative plans safely.",
        hintAr:
          "اختر مدة المحاكاة من 3 إلى 24 شهراً هنا، أو أنشئ فروع بدائل What-If لمقارنة الخطط دون تعديل الأساس.",
        actionEn: "Select 3M – 24M",
        actionAr: "اختر 3 إلى 24 شهراً",
        placement: "bottom",
      },
      {
        id: "simulate",
        targetKey: "simulate",
        titleEn: "5. Run the Simulation",
        titleAr: "٥. تشغيل المحاكاة المالية",
        hintEn:
          "Click Simulate Run to compute exact cashflow numbers, 1,000 Monte Carlo risk paths, and open the results dock.",
        hintAr:
          "اضغط تشغيل لحساب التدفقات الدقيقة وتشغيل 1,000 مسار مونت كارلو وعرض الرسوم البيانية.",
        actionEn: "Click Simulate Run",
        actionAr: "اضغط زر التشغيل الذهبي",
        placement: "bottom",
      },
      {
        id: "gemma",
        targetKey: "gemma",
        titleEn: "6. Ask Gemma AI to Build or Fix",
        titleAr: "٦. اسأل Gemma AI للبناء أو الإصلاح",
        hintEn:
          "Describe a scenario in plain text, explain any formula, or click Diagnose to get one-click patches for cash deficits.",
        hintAr:
          "اكتب السيناريو بكلماتك أو اطلب تشخيص العجز للحصول على حلول تلقائية قابلة للاعتماد بنقرة واحدة.",
        actionEn: "Click Gemma AI",
        actionAr: "اضغط Gemma AI",
        placement: "bottom",
      },
      {
        id: "radar",
        targetKey: "radar",
        titleEn: "7. Navigate with Flow Radar",
        titleAr: "٧. التنقل بخريطة التدفق الحية",
        hintEn:
          "Click any mini node on Flow Radar to jump straight to it, check green/red status beacons, or drag anywhere to pan.",
        hintAr:
          "اضغط أي عقدة مصغرة في الخريطة للانتقال إليها مباشرة، أو اسحب على الخريطة للتحريك بسرعة.",
        actionEn: "Click a mini node or drag map",
        actionAr: "اضغط أي عقدة مصغرة أو اسحب الخريطة",
        placement: "left",
      },
    ],
    []
  );

  if (loadingInit) {
    return (
      <div className="flex-1 min-h-[520px] h-full w-full rounded-2xl border border-gray-200 dark:border-white/10 bg-white/60 dark:bg-[#070b14] flex items-center justify-center gap-3 text-sm text-gray-500">
        <Loader2 className="w-5 h-5 animate-spin text-[#E5A93D]" />
        <span>
          {isArabic
            ? "جاري تهيئة استوديو التدفق المالي..."
            : "Loading AFAB Decision Flow Studio..."}
        </span>
      </div>
    );
  }

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      className="rounded-2xl border border-gray-200 dark:border-white/[0.08] bg-white dark:bg-[#070b14] shadow-xl flex flex-col flex-1 min-h-[520px] h-full w-full overflow-hidden relative"
    >
      {/* Single Slim 48px Glass Command Header */}
      <header className="h-12 shrink-0 border-b border-gray-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0b1120]/95 backdrop-blur-md px-3 flex items-center justify-between gap-2 z-30">
        {/* Left: Drawer Toggle, Flows Popover, Single Editable Title, Horizon, Save Pill, + New */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title={isArabic ? "مكتبة العقد" : "Toggle Blocks Drawer"}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-600 dark:text-slate-300 shrink-0"
          >
            {leftOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          {/* Obsidian Flow Switcher Popover (No duplicate text beside title) */}
          <div
            data-studio-tour="flows"
            className="relative shrink-0"
            ref={flowsMenuRef}
          >
            <button
              type="button"
              onClick={() => setFlowsMenuOpen((v) => !v)}
              title={isArabic ? "التبديل بين النماذج" : "Switch Saved Flow"}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.04] hover:border-[#E5A93D]/60 text-[11px] font-medium text-gray-700 dark:text-slate-200 transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#E5A93D]" />
              <span className="hidden sm:inline">
                {isArabic ? `النماذج (${studios.length})` : `Flows (${studios.length})`}
              </span>
              <ChevronDown className="w-3 h-3 text-gray-400" />
            </button>

            {flowsMenuOpen && (
              <div className="absolute start-0 top-9 w-64 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0f172a] shadow-2xl p-1.5 space-y-0.5 z-50 text-xs max-h-72 overflow-y-auto custom-scrollbar">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {isArabic ? "النماذج المحفوظة" : "Saved Decision Flows"}
                </div>
                {studios.map((s) => {
                  const isCurrent = s.id === studioDetail?.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={async () => {
                        setFlowsMenuOpen(false);
                        if (s.id === studioDetail?.id) return;
                        const det = await DecisionStudioApi.getStudio(s.id);
                        await applyLoadedStudio(det);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start transition-colors ${
                        isCurrent
                          ? "bg-[#E5A93D]/15 text-[#E5A93D] font-semibold"
                          : "hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-800 dark:text-slate-200"
                      }`}
                    >
                      <span className="truncate">{s.name}</span>
                      <span className="text-[10px] font-mono text-gray-400 shrink-0">
                        {s.nodeCount}n · v{s.draftVersion}
                      </span>
                    </button>
                  );
                })}
                <div className="border-t border-gray-200 dark:border-white/10 pt-1 mt-1 space-y-0.5">
                  <button
                    type="button"
                    disabled={launchingTestBuild || runningSimulation}
                    onClick={() => void handleLaunchTestBuild()}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-emerald-500 hover:bg-emerald-500/10 font-semibold disabled:opacity-50"
                  >
                    {launchingTestBuild ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FlaskConical className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isArabic
                        ? "تشغيل معمل الاختبار (14 عقدة)"
                        : "Launch 14-Node Test Lab"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={launchingTestBuild || runningSimulation}
                    onClick={() => void handleLaunchBadTestBuild()}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 font-semibold disabled:opacity-50"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      {isArabic
                        ? "اختبار نموذج سلبي + إصلاح AI"
                        : "Bad Deficit Lab + AI Fix"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFlowsMenuOpen(false);
                      setShowOnboarding(true);
                    }}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#E5A93D] hover:bg-[#E5A93D]/10 font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isArabic ? "نموذج جديد / قوالب" : "New Flow or Template"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <input
            type="text"
            value={graph.name}
            onChange={(e) =>
              commitGraphUpdate((prev) => ({ ...prev, name: e.target.value }))
            }
            aria-label={isArabic ? "اسم النموذج" : "Studio Name"}
            className="w-28 sm:w-44 md:w-52 rounded-lg border border-transparent hover:border-gray-300 dark:hover:border-white/15 focus:border-[#E5A93D] bg-transparent px-2 py-1 text-xs font-bold text-gray-900 dark:text-white truncate focus:outline-none"
          />

          {/* Custom Obsidian Time Horizon Popover */}
          <div
            data-studio-tour="horizon"
            className="relative shrink-0"
            ref={horizonMenuRef}
          >
            <button
              type="button"
              aria-label={isArabic ? "الأفق الزمني" : "Time Horizon"}
              onClick={() => setHorizonMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.04] hover:border-[#E5A93D]/60 px-2 py-1 text-[11px] font-mono font-semibold text-gray-800 dark:text-slate-100 transition-colors"
            >
              <span>{graph.timeHorizon?.count || 6}M</span>
              <ChevronDown className="w-3 h-3 text-gray-400" />
            </button>

            {horizonMenuOpen && (
              <div className="absolute start-0 top-9 w-28 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0f172a] shadow-2xl p-1 space-y-0.5 z-50 text-xs">
                {[3, 6, 9, 12, 18, 24].map((m) => {
                  const active = (graph.timeHorizon?.count || 6) === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setHorizonMenuOpen(false);
                        commitGraphUpdate((prev) => ({
                          ...prev,
                          timeHorizon: {
                            unit: "MONTH",
                            count: m,
                          },
                        }));
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg font-mono text-[11px] transition-colors ${
                        active
                          ? "bg-[#E5A93D]/15 text-[#E5A93D] font-bold"
                          : "hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-800 dark:text-slate-200"
                      }`}
                    >
                      <span>{m}M</span>
                      {active && <Check className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span
            className={`hidden md:inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full font-medium shrink-0 ${
              saveState === "saved"
                ? "text-emerald-500 bg-emerald-500/10"
                : saveState === "saving"
                ? "text-sky-400 bg-sky-500/10"
                : saveState === "conflict" || saveState === "error"
                ? "text-rose-500 bg-rose-500/15"
                : "text-amber-400 bg-amber-500/10"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                saveState === "saved"
                  ? "bg-emerald-500"
                  : saveState === "saving"
                  ? "bg-sky-400 animate-pulse"
                  : saveState === "unsaved"
                  ? "bg-amber-400"
                  : "bg-rose-500"
              }`}
            />
            {saveState === "saved"
              ? `v${studioDetail?.draftVersion ?? 1}`
              : saveState === "saving"
              ? isArabic
                ? "حفظ..."
                : "Saving"
              : saveState === "conflict"
              ? "409"
              : isArabic
              ? "معدّل"
              : "Unsaved"}
          </span>

          <button
            type="button"
            onClick={() => setShowOnboarding(true)}
            title={isArabic ? "نموذج جديد / قوالب" : "New Flow or Template"}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-gray-200 dark:border-white/10 text-[11px] font-semibold"
          >
            <Plus className="w-3.5 h-3.5 text-[#E5A93D]" />
            <span className="hidden xl:inline">
              {isArabic ? "جديد" : "New"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTourOpen(true)}
            title={isArabic ? "جولة إرشادية خطوة بخطوة" : "Interactive Step-by-Step Guide"}
            aria-label={isArabic ? "دليل الاستخدام" : "Interactive Guide"}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#E5A93D]/10 hover:bg-[#E5A93D]/20 border border-[#E5A93D]/30 text-[11px] font-semibold text-[#b77c15] dark:text-[#E5A93D] transition-colors shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">
              {isArabic ? "دليل" : "Guide"}
            </span>
          </button>
        </div>

        {/* Right: Clean Canvas Tools + Variant + Primary Gold Simulate Run + Gemma AI + Overflow */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Canvas Quick Tools Pill */}
          <div className="hidden lg:flex items-center rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo (Ctrl+Z)"
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo (Ctrl+Y)"
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-gray-200 dark:bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={handleAutoArrange}
              title={isArabic ? "ترتيب العقد" : "Auto Arrange Nodes"}
              className="p-1 rounded hover:bg-white/10"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => rfInstance?.fitView({ padding: 0.2, duration: 220 })}
              title={isArabic ? "ملاءمة" : "Fit Canvas"}
              className="p-1 rounded hover:bg-white/10"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Compact Custom Obsidian Variant Popover */}
          <div
            className="hidden md:flex items-center gap-0.5 rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] px-1.5 py-0.5 relative"
            ref={variantMenuRef}
          >
            <button
              type="button"
              aria-label={isArabic ? "فرع What-If" : "Variant"}
              onClick={() => setVariantMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-1 py-0.5 text-[11px] font-medium text-gray-800 dark:text-slate-100 hover:text-[#E5A93D] transition-colors max-w-[116px]"
            >
              <Layers className="w-3 h-3 text-amber-500 shrink-0" />
              <span className="truncate">
                {(
                  graph.variants || [
                    {
                      id: "base",
                      name: isArabic ? "الأساس" : "Base Case",
                    },
                  ]
                ).find((v) => v.id === activeVariantId)?.name ||
                  (isArabic ? "الأساس" : "Base Case")}
              </span>
              <ChevronDown className="w-3 h-3 text-gray-400 shrink-0" />
            </button>
            <button
              type="button"
              onClick={handleAddVariant}
              disabled={creatingVariant}
              title={isArabic ? "إضافة فرع بديل" : "Add Variant Branch"}
              className="p-0.5 rounded hover:bg-gray-200/70 dark:hover:bg-white/10 text-amber-500"
            >
              <Plus className="w-3 h-3" />
            </button>

            {variantMenuOpen && (
              <div className="absolute end-0 top-9 w-48 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0f172a] shadow-2xl p-1 space-y-0.5 z-50 text-xs">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {isArabic ? "فروع What-If" : "Scenario Variants"}
                </div>
                {(
                  graph.variants || [
                    {
                      id: "base",
                      name: isArabic ? "الأساس" : "Base Case",
                      kind: "BASE",
                      nodeParameterOverrides: {},
                    },
                  ]
                ).map((v) => {
                  const active = v.id === activeVariantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setVariantMenuOpen(false);
                        setActiveVariantId(v.id);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-start transition-colors ${
                        active
                          ? "bg-[#E5A93D]/15 text-[#E5A93D] font-bold"
                          : "hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-800 dark:text-slate-200"
                      }`}
                    >
                      <span className="truncate">{v.name}</span>
                      {active && <Check className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Goal-Seek Target Solver Pill */}
          <button
            type="button"
            disabled={!studioDetail}
            onClick={() => setGoalSeekModalOpen(true)}
            title={isArabic ? "البحث العكسي للأهداف" : "Deterministic Goal-Seek Target Solver"}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5A93D]/40 bg-[#E5A93D]/10 hover:bg-[#E5A93D]/20 text-[#b77c15] dark:text-[#E5A93D] text-[11px] font-semibold transition-colors disabled:opacity-50"
          >
            <Target className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {isArabic ? "الأهداف" : "Goal Seek"}
            </span>
          </button>

          {/* Gemma AI Pill */}
          <button
            type="button"
            data-studio-tour="gemma"
            onClick={() => {
              setRightOpen(true);
              setRightTab("ai");
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-300 text-[11px] font-semibold transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Gemma AI</span>
          </button>

          {/* Primary Amber-Gold Run Simulation CTA */}
          <button
            type="button"
            data-studio-tour="simulate"
            onClick={handleRunSimulation}
            disabled={runningSimulation || !studioDetail}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E5A93D] hover:bg-[#d89b2d] text-slate-950 font-bold text-[11px] shadow-[0_0_18px_rgba(229,169,61,0.28)] disabled:opacity-50 transition-all"
          >
            {runningSimulation ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isArabic ? "تشغيل" : "Simulate Run"}</span>
          </button>

          {/* Overflow Actions Menu */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="More Studio Actions"
              className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/[0.06] text-gray-600 dark:text-slate-300"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreMenuOpen && (
              <div className="absolute end-0 top-9 w-56 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0f172a] shadow-2xl p-1.5 space-y-0.5 z-50 text-xs">
                <div className="lg:hidden space-y-0.5 border-b border-gray-200 dark:border-white/10 pb-1 mb-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      void handleAutoArrange();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
                    <span>{isArabic ? "ترتيب العقد تلقائياً" : "Auto Arrange Nodes"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      rfInstance?.fitView({ padding: 0.2, duration: 220 });
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{isArabic ? "ملاءمة الشاشة" : "Fit Canvas View"}</span>
                  </button>
                  <div className="flex items-center gap-1 px-2 py-1">
                    <button
                      type="button"
                      disabled={undoStack.length === 0}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        handleUndo();
                      }}
                      className="flex-1 py-1 rounded border border-gray-200 dark:border-white/10 disabled:opacity-40 text-[11px]"
                    >
                      {isArabic ? "تراجع" : "Undo"}
                    </button>
                    <button
                      type="button"
                      disabled={redoStack.length === 0}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        handleRedo();
                      }}
                      className="flex-1 py-1 rounded border border-gray-200 dark:border-white/10 disabled:opacity-40 text-[11px]"
                    >
                      {isArabic ? "إعادة" : "Redo"}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void handleValidate();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isArabic ? "فحص صحة النموذج" : "Validate Graph"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void persistDraft(true, "Manual snapshot");
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                >
                  <Save className="w-3.5 h-3.5 text-sky-400" />
                  <span>{isArabic ? "حفظ لقطة إصدار" : "Save Snapshot"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void handleOpenVersions();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                >
                  <History className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isArabic ? "سجل النسخ" : "Version History"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void handleOpenCompare();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                >
                  <GitCompare className="w-3.5 h-3.5 text-violet-400" />
                  <span>{isArabic ? "مقارنة التشغيلات" : "Compare Runs"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setImportTargetNodeId(null);
                    setImportModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                >
                  <Upload className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{isArabic ? "استيراد ملف CSV/XLSX" : "Import CSV / XLSX / PDF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setShareModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/[0.06] text-start"
                >
                  <Download className="w-3.5 h-3.5 text-[#E5A93D]" />
                  <span>{isArabic ? "تصدير ومشاركة" : "Export & Share"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Optimistic Lock Conflict Banner */}
      {saveState === "conflict" && (
        <div className="shrink-0 bg-rose-500/15 border-b border-rose-500/30 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-rose-500 font-medium flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            {isArabic
              ? "يوجد تعارض بين نسختك والمسودة الأحدث على الخادم."
              : "Optimistic lock conflict: reload server copy or overwrite."}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReloadLatest}
              className="px-2.5 py-1 rounded border border-rose-500/40 font-semibold"
            >
              {isArabic ? "تحميل الخادم" : "Reload"}
            </button>
            <button
              type="button"
              onClick={handleForceOverwrite}
              className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold"
            >
              {isArabic ? "فرض الحفظ" : "Overwrite"}
            </button>
          </div>
        </div>
      )}

      {/* Non-Base Variant Editing Bar */}
      {activeVariantId !== "base" && (
        <div className="shrink-0 bg-amber-500/10 border-b border-amber-500/20 px-4 py-1 flex items-center justify-between text-[11px] text-amber-500">
          <span>
            {isArabic
              ? "تعديل فرع What-If — الفوارق تُحفظ فوق الأساس."
              : `Editing Variant "${
                  (graph.variants || []).find((v) => v.id === activeVariantId)
                    ?.name
                }"`}
          </span>
          <button
            type="button"
            onClick={() => setActiveVariantId("base")}
            className="underline font-semibold"
          >
            {isArabic ? "الأساس" : "Back to Base"}
          </button>
        </div>
      )}

      {/* Main Spatial Canvas Workspace */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {leftOpen && (
          <StudioLibrarySidebar
            nodes={catalog?.nodes || []}
            templates={catalog?.templates || []}
            isArabic={isArabic}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onAddNode={handleAddNodeClick}
            onLoadTemplate={(key) =>
              handleCreateStudio({ sourceType: "TEMPLATE", templateKey: key })
            }
          />
        )}

        {/* Spacious Center Node Flow Canvas */}
        <div
          data-studio-tour="canvas"
          dir="ltr"
          className="afab-studio-canvas flex-1 min-w-0 h-full relative bg-slate-50 dark:bg-[#070b14]"
        >
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={NODE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onInit={(inst) => {
              rfInstanceRef.current = inst;
              setRfInstance(inst);
            }}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onPaneClick={() => {
              setSelectedNodeIds([]);
              setRightOpen(false);
            }}
            fitView
            fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
            deleteKeyCode={null}
            minZoom={0.25}
            maxZoom={2}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1.2}
              color="#334155"
            />
            <Controls
              showInteractive={false}
              position="bottom-left"
              style={{ margin: 14 }}
            />
            <StudioNavigatorMap
              isArabic={isArabic}
              runningSimulation={runningSimulation}
              onSelectNode={(nid) => {
                setSelectedNodeIds([nid]);
                setRightOpen(true);
                setRightTab("inspector");
              }}
            />
          </ReactFlow>

          {/* Subtle Helper Pill when Canvas is Empty or Single-Node */}
          {graph.nodes.length <= 1 && (
            <div
              dir={isArabic ? "rtl" : "ltr"}
              className="pointer-events-auto absolute top-4 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-2rem)] rounded-full border border-gray-200 dark:border-white/15 bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-md px-4 py-1.5 shadow-lg flex flex-wrap sm:flex-nowrap items-center justify-center gap-x-3 gap-y-1 text-xs"
            >
              <span className="text-gray-600 dark:text-slate-300">
                {isArabic
                  ? "اسحب العقد أو جرّب نموذج المحاكاة المتكامل"
                  : "Drag blocks or run a ready multi-node simulation"}
              </span>
              <button
                type="button"
                disabled={launchingTestBuild || runningSimulation}
                onClick={() => void handleLaunchTestBuild()}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5A93D] hover:bg-[#d89b2d] text-slate-950 font-bold text-[11px] disabled:opacity-50 transition-colors"
              >
                {launchingTestBuild ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <FlaskConical className="w-3 h-3" />
                )}
                <span>{isArabic ? "تشغيل نموذج الاختبار" : "Run Test Build"}</span>
              </button>
              <button
                type="button"
                disabled={launchingTestBuild || runningSimulation}
                onClick={() => void handleLaunchBadTestBuild()}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-400 font-bold text-[11px] disabled:opacity-50 transition-colors"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>{isArabic ? "اختبار نموذج سلبي + AI" : "Bad Lab + AI Fix"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                className="whitespace-nowrap shrink-0 font-bold text-[#E5A93D] hover:underline"
              >
                {isArabic ? "كل القوالب ←" : "Templates →"}
              </button>
            </div>
          )}

          {/* Validation Warning & Copilot Chip (Top Left Inside Canvas) */}
          <div
            dir={isArabic ? "rtl" : "ltr"}
            className="absolute top-3 start-3 z-20 flex flex-col items-start gap-1.5"
          >
            <div className="flex items-center gap-2">
              {validation && !validation.valid && (
                <>
                  <button
                    type="button"
                    onClick={() => setValidationMenuOpen((v) => !v)}
                    className="rounded-full bg-rose-600/95 hover:bg-rose-500 text-white px-3 py-1 text-[11px] font-semibold shadow-lg flex items-center gap-1.5 transition-colors"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>
                      {isArabic
                        ? `${validation.errorCount} أخطاء`
                        : `${validation.errorCount} validation error(s)`}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${
                        validationMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => {
                      setValidationMenuOpen(false);
                      void handleAiSuggestPatches(
                        isArabic
                          ? "إصلاح أخطاء التحقق والربط تلقائياً"
                          : "Auto-wire missing inputs and fix structural validation errors"
                      );
                    }}
                    className="rounded-full bg-[#E5A93D] hover:bg-[#d89b2d] text-slate-950 px-3 py-1 text-[11px] font-bold shadow-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {aiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isArabic ? "إصلاح بالذكاء" : "Fix Wiring with AI"}</span>
                  </button>
                </>
              )}
              {onAskCopilot && activeRun?.result && (
                <button
                  type="button"
                  onClick={() =>
                    onAskCopilot(
                      isArabic
                        ? `حلل نتائج نموذج "${graph.name}" (الحكم: ${activeRun.result?.verdict}).`
                        : `Analyze Decision Flow Studio "${graph.name}" (Verdict: ${activeRun.result?.verdict}, Deficit Prob: ${activeRun.result?.deficitProbabilityPct}%, Ending: ${activeRun.result?.endingScenario} ${graph.baseCurrency}).`
                    )
                  }
                  className="rounded-full bg-white/90 dark:bg-[#0d1424]/90 border border-gray-200 dark:border-white/15 px-3 py-1 text-[11px] font-semibold shadow-md hover:border-[#E5A93D] flex items-center gap-1.5"
                >
                  <Brain className="w-3.5 h-3.5 text-[#E5A93D]" />
                  <span>
                    {isArabic ? "اسأل المساعد" : "Ask Copilot"}
                  </span>
                </button>
              )}
            </div>

            {validationMenuOpen && validation && !validation.valid && (
              <div className="w-72 sm:w-80 rounded-xl border border-rose-500/30 bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-xl shadow-2xl p-2 space-y-1 text-xs">
                <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-400">
                  <span>
                    {isArabic ? "تفاصيل التحقق" : "Click an issue to focus node"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setValidationMenuOpen(false)}
                    className="p-0.5 rounded hover:bg-white/10 text-gray-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto custom-scrollbar space-y-1">
                  {validation.issues.map((issue, idx) => (
                    <button
                      key={`${issue.code}-${idx}`}
                      type="button"
                      onClick={() => {
                        setValidationMenuOpen(false);
                        if (issue.nodeId) {
                          setSelectedNodeIds([issue.nodeId]);
                          setRightOpen(true);
                          setRightTab("inspector");
                          const targetNode = graph.nodes.find(
                            (n) => n.id === issue.nodeId
                          );
                          if (targetNode && rfInstanceRef.current) {
                            rfInstanceRef.current.setCenter(
                              (targetNode.position?.x ?? 100) + 145,
                              (targetNode.position?.y ?? 100) + 90,
                              { zoom: 0.9, duration: 240 }
                            );
                          }
                        }
                      }}
                      className="w-full text-start px-2 py-1.5 rounded-lg hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-colors"
                    >
                      <div className="text-[11px] font-medium text-gray-800 dark:text-slate-100 leading-snug">
                        {isArabic ? issue.messageAr : issue.messageEn}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Floating Center-Bottom Results Dock Pill + Expandable Sheet */}
          <StudioResultsDrawer
            run={activeRun}
            traces={traces}
            isArabic={isArabic}
            onSelectNode={(nid) => {
              setSelectedNodeIds([nid]);
              setRightOpen(true);
              setRightTab("inspector");
            }}
            onOpenCompare={handleOpenCompare}
            onOpenShare={() => setShareModalOpen(true)}
            onOpenGoalSeek={() => setGoalSeekModalOpen(true)}
          />
        </div>

        {/* Contextual Slide-Over Right Inspector (hidden until user clicks node or AI) */}
        {rightOpen && (
          <StudioInspectorAndAiPanel
            activeRightTab={rightTab}
            onChangeRightTab={setRightTab}
            onClosePanel={() => setRightOpen(false)}
            selectedNode={primarySelectedNode}
            descriptor={
              primarySelectedNode
                ? descriptorMap.get(primarySelectedNode.type)
                : undefined
            }
            trace={
              primarySelectedNode
                ? traceByNodeId.get(primarySelectedNode.id)
                : undefined
            }
            validation={validation}
            isArabic={isArabic}
            onUpdateNodeParam={handleUpdateNodeParam}
            onUpdateNodeLabel={handleUpdateNodeLabel}
            onUpdateNodeNotes={handleUpdateNodeNotes}
            onToggleBypass={handleToggleBypass}
            onDuplicateNode={handleDuplicateNode}
            onDeleteNode={handleDeleteNode}
            aiProposal={aiProposal}
            aiLoading={aiLoading}
            onAiCompose={handleAiCompose}
            onAiExplainNode={handleAskAiExplainNode}
            onAiSuggestPatches={handleAiSuggestPatches}
            onAiDocumentRun={handleAiDocumentRun}
            onApplyAiProposal={handleApplyAiProposal}
            onDiscardAiProposal={() => setAiProposal(null)}
            onOpenImportWizard={(nid) => {
              setImportTargetNodeId(nid || null);
              setImportModalOpen(true);
            }}
          />
        )}
      </div>

      {/* Modals */}
      {studioDetail && (
        <>
          <StudioImportModal
            open={importModalOpen}
            studioId={studioDetail.id}
            baseCurrency={graph.baseCurrency || "USD"}
            isArabic={isArabic}
            onClose={() => setImportModalOpen(false)}
            onConfirmAttachmentIntoNode={handleConfirmImportIntoNode}
          />
          <StudioShareModal
            open={shareModalOpen}
            studioId={studioDetail.id}
            studioName={graph.name}
            runId={activeRun?.id}
            isArabic={isArabic}
            onClose={() => setShareModalOpen(false)}
            onExportPng={handleExportPng}
          />
          <StudioGoalSeekModal
            open={goalSeekModalOpen}
            studioId={studioDetail.id}
            baseCurrency={graph.baseCurrency || "USD"}
            effectiveGraph={effectiveGraph}
            activeVariantId={activeVariantId}
            isArabic={isArabic}
            onClose={() => setGoalSeekModalOpen(false)}
            onApplyPatchesAndRun={handleApplyGoalSeekPatches}
          />
        </>
      )}

      {/* Onboarding / New Flow Modal */}
      {showOnboarding && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0d1424] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">
                  {isArabic
                    ? "إنشاء تدفق قرار مالي"
                    : "Create Decision Flow"}
                </h2>
                <p className="text-xs text-gray-500">
                  {isArabic
                    ? "ابدأ من قالب جاهز أو صف سيناريو عملك للذكاء الاصطناعي."
                    : "Pick a validated template, describe your scenario to Gemma 4, or start blank."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOnboarding(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Highlighted Instant 14-Node Test Lab Banner */}
              <div className="rounded-xl border border-[#E5A93D]/40 bg-[#E5A93D]/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#E5A93D]">
                    <FlaskConical className="w-4 h-4" />
                    <span>
                      {isArabic
                        ? "بناء اختباري جاهز للمحاكاة المتكاملة (14 عقدة)"
                        : "Interactive Simulation Test Lab (14-Node Pre-Wired Build)"}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-slate-300">
                    {isArabic
                      ? "ينشئ ويُشغّل مباشرة مساراً يجمع السجل الحي والتوظيف وصدمة الصرف -8% ومونت كارلو 1000 مسار وملخص Gemma AI."
                      : "Instantly spawns & runs a complete connected pipeline with Baseline, AR, -8% FX Stress, Hire Plan, 1,000-Path Monte Carlo & Gemma Brief."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={launchingTestBuild || runningSimulation}
                    onClick={() => void handleLaunchTestBuild()}
                    className="px-3.5 py-2 rounded-lg bg-[#E5A93D] hover:bg-[#d89b2d] text-slate-950 font-bold text-xs shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shadow-lg"
                  >
                    {launchingTestBuild ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>
                      {isArabic ? "اختبار إيجابي (14 عقدة)" : "Load & Run Test Lab"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={launchingTestBuild || runningSimulation}
                    onClick={() => void handleLaunchBadTestBuild()}
                    className="px-3.5 py-2 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 font-bold text-xs shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      {isArabic ? "نموذج أزمة + إصلاح AI" : "Run Bad Test + AI Fix"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/5 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-fuchsia-500">
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isArabic
                      ? "بناء تلقائي عبر Gemma 4"
                      : "Describe Scenario to AFAB AI (Gemma 4)"}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={onboardingPrompt}
                    onChange={(e) => setOnboardingPrompt(e.target.value)}
                    placeholder={
                      isArabic
                        ? "مثال: توظيف مطورين براتب 3200 واختبار انخفاض الإيرادات 10%..."
                        : "e.g., Hire 2 developers at $3,500/mo, launch campaign with 12% uplift..."
                    }
                    className="flex-1 rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-black/40 px-3 py-2 text-xs focus:outline-none focus:border-fuchsia-500"
                  />
                  <button
                    type="button"
                    disabled={!onboardingPrompt.trim() || aiLoading}
                    onClick={() => handleAiCompose(onboardingPrompt.trim())}
                    className="px-4 py-2 rounded-lg bg-[#E5A93D] text-slate-950 font-bold text-xs disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    {aiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isArabic ? "توليد" : "Generate Flow"}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    {isArabic ? "القوالب الجاهزة" : "Validated Templates"}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      handleCreateStudio({
                        name: isArabic ? "نموذج فارغ" : "Blank Financial Flow",
                        sourceType: "BLANK",
                      })
                    }
                    className="text-xs font-semibold text-[#E5A93D] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isArabic ? "لوحة فارغة" : "Start Blank"}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(catalog?.templates || []).map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() =>
                        handleCreateStudio({
                          sourceType: "TEMPLATE",
                          templateKey: tpl.key,
                        })
                      }
                      className="text-start rounded-xl border border-gray-200 dark:border-white/10 hover:border-[#E5A93D] bg-gray-50/70 dark:bg-white/[0.03] p-3 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">
                          {isArabic ? tpl.titleAr : tpl.titleEn}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold">
                          {tpl.recommendedHorizonMonths}M
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">
                        {isArabic ? tpl.descriptionAr : tpl.descriptionEn}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Versions Modal */}
      {versionsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0d1424] shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <History className="w-4 h-4 text-[#E5A93D]" />
                {isArabic ? "سجل النسخ" : "Version Snapshots"}
              </h3>
              <button
                type="button"
                onClick={() => setVersionsModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-96 overflow-y-auto space-y-2">
              {versions.length === 0 ? (
                <p className="text-xs text-gray-500 py-6 text-center">
                  {isArabic ? "لا توجد لقطات بعد." : "No saved snapshots yet."}
                </p>
              ) : (
                versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-xl border border-gray-200 dark:border-white/10 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold">
                        v{ver.versionNumber} · {ver.changeSummary || "Snapshot"}
                      </div>
                      <div className="text-[11px] text-gray-500">
                        {new Date(ver.createdAt).toLocaleString()} ·{" "}
                        {ver.graph?.nodes?.length || 0} nodes
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(ver.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#E5A93D]/15 text-[#E5A93D] text-xs font-semibold hover:bg-[#E5A93D]/25"
                    >
                      {isArabic ? "استعادة" : "Restore"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compare Runs Modal */}
      {compareModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-2xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0d1424] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 border-b border-gray-200 dark:border-white/10 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#E5A93D]" />
                {isArabic
                  ? "مقارنة تشغيلات الاستوديو"
                  : "Compare Studio Runs & Variants"}
              </h3>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {compareRunsList.length < 2 ? (
                <p className="text-xs text-gray-500 py-4 text-center">
                  {isArabic
                    ? "قم بتشغيل محاكاتين على الأقل للمقارنة."
                    : "Run at least 2 simulations to compare side-by-side."}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 items-center">
                    {compareRunsList.map((r) => {
                      const checked = selectedCompareRunIds.includes(r.id);
                      return (
                        <label
                          key={r.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                            checked
                              ? "border-[#E5A93D] bg-[#E5A93D]/10 font-semibold"
                              : "border-gray-200 dark:border-white/10"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedCompareRunIds((prev) =>
                                  [...prev, r.id].slice(-4)
                                );
                              } else {
                                setSelectedCompareRunIds((prev) =>
                                  prev.filter((id) => id !== r.id)
                                );
                              }
                            }}
                          />
                          <span>
                            {r.variantName || "Base"} · {r.result?.verdict || r.status}
                          </span>
                        </label>
                      );
                    })}
                    <button
                      type="button"
                      disabled={
                        compareLoading || selectedCompareRunIds.length < 2
                      }
                      onClick={handleExecuteCompare}
                      className="px-3 py-1.5 rounded-lg bg-[#E5A93D] text-slate-950 font-bold text-xs disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {compareLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      {isArabic ? "مقارنة" : "Compare"}
                    </button>
                  </div>

                  {compareResult && (
                    <div className="space-y-4">
                      {compareResult.columns[0]?.monthlyProjections?.length >
                        0 && (
                        <ChartContainer className="h-[220px] w-full" minHeight={220}>
                          <ResponsiveContainer
                            width="100%"
                            height="100%"
                            minWidth={1}
                            minHeight={1}
                            initialDimension={{ width: 640, height: 220 }}
                          >
                            <LineChart
                              data={compareResult.columns[0].monthlyProjections.map(
                                (row, idx) => {
                                  const pt: Record<string, unknown> = {
                                    month: row.month,
                                  };
                                  compareResult.columns.forEach((col, cIdx) => {
                                    pt[`run_${cIdx}`] =
                                      col.monthlyProjections[idx]
                                        ?.cumulativeScenario ?? null;
                                  });
                                  return pt;
                                }
                              )}
                            >
                              <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                              <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                              <YAxis tick={{ fontSize: 10 }} width={62} />
                              <ReferenceLine y={0} stroke="#f43f5e" />
                              <Tooltip {...chartTooltipStyle} />
                              {compareResult.columns.map((col, cIdx) => {
                                const colors = [
                                  "#E5A93D",
                                  "#10b981",
                                  "#6366f1",
                                  "#ec4899",
                                ];
                                return (
                                  <Line
                                    key={col.runId}
                                    type="monotone"
                                    dataKey={`run_${cIdx}`}
                                    name={col.label}
                                    stroke={colors[cIdx % colors.length]}
                                    strokeWidth={2.2}
                                    dot={false}
                                  />
                                );
                              })}
                            </LineChart>
                          </ResponsiveContainer>
                        </ChartContainer>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Interactive Step-by-Step Studio Walkthrough Tour */}
      <StudioGuidedTour
        open={tourOpen}
        steps={tourSteps}
        isArabic={isArabic}
        onClose={handleCloseTour}
      />
    </div>
  );
}

export function StudioWorkspace(props: StudioWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <StudioWorkspaceInner {...props} />
    </ReactFlowProvider>
  );
}
