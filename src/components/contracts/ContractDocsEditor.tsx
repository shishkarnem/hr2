import React, { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Layers, ZoomIn, ZoomOut } from "lucide-react";
import {
  CompanyRequisite,
  ContractPageSettings,
  ContractSignatureAsset,
  ContractTemplate,
  ContractTypeKey,
  DEFAULT_CONTRACT_PAGE_SETTINGS,
  buildDefaultStarterContractHtml,
} from "@/lib/contracts/contractMacros";
import { getAuthHeaders } from "@/lib/dbClient";
import {
  A4_GAP_PX,
  A4_HEIGHT_PX,
  A4_WIDTH_PX,
  computeA4BodyBoundsPx,
  paginateContractHtmlToPages,
} from "@/lib/contracts/contractPdfExport";
import {
  computeEditorPaginationSpacers,
  createContractEditorExtensions,
  paginationPluginKey,
} from "./tiptapExtensions";
import GoogleDocsMenuBar from "./GoogleDocsMenuBar";
import SignaturePaintModal from "./SignaturePaintModal";
import ContractImportModal from "./company/ContractImportModal";
import ContractDocHeaderBar from "./company/ContractDocHeaderBar";
import { useContractDocActions } from "./company/useContractDocActions";
import SpecialSymbolsModal from "./menu/SpecialSymbolsModal";
import MacrosModal from "./modals/MacrosModal";
import SealsSignaturesModal, { SealInsertDestination } from "./modals/SealsSignaturesModal";
import RequisitesManagerModal from "./modals/RequisitesManagerModal";
import VersionHistoryModal from "./modals/VersionHistoryModal";
import ContractAuditModal from "./modals/ContractAuditModal";
import { useContractCollab } from "./collab/useContractCollab";
import ContractKonvaCanvas, { CanvasToolType } from "./collab/ContractKonvaCanvas";
import ContractCommentsDrawer from "./collab/ContractCommentsDrawer";
import { ContractHorizontalRuler, ContractVerticalRuler } from "./ruler/ContractPageRuler";
import PageMarginsSetupModal from "./ruler/PageMarginsSetupModal";
import HeaderFooterRegionEditor, {
  ContractA4PreviewPages,
  ContractA4SheetsBackdrop,
} from "./ruler/HeaderFooterRegionEditor";
import ContractOutlinePanel from "./ruler/ContractOutlinePanel";
import ContractEditorOverlays from "./editing/ContractEditorOverlays";

interface ContractDocsEditorProps {
  company: { id: string; name?: string; logo_url?: string };
  projectId?: string | null;
  employerId: string;
  employerName?: string;
  template: ContractTemplate | null;
  requisites: CompanyRequisite[];
  signatures: ContractSignatureAsset[];
  onBack: () => void;
  onSavedTemplate: (saved: ContractTemplate) => void;
  onRequisitesUpdated?: (nextList: CompanyRequisite[]) => void;
  onSignatureCreated: (sig: ContractSignatureAsset) => void;
  onDeleteSignature: (sigId: string) => void;
}

function safeParseSettings(raw?: string): ContractPageSettings {
  if (!raw) return { ...DEFAULT_CONTRACT_PAGE_SETTINGS };
  try {
    return { ...DEFAULT_CONTRACT_PAGE_SETTINGS, ...JSON.parse(raw), orientation: "portrait" };
  } catch {
    return { ...DEFAULT_CONTRACT_PAGE_SETTINGS };
  }
}

export default function ContractDocsEditor({
  company,
  projectId,
  employerId,
  employerName,
  template,
  requisites,
  signatures,
  onBack,
  onSavedTemplate,
  onRequisitesUpdated,
  onSignatureCreated,
  onDeleteSignature,
}: ContractDocsEditorProps) {
  const [tplId, setTplId] = useState<string | undefined>(template?.id || undefined);
  const [publicId, setPublicId] = useState<string>(template?.public_id || "Новый");
  const [title, setTitle] = useState<string>(template?.title || "Договор оказания услуг");
  const [contractType, setContractType] = useState<ContractTypeKey>(
    template?.contract_type || "self_employed"
  );
  const [localRequisites, setLocalRequisites] = useState<CompanyRequisite[]>(requisites);
  const [requisiteId, setRequisiteId] = useState<string>(
    template?.requisite_id || requisites.find((r) => r.is_default)?.id || requisites[0]?.id || ""
  );
  const [status, setStatus] = useState<"draft" | "active" | "archived">(template?.status || "active");
  const [availableForCandidates, setAvailableForCandidates] = useState<boolean>(
    template ? template.available_for_candidates : true
  );
  const [requireOnCertificate, setRequireOnCertificate] = useState<boolean>(
    template ? template.require_on_certificate : false
  );
  const [headerHtml, setHeaderHtml] = useState<string>(template?.header_html || "");
  const [footerHtml, setFooterHtml] = useState<string>(template?.footer_html || "");
  const [pageSettings, setPageSettings] = useState<ContractPageSettings>(() =>
    safeParseSettings(template?.page_settings_json)
  );

  // Масштаб листа A4 и адаптация под ширину экрана
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isFitWidth, setIsFitWidth] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 1100 : false
  );
  const [fitZoomPercent, setFitZoomPercent] = useState<number>(92);
  const [totalPages, setTotalPages] = useState<number>(1);
  const lastSpacerSigRef = useRef<string>("");

  // Режимы отображения и редактирования
  const [showMacrosHighlight, setShowMacrosHighlight] = useState<boolean>(true);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);
  const [canvasMode, setCanvasMode] = useState<boolean>(false);
  const [showCanvasAnnotations, setShowCanvasAnnotations] = useState<boolean>(true);
  const [canvasTool, setCanvasTool] = useState<CanvasToolType>("select");
  const [canvasStrokeColor, setCanvasStrokeColor] = useState<string>("#E7C768");

  // Сохранение / уведомления
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isPdfWorking, setIsPdfWorking] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Модальные окна и панели
  const [macrosOpen, setMacrosOpen] = useState<boolean>(false);
  const [sealsOpen, setSealsOpen] = useState<boolean>(false);
  const [requisitesOpen, setRequisitesOpen] = useState<boolean>(false);
  const [versionsOpen, setVersionsOpen] = useState<boolean>(false);
  const [auditOpen, setAuditOpen] = useState<boolean>(false);
  const [symbolsOpen, setSymbolsOpen] = useState<boolean>(false);
  const [commentsOpen, setCommentsOpen] = useState<boolean>(false);
  const [marginsOpen, setMarginsOpen] = useState<boolean>(false);
  const [showOutline, setShowOutline] = useState<boolean>(false);
  const [paintOpen, setPaintOpen] = useState<boolean>(false);
  const [paintKind, setPaintKind] = useState<"signature" | "seal">("signature");
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [importUrl, setImportUrl] = useState<string>("");
  const [importMode, setImportMode] = useState<"replace" | "append">("replace");
  const [importing, setImporting] = useState<boolean>(false);

  // Настройки вставки графики
  const [insertTarget, setInsertTarget] = useState<SealInsertDestination>("body");
  const [imgWidthPx, setImgWidthPx] = useState<number>(150);

  // Комментарии команды
  const [commentsRefreshSignal, setCommentsRefreshSignal] = useState<number>(0);
  const [openCommentsCount, setOpenCommentsCount] = useState<number>(0);
  const [selectedQuote, setSelectedQuote] = useState<string>("");

  const dbImgInputRef = useRef<HTMLInputElement | null>(null);
  const uploadImageKindRef = useRef<"logo" | "seal" | "signature">("logo");
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const bodyMeasureRef = useRef<HTMLDivElement | null>(null);
  const headerBoxRef = useRef<HTMLDivElement | null>(null);
  const footerBoxRef = useRef<HTMLDivElement | null>(null);
  const [canvasToolbarHost, setCanvasToolbarHost] = useState<HTMLDivElement | null>(null);
  const seededRef = useRef<boolean>(false);

  useEffect(() => {
    setLocalRequisites(requisites);
  }, [requisites]);

  const resolvedEmployerName = useMemo(() => {
    if (employerName && employerName.trim()) return employerName.trim();
    if (typeof window !== "undefined") {
      const cached = localStorage.getItem("employer_name");
      if (cached && cached.trim()) return cached.trim();
    }
    return "Руководитель";
  }, [employerName]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 5500);
  };

  // Онлайн-синхронизация (Yjs + Konva + presence)
  const collab = useContractCollab({
    companyId: company.id,
    templateId: tplId,
    employerId,
    employerName: resolvedEmployerName,
    onRemoteVersionSaved: (ver, author) => showToast(`${author} сохранил версию договора v${ver}`),
    onRemoteCommentsChanged: () => setCommentsRefreshSignal((n) => n + 1),
  });

  const initialHtml = useMemo(
    () => template?.content_html || buildDefaultStarterContractHtml(contractType),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [template?.id]
  );

  const editor = useEditor(
    {
      extensions: createContractEditorExtensions({
        ydoc: collab.ydoc,
        collabProvider: collab.collabProvider,
        userName: resolvedEmployerName,
        userColor: collab.userColor,
      }),
      onSelectionUpdate: ({ editor: ed }) => {
        const { from, to, empty } = ed.state.selection;
        setSelectedQuote(empty ? "" : ed.state.doc.textBetween(from, to, " ").trim().slice(0, 220));
      },
    },
    [collab.ydoc, collab.collabProvider]
  );

  // Сброс и первичное наполнение при смене шаблона
  useEffect(() => {
    seededRef.current = false;
    if (!template) return;
    setTplId(template.id || undefined);
    setPublicId(template.public_id || "Новый");
    setTitle(template.title);
    setContractType(template.contract_type);
    setRequisiteId(
      template.requisite_id ||
        localRequisites.find((r) => r.is_default)?.id ||
        localRequisites[0]?.id ||
        ""
    );
    setStatus(template.status);
    setAvailableForCandidates(template.available_for_candidates);
    setRequireOnCertificate(template.require_on_certificate);
    setHeaderHtml(template.header_html || "");
    setFooterHtml(template.footer_html || "");
    setPageSettings(safeParseSettings(template.page_settings_json));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template?.id]);

  // Инициализация пустой комнаты Y.Doc после room:init
  useEffect(() => {
    if (!editor || seededRef.current) return;
    if (collab.roomInitialized) {
      if (collab.roomSeedNeeded && editor.getText().trim().length === 0 && initialHtml) {
        seededRef.current = true;
        editor.commands.setContent(initialHtml);
        collab.markSeedDone();
      } else if (!collab.roomSeedNeeded) {
        seededRef.current = true;
      }
    }
  }, [editor, collab.roomInitialized, collab.roomSeedNeeded, initialHtml, collab]);

  // Автономный резервный старт, если WS не успел ответить за 1.3 сек
  useEffect(() => {
    if (!editor || seededRef.current) return;
    const timer = setTimeout(() => {
      if (!seededRef.current && editor && editor.getText().trim().length === 0 && initialHtml) {
        seededRef.current = true;
        editor.commands.setContent(initialHtml);
      }
    }, 1300);
    return () => clearTimeout(timer);
  }, [editor, initialHtml]);

  // Наблюдатель ширины области для «По ширине»
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateFit = () => {
      const avail = el.clientWidth;
      if (avail > 0) {
        setFitZoomPercent(Math.max(45, Math.min(130, Math.floor(((avail - 24) / A4_WIDTH_PX) * 100))));
      }
    };
    updateFit();
    const ro = new ResizeObserver(updateFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeRequisite = useMemo(
    () =>
      localRequisites.find((r) => r.id === requisiteId) ||
      localRequisites.find((r) => r.is_default) ||
      localRequisites[0] ||
      null,
    [localRequisites, requisiteId]
  );

  useEffect(() => {
    if (!editor) return;
    const storage = (editor.storage as any).macroToken;
    if (storage) {
      storage.mediaUrls = {
        "company.logo_img": activeRequisite?.logo_url || company?.logo_url || "",
        "company.seal_img": activeRequisite?.seal_url || "",
        "company.signature_img": activeRequisite?.signature_url || "",
      };
      if (editor.view) {
        editor.view.dispatch(
          editor.state.tr.setMeta("macroMediaUpdated", Date.now()).setMeta("addToHistory", false)
        );
      }
    }
  }, [editor, activeRequisite?.logo_url, activeRequisite?.seal_url, activeRequisite?.signature_url, company?.logo_url]);

  const a4Bounds = useMemo(() => computeA4BodyBoundsPx(pageSettings), [pageSettings]);

  // Автоматическая разметка дискретных страниц A4 (794×1123 px + разрыв 24 px) без изменения текста
  useEffect(() => {
    if (isPreviewMode || !editor) return;
    let rafId = 0;

    const runPagination = () => {
      rafId = 0;
      const { spacers, totalPages: nextPages } = computeEditorPaginationSpacers(editor, a4Bounds);
      setTotalPages(nextPages);

      const sig = spacers.map((s) => `${s.pos}:${s.marginTopPx}`).join("|");
      if (sig !== lastSpacerSigRef.current && editor.view) {
        lastSpacerSigRef.current = sig;
        const tr = editor.state.tr.setMeta(paginationPluginKey, spacers).setMeta("addToHistory", false);
        editor.view.dispatch(tr);
      }
    };

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(runPagination);
    };

    schedule();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (ro && bodyMeasureRef.current) ro.observe(bodyMeasureRef.current);
    editor.on("update", schedule);
    editor.on("transaction", schedule);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      editor.off("update", schedule);
      editor.off("transaction", schedule);
    };
  }, [editor, isPreviewMode, a4Bounds]);

  const effectiveZoom = isFitWidth ? fitZoomPercent : zoomPercent;
  const scale = effectiveZoom / 100;

  const insertImageOrStamp = (
    url: string,
    label: string,
    destination: SealInsertDestination = insertTarget,
    widthPx = imgWidthPx,
    heightPx?: number
  ) => {
    if (destination === "canvas") {
      const defaultY = Math.max(140, Math.min(totalStackHeightPx - 220, 620));
      collab.upsertCanvasObject({
        id: `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "stamp",
        layerType: "print",
        x: 420,
        y: defaultY,
        width: widthPx,
        height: heightPx || Math.round(widthPx * 0.65),
        rotation: 0,
        imageUrl: url,
      });
      setCanvasMode(true);
      setCanvasTool("select");
      showToast("Печать/подпись добавлена поверх листа на канву — перетащите в нужное место");
      return;
    }

    const hStyle = heightPx ? `height:${heightPx}px;` : "height:auto;";
    const imgHtml = `<img src="${url}" alt="${label.replace(/"/g, "")}" style="width:${widthPx}px;${hStyle}object-fit:contain;display:inline-block;vertical-align:middle;" />`;
    if (destination === "header") {
      setPageSettings((p) => ({ ...p, showHeader: true }));
      setHeaderHtml((prev) => `${prev ? `${prev} ` : ""}${imgHtml}`);
      showToast("Элемент вставлен в верхний колонтитул");
      return;
    }
    if (destination === "footer") {
      setPageSettings((p) => ({ ...p, showFooter: true }));
      setFooterHtml((prev) => `${prev ? `${prev} ` : ""}${imgHtml}`);
      showToast("Элемент вставлен в нижний колонтитул");
      return;
    }
    editor
      ?.chain()
      .focus()
      .setImage({ src: url, alt: label })
      .updateAttributes("image", {
        width: `${widthPx}px`,
        height: heightPx ? `${heightPx}px` : "auto",
      })
      .run();
  };

  const actions = useContractDocActions({
    company,
    projectId: projectId ?? template?.project_id ?? null,
    employerId,
    editor,
    tplId,
    publicId,
    title,
    contractType,
    requisiteId,
    activeRequisite,
    status,
    availableForCandidates,
    requireOnCertificate,
    headerHtml,
    footerHtml,
    pageSettings,
    lastPdfUrl: template?.last_pdf_url,
    canvasObjects: collab.canvasObjects,
    importMode,
    importUrl,
    setTplId: (id) => setTplId(id),
    setPublicId,
    setHeaderHtml,
    setFooterHtml,
    setPageSettings,
    setIsSaving,
    setIsPdfWorking,
    setImporting,
    setImportOpen,
    setImportUrl,
    onSavedTemplate,
    onSignatureCreated,
    notifyVersionSaved: collab.notifyVersionSaved,
    insertImageOrStamp: (url, lbl) => insertImageOrStamp(url, lbl),
    showToast,
  });

  const handleBindAssetToRequisite = async (sig: ContractSignatureAsset) => {
    if (!activeRequisite) {
      showToast("Сначала выберите или создайте реквизиты компании");
      setRequisitesOpen(true);
      return;
    }
    const field = sig.kind === "seal" ? "seal_url" : sig.kind === "signature" ? "signature_url" : "logo_url";
    const fieldLabel = sig.kind === "seal" ? "Печать" : sig.kind === "signature" ? "Подпись руководителя" : "Логотип";
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(company.id)}/contracts/requisites/${encodeURIComponent(activeRequisite.id)}`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify({ ...activeRequisite, [field]: sig.image_url }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось обновить реквизиты");
      const updatedReq: CompanyRequisite = data.requisite;
      const nextList = localRequisites.map((r) => (r.id === updatedReq.id ? updatedReq : r));
      setLocalRequisites(nextList);
      onRequisitesUpdated?.(nextList);
      showToast(`${fieldLabel} привязана к реквизитам «${updatedReq.title}» для макросов`);
    } catch (err: any) {
      showToast(err?.message || "Ошибка привязки к реквизитам");
    }
  };

  const handleJumpToClientCaret = (clientId: number) => {
    if (!editor) return;
    const states = collab.awareness?.getStates?.() as Map<number, any> | undefined;
    const targetName = states?.get(clientId)?.user?.name;
    const carets = Array.from(editor.view.dom.querySelectorAll(".collaboration-carets__caret")) as HTMLElement[];
    const match = carets.find((el) => el.getAttribute("data-caret-user") === targetName);
    if (match) {
      match.scrollIntoView({ behavior: "smooth", block: "center" });
      showToast(`Переход к курсору: ${targetName}`);
    } else {
      showToast(`${targetName || "Коллега"} сейчас в документе, курсор пока не установлен в текст`);
    }
  };

  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => actions.handleSaveToDb();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const wordCount = editor?.storage.characterCount?.words() || 0;
  const charCount = editor?.storage.characterCount?.characters() || 0;
  const previewPages = useMemo(() => {
    if (!isPreviewMode) return [];
    const resolvedBody = actions.buildResolvedHtml(editor?.getHTML() || "");
    return paginateContractHtmlToPages(resolvedBody, pageSettings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreviewMode, editor, pageSettings, activeRequisite, title, contractType]);

  const displayPagesCount = isPreviewMode ? Math.max(1, previewPages.length) : totalPages;
  const totalStackHeightPx =
    displayPagesCount * A4_HEIGHT_PX + Math.max(0, displayPagesCount - 1) * A4_GAP_PX;
  const showRuler = pageSettings.showRuler !== false;

  return (
    <div className="space-y-4">
      <input
        ref={dbImgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0] || null;
          e.target.value = "";
          actions.handleUploadDbImage(f, uploadImageKindRef.current);
        }}
      />

      <ContractDocHeaderBar
        company={company}
        tplId={tplId}
        publicId={publicId}
        title={title}
        onChangeTitle={setTitle}
        contractType={contractType}
        onChangeContractType={setContractType}
        activeRequisite={activeRequisite}
        onOpenRequisitesModal={() => setRequisitesOpen(true)}
        status={status}
        onChangeStatus={setStatus}
        availableForCandidates={availableForCandidates}
        onChangeAvailableForCandidates={setAvailableForCandidates}
        requireOnCertificate={requireOnCertificate}
        onChangeRequireOnCertificate={setRequireOnCertificate}
        lastPdfUrl={template?.last_pdf_url}
        notice={notice}
        connected={collab.connected}
        onlineUsers={collab.onlineUsers}
        awareness={collab.awareness}
        onJumpToClientCaret={handleJumpToClientCaret}
        onBack={onBack}
      />

      <div className="contract-no-print">
        <GoogleDocsMenuBar
          editor={editor}
          zoomPercent={effectiveZoom}
          isFitWidth={isFitWidth}
          onChangeZoom={(z, fit) => {
            setIsFitWidth(Boolean(fit));
            if (!fit) setZoomPercent(z);
          }}
          showMacrosHighlight={showMacrosHighlight}
          onToggleMacrosHighlight={() => setShowMacrosHighlight((v) => !v)}
          showHeaderFooter={pageSettings.showHeader || pageSettings.showFooter}
          onToggleHeaderFooter={() =>
            setPageSettings((p) => ({ ...p, showHeader: !p.showHeader, showFooter: !p.showFooter }))
          }
          showRuler={showRuler}
          onToggleRuler={() => setPageSettings((p) => ({ ...p, showRuler: p.showRuler === false }))}
          showOutline={showOutline}
          onToggleOutline={() => setShowOutline((v) => !v)}
          canvasMode={canvasMode}
          onToggleCanvasMode={() => setCanvasMode((v) => !v)}
          showCanvasAnnotations={showCanvasAnnotations}
          onToggleCanvasAnnotations={() => setShowCanvasAnnotations((v) => !v)}
          onSaveDb={() => actions.handleSaveToDb()}
          onExportPdfDownload={actions.handleDownloadPdf}
          onSavePdfToDb={actions.handleSavePdfToDb}
          onOpenImportModal={() => setImportOpen(true)}
          onOpenPageSetupModal={() => setMarginsOpen(true)}
          onOpenMacrosModal={() => setMacrosOpen(true)}
          onOpenSealsModal={() => setSealsOpen(true)}
          onOpenRequisitesModal={() => setRequisitesOpen(true)}
          onOpenVersionsModal={() => setVersionsOpen(true)}
          onOpenAuditModal={() => setAuditOpen(true)}
          onOpenSymbolsModal={() => setSymbolsOpen(true)}
          onOpenCommentsModal={() => setCommentsOpen(true)}
          openCommentsCount={openCommentsCount}
          onOpenSignaturePaint={(kind) => {
            setPaintKind(kind);
            setPaintOpen(true);
          }}
          onInsertDbImage={() => {
            uploadImageKindRef.current = "logo";
            dbImgInputRef.current?.click();
          }}
          onCreateNewTemplate={() => {
            setTplId(undefined);
            setPublicId("Новый");
            editor?.commands.setContent(buildDefaultStarterContractHtml(contractType));
            showToast("Создан новый чистый бланк договора");
          }}
          onTogglePreview={() => setIsPreviewMode((v) => !v)}
          isPreviewMode={isPreviewMode}
          isSaving={isSaving || isPdfWorking}
        />
      </div>

      {/* Слот панели инструментов Konva-канвы без масштабирования */}
      <div ref={setCanvasToolbarHost} />

      {/* Область структуры документа + интерактивных линеек + листа A4 (210 × 297 мм) */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <ContractOutlinePanel
          isOpen={showOutline}
          onClose={() => setShowOutline(false)}
          editor={editor}
        />

        <div ref={viewportRef} className="flex-1 min-w-0 w-full overflow-x-auto custom-gold-scrollbar pb-4">
          {showRuler && !isPreviewMode && (
            <ContractHorizontalRuler
              editor={editor}
              scale={scale}
              pageSettings={pageSettings}
              onChangePageSettings={setPageSettings}
              onOpenPageSetup={() => setMarginsOpen(true)}
            />
          )}

          <div className="mx-auto flex items-start justify-center gap-2">
            {showRuler && !isPreviewMode && (
              <ContractVerticalRuler
                scale={scale}
                totalPages={displayPagesCount}
                pageSettings={pageSettings}
                onChangePageSettings={setPageSettings}
                onOpenPageSetup={() => setMarginsOpen(true)}
              />
            )}

            <div
              style={{
                width: `${Math.round(A4_WIDTH_PX * scale)}px`,
                minHeight: `${Math.round(totalStackHeightPx * scale)}px`,
              }}
              className="relative shrink-0"
            >
              <div
                ref={sheetRef}
                style={{
                  width: `${A4_WIDTH_PX}px`,
                  height: `${totalStackHeightPx}px`,
                  fontFamily: pageSettings.defaultFontFamily,
                  fontSize: `${pageSettings.defaultFontSizePt}pt`,
                  lineHeight: pageSettings.defaultLineHeight || "1.45",
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
                className={`contract-a4-stack relative ${showMacrosHighlight ? "show-macros" : ""}`}
              >
                {isPreviewMode ? (
                  <ContractA4PreviewPages
                    previewPages={previewPages}
                    displayPagesCount={displayPagesCount}
                    pageSettings={pageSettings}
                    a4Bounds={a4Bounds}
                    resolvedHeaderHtml={actions.buildResolvedHtml(headerHtml)}
                    resolvedFooterHtml={actions.buildResolvedHtml(footerHtml)}
                  />
                ) : (
                  <>
                    <ContractA4SheetsBackdrop
                      displayPagesCount={displayPagesCount}
                      pageSettings={pageSettings}
                      hasHeaderHtml={Boolean(headerHtml.trim())}
                      resolvedHeaderHtml={actions.buildResolvedHtml(headerHtml)}
                      resolvedFooterHtml={actions.buildResolvedHtml(footerHtml)}
                    />

                    {/* Слой 2: Редактируемый верхний и нижний колонтитул на 1-м листе */}
                    {pageSettings.showHeader && (
                      <div
                        ref={headerBoxRef}
                        style={{
                          top: `${pageSettings.headerTopMm ?? 8}mm`,
                          left: `${pageSettings.marginLeftMm}mm`,
                          right: `${pageSettings.marginRightMm}mm`,
                        }}
                        className="absolute z-20"
                      >
                        <HeaderFooterRegionEditor
                          region="header"
                          html={headerHtml}
                          onChangeHtml={setHeaderHtml}
                          offsetMm={pageSettings.headerTopMm ?? 8}
                          onOpenSealsForRegion={() => {
                            setInsertTarget("header");
                            setSealsOpen(true);
                          }}
                        />
                      </div>
                    )}

                    {(pageSettings.showFooter || pageSettings.showPageNumbers) && (
                      <div
                        ref={footerBoxRef}
                        style={{
                          top: `${A4_HEIGHT_PX - a4Bounds.bodyBottomPx + 4}px`,
                          left: `${pageSettings.marginLeftMm}mm`,
                          right: `${pageSettings.marginRightMm}mm`,
                        }}
                        className="absolute z-20"
                      >
                        <div className="space-y-0.5">
                          <HeaderFooterRegionEditor
                            region="footer"
                            html={footerHtml}
                            onChangeHtml={setFooterHtml}
                            offsetMm={pageSettings.footerBottomMm ?? 8}
                            onOpenSealsForRegion={() => {
                              setInsertTarget("footer");
                              setSealsOpen(true);
                            }}
                          />
                          {pageSettings.showPageNumbers && (
                            <div className="contract-no-print text-right text-[11px] text-slate-500 pr-2">
                              Стр. 1 из {displayPagesCount}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Слой 3: Поток текста ProseMirror с автоматической разбивкой по А4 */}
                    <div
                      onClick={(e) => {
                        if (!canvasMode && !editor?.isFocused && e.target === e.currentTarget) {
                          editor?.commands.focus();
                        }
                      }}
                      style={{
                        paddingTop: `${a4Bounds.bodyTopPx}px`,
                        paddingLeft: `${pageSettings.marginLeftMm}mm`,
                        paddingRight: `${pageSettings.marginRightMm}mm`,
                      }}
                      className="relative z-10 overflow-visible"
                    >
                      <div ref={bodyMeasureRef} className="w-full">
                        <EditorContent editor={editor} />
                      </div>
                    </div>
                  </>
                )}

                <ContractKonvaCanvas
                  active={canvasMode && !isPreviewMode}
                  showAnnotations={showCanvasAnnotations}
                  widthPx={A4_WIDTH_PX}
                  heightPx={totalStackHeightPx}
                  tool={canvasTool}
                  onChangeTool={setCanvasTool}
                  strokeColor={canvasStrokeColor}
                  onChangeStrokeColor={setCanvasStrokeColor}
                  objects={collab.canvasObjects}
                  remotePointers={collab.remotePointers}
                  onUpsertObject={collab.upsertCanvasObject}
                  onDeleteObject={collab.deleteCanvasObject}
                  onClearAnnotations={() => collab.clearCanvasLayer("annotation")}
                  onBroadcastPointer={collab.broadcastCanvasPointer}
                  toolbarHost={canvasToolbarHost}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Нижняя строка состояния документа */}
      <div className="contract-no-print bg-transparent backdrop-blur-2xl border border-white/20 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[14px] text-white shadow-lg">
        <div className="flex flex-wrap items-center gap-4">
          <span>Формат: А4 (210 × 297 мм — фиксированный)</span>
          <span className="font-semibold text-[#F4EE8E]">Страниц: {displayPagesCount}</span>
          <span>Слов: {wordCount}</span>
          <span>Символов: {charCount}</span>
          <span className="text-[#F4EE8E]">
            {collab.connected ? "Совместная синхронизация активна" : "Автономный режим"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => editor?.chain().focus().setPageBreak().run()}
            className="px-3 py-1 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold cursor-pointer hover:border-[#E7C768]"
          >
            + Новая страница
          </button>
          <button
            type="button"
            onClick={() => setCanvasMode((v) => !v)}
            className={`px-3 py-1 rounded-xl border text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer ${
              canvasMode ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/25 text-white"
            }`}
          >
            <Layers className="w-4 h-4 text-[#E7C768]" />
            <span>{canvasMode ? "Перейти к тексту" : "Режим канвы"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsFitWidth(false);
              setZoomPercent((z) => Math.max(55, z - 10));
            }}
            className="p-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] cursor-pointer"
            title="Уменьшить масштаб"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="min-w-[54px] text-center font-semibold text-[#F4EE8E]">{effectiveZoom}%</span>
          <button
            type="button"
            onClick={() => {
              setIsFitWidth(false);
              setZoomPercent((z) => Math.min(140, z + 10));
            }}
            className="p-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] cursor-pointer"
            title="Увеличить масштаб"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Модальные окна настроек, макросов, печатей, реквизитов и версий */}
      <MacrosModal
        isOpen={macrosOpen}
        onClose={() => setMacrosOpen(false)}
        activeRequisite={activeRequisite}
        company={company}
        onInsertMacro={(macroKey, opts) =>
          editor?.chain().focus().insertMacroToken(macroKey, opts).run()
        }
        onInsertHtmlBlock={(html) => editor?.chain().focus().insertContent(html).run()}
      />

      <SealsSignaturesModal
        isOpen={sealsOpen}
        onClose={() => setSealsOpen(false)}
        signatures={signatures}
        insertTarget={insertTarget}
        onChangeInsertTarget={setInsertTarget}
        imgWidthPx={imgWidthPx}
        onChangeImgWidthPx={setImgWidthPx}
        onOpenPaint={(kind) => {
          setPaintKind(kind);
          setPaintOpen(true);
        }}
        onTriggerUploadDbImage={(kind) => {
          uploadImageKindRef.current = kind;
          dbImgInputRef.current?.click();
        }}
        onInsertAsset={(url, assetTitle, dest, wPx, hPx) =>
          insertImageOrStamp(url, assetTitle, dest, wPx, hPx)
        }
        onInsertMediaMacro={(macroKey, wMm, hMm) => {
          editor?.chain().focus().insertMacroToken(macroKey, { widthMm: wMm, heightMm: hMm }).run();
          showToast(`Макрос {{${macroKey}}} (${wMm}×${hMm} мм) вставлен в документ`);
        }}
        onBindToRequisite={handleBindAssetToRequisite}
        onDeleteSignature={onDeleteSignature}
      />

      <PageMarginsSetupModal
        isOpen={marginsOpen}
        onClose={() => setMarginsOpen(false)}
        editor={editor}
        pageSettings={pageSettings}
        onApplyPageSettings={(next) => {
          setPageSettings(next);
          showToast("Поля страницы А4 и отступы применены");
        }}
      />

      <RequisitesManagerModal
        isOpen={requisitesOpen}
        onClose={() => setRequisitesOpen(false)}
        companyId={company.id}
        employerId={employerId}
        requisites={localRequisites}
        selectedRequisiteId={requisiteId}
        onSelectRequisiteId={setRequisiteId}
        onRequisitesChanged={(nextList, createdId) => {
          setLocalRequisites(nextList);
          onRequisitesUpdated?.(nextList);
          if (createdId) setRequisiteId(createdId);
        }}
        onSignatureCreated={onSignatureCreated}
      />

      <VersionHistoryModal
        isOpen={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        companyId={company.id}
        templateId={tplId}
        currentHtml={editor?.getHTML() || ""}
        currentHeaderHtml={headerHtml}
        currentFooterHtml={footerHtml}
        currentCanvasJson={JSON.stringify(collab.canvasObjects)}
        onRestored={(html, hdr, ftr, canvasJson, updatedTpl) => {
          if (editor && html) editor.commands.setContent(html);
          setHeaderHtml(hdr);
          setFooterHtml(ftr);
          try {
            const parsedCanvas = JSON.parse(canvasJson || "[]");
            if (Array.isArray(parsedCanvas)) collab.setCanvasObjects(parsedCanvas);
          } catch {}
          if (updatedTpl) onSavedTemplate(updatedTpl);
          showToast("Версия договора восстановлена");
        }}
      />

      <ContractAuditModal
        isOpen={auditOpen}
        onClose={() => setAuditOpen(false)}
        contentHtml={editor?.getHTML() || ""}
        headerHtml={headerHtml}
        footerHtml={footerHtml}
        activeRequisite={activeRequisite}
        canvasObjects={collab.canvasObjects}
        wordCount={wordCount}
        charCount={charCount}
        onOpenRequisitesModal={() => setRequisitesOpen(true)}
      />

      <SpecialSymbolsModal isOpen={symbolsOpen} onClose={() => setSymbolsOpen(false)} onInsertSymbol={(sym) => editor?.chain().focus().insertContent(sym).run()} />

      <ContractCommentsDrawer
        isOpen={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        companyId={company.id}
        templateId={tplId}
        selectedQuote={selectedQuote}
        refreshSignal={commentsRefreshSignal}
        onCommentsMutated={() => collab.notifyCommentsChanged()}
        onOpenCountChanged={setOpenCommentsCount}
      />

      <SignaturePaintModal
        isOpen={paintOpen}
        onClose={() => setPaintOpen(false)}
        kind={paintKind}
        ownerId={employerId}
        onSaved={async (res) => {
          try {
            const resp = await fetch(`/api/companies/${encodeURIComponent(company.id)}/contracts/signatures`, {
              method: "POST",
              headers: getAuthHeaders(),
              body: JSON.stringify({ kind: res.kind, title: res.title, image_url: res.original_url }),
            });
            const data = await resp.json();
            if (resp.ok && data.signature) onSignatureCreated(data.signature);
            insertImageOrStamp(res.original_url, res.title, insertTarget, res.widthPx, res.heightPx);
          } catch (err: any) {
            showToast(err?.message || "Не удалось привязать подпись");
          }
        }}
      />

      <ContractImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        importMode={importMode}
        onChangeImportMode={setImportMode}
        importUrl={importUrl}
        onChangeImportUrl={setImportUrl}
        importing={importing}
        onImportFile={actions.handleImportFile}
        onImportGoogleDocs={actions.handleImportGoogleDocs}
      />

      <ContractEditorOverlays
        editor={editor}
        activeRequisite={activeRequisite}
        company={company}
        disabled={isPreviewMode || canvasMode || macrosOpen || sealsOpen || requisitesOpen || versionsOpen || auditOpen || symbolsOpen || marginsOpen || paintOpen || importOpen}
        onOpenComments={() => setCommentsOpen(true)}
        onOpenMacros={() => setMacrosOpen(true)}
        onShowToast={showToast}
      />
    </div>
  );
}
