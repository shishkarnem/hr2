import type React from "react";
import { Editor } from "@tiptap/react";
import {
  CompanyRequisite,
  ContractCanvasObject,
  ContractPageSettings,
  ContractSignatureAsset,
  ContractTemplate,
  ContractTypeKey,
  resolveContractMacrosInHtml,
} from "@/lib/contracts/contractMacros";
import {
  downloadPdfBlob,
  generateAndUploadContractPdf,
  generateContractPdfBlob,
} from "@/lib/contracts/contractPdfExport";
import { FileUploadService } from "@/services/FileUploadService";
import { getAuthHeaders } from "@/lib/dbClient";

export function useContractDocActions(params: {
  company: { id: string; name?: string; logo_url?: string };
  projectId?: string | null;
  employerId: string;
  editor: Editor | null;
  tplId?: string;
  publicId: string;
  title: string;
  contractType: ContractTypeKey;
  requisiteId: string;
  activeRequisite: CompanyRequisite | null;
  status: "draft" | "active" | "archived";
  availableForCandidates: boolean;
  requireOnCertificate: boolean;
  headerHtml: string;
  footerHtml: string;
  pageSettings: ContractPageSettings;
  lastPdfUrl?: string;
  canvasObjects: ContractCanvasObject[];
  importMode: "replace" | "append";
  importUrl: string;
  setTplId: (id: string) => void;
  setPublicId: (pid: string) => void;
  setHeaderHtml?: (html: string) => void;
  setFooterHtml?: (html: string) => void;
  setPageSettings?: React.Dispatch<React.SetStateAction<ContractPageSettings>>;
  setIsSaving: (v: boolean) => void;
  setIsPdfWorking: (v: boolean) => void;
  setImporting: (v: boolean) => void;
  setImportOpen: (v: boolean) => void;
  setImportUrl: (v: string) => void;
  onSavedTemplate: (saved: ContractTemplate) => void;
  onSignatureCreated: (sig: ContractSignatureAsset) => void;
  notifyVersionSaved: (v: number) => void;
  insertImageOrStamp: (url: string, label: string) => void;
  showToast: (msg: string) => void;
}) {
  const buildResolvedHtml = (rawHtml: string) =>
    resolveContractMacrosInHtml(rawHtml, {
      requisite: params.activeRequisite,
      company: params.company,
      useSampleFallback: true,
    });

  const handleSaveToDb = async (overridePdfUrl?: string) => {
    if (!params.editor) return;
    params.setIsSaving(true);
    try {
      const payload = {
        title: params.title.trim() || "Договор",
        project_id: params.projectId ?? null,
        contract_type: params.contractType,
        requisite_id: params.requisiteId || null,
        status: params.status,
        available_for_candidates: params.availableForCandidates,
        require_on_certificate: params.requireOnCertificate,
        content_json: JSON.stringify(params.editor.getJSON()),
        content_html: params.editor.getHTML(),
        header_html: params.headerHtml,
        footer_html: params.footerHtml,
        page_settings_json: JSON.stringify({ ...params.pageSettings, orientation: "portrait" }),
        last_pdf_url: overridePdfUrl || params.lastPdfUrl || "",
      };

      const endpoint = params.tplId
        ? `/api/companies/${encodeURIComponent(params.company.id)}/contracts/templates/${encodeURIComponent(params.tplId)}`
        : `/api/companies/${encodeURIComponent(params.company.id)}/contracts/templates`;

      const res = await fetch(endpoint, {
        method: params.tplId ? "PUT" : "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Не удалось сохранить договор");

      params.setTplId(json.template.id);
      params.setPublicId(json.template.public_id);
      params.onSavedTemplate(json.template);
      params.notifyVersionSaved(Number(json.template.version || 1));
      params.showToast(`Договор ${json.template.public_id} сохранён в базу данных (версия ${json.template.version})`);
    } catch (err: any) {
      params.showToast(err?.message || "Ошибка сохранения договора");
    } finally {
      params.setIsSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!params.editor) return;
    params.setIsPdfWorking(true);
    try {
      const { blob, filename } = await generateContractPdfBlob({
        title: params.title,
        bodyHtml: buildResolvedHtml(params.editor.getHTML()),
        headerHtml: buildResolvedHtml(params.headerHtml),
        footerHtml: buildResolvedHtml(params.footerHtml),
        pageSettings: { ...params.pageSettings, orientation: "portrait" },
        canvasObjects: params.canvasObjects,
        filename: `${params.title}_${params.publicId}`,
      });
      downloadPdfBlob(blob, filename);
      params.showToast(`PDF (${filename}) скачан на устройство`);
    } catch (err: any) {
      params.showToast(err?.message || "Ошибка генерации PDF");
    } finally {
      params.setIsPdfWorking(false);
    }
  };

  const handleSavePdfToDb = async () => {
    if (!params.editor) return;
    params.setIsPdfWorking(true);
    try {
      const uploaded = await generateAndUploadContractPdf({
        title: params.title,
        bodyHtml: buildResolvedHtml(params.editor.getHTML()),
        headerHtml: buildResolvedHtml(params.headerHtml),
        footerHtml: buildResolvedHtml(params.footerHtml),
        pageSettings: { ...params.pageSettings, orientation: "portrait" },
        canvasObjects: params.canvasObjects,
        filename: `${params.title}_${params.publicId}`,
        ownerId: params.employerId,
        description: `Шаблон договора ${params.publicId}: ${params.title}`,
      });
      await handleSaveToDb(uploaded.original_url);
      params.showToast("PDF сформирован и сохранён в базу данных компании");
    } catch (err: any) {
      params.showToast(err?.message || "Ошибка сохранения PDF в БД");
    } finally {
      params.setIsPdfWorking(false);
    }
  };

  const applyImportedResult = (data: any) => {
    if (params.editor && data.html) {
      if (params.importMode === "replace") params.editor.commands.setContent(data.html);
      else params.editor.chain().focus().insertContent(data.html).run();
    }
    if (params.importMode === "replace") {
      if (data.headerHtml && params.setHeaderHtml) {
        params.setHeaderHtml(data.headerHtml);
        params.setPageSettings?.((p) => ({ ...p, showHeader: true }));
      }
      if (data.footerHtml && params.setFooterHtml) {
        params.setFooterHtml(data.footerHtml);
        params.setPageSettings?.((p) => ({ ...p, showFooter: true }));
      }
      if (data.pageSettings && params.setPageSettings) {
        params.setPageSettings((p) => ({ ...p, ...data.pageSettings, orientation: "portrait" }));
      }
    }
    if (Array.isArray(data.savedSignatures)) {
      for (const sig of data.savedSignatures) {
        if (sig?.id) params.onSignatureCreated(sig);
      }
    }
  };

  const handleUploadDbImage = async (
    file: File | null,
    kind: "logo" | "seal" | "signature" = "logo"
  ) => {
    if (!file) return;
    try {
      const uploaded = await FileUploadService.uploadFileResult(file, {
        custom_name: file.name,
        owner_id: params.employerId,
        description: `Графика договора (${params.company.name || params.company.id})`,
      });
      const url = uploaded.original_url || uploaded.url;
      const res = await fetch(`/api/companies/${encodeURIComponent(params.company.id)}/contracts/signatures`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          kind,
          title: file.name.replace(/\.[^.]+$/, ""),
          image_url: url,
        }),
      });
      const data = await res.json();
      if (res.ok && data.signature) params.onSignatureCreated(data.signature);
      params.insertImageOrStamp(url, file.name);
      params.showToast("Изображение сохранено в базу данных и добавлено");
    } catch (err: any) {
      params.showToast(err?.message || "Ошибка загрузки изображения в БД");
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    params.setImporting(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Ошибка чтения файла"));
        reader.readAsDataURL(file);
      });
      const res = await fetch(`/api/companies/${encodeURIComponent(params.company.id)}/contracts/import-file`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ base64, filename: file.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось импортировать файл");

      applyImportedResult(data);
      params.setImportOpen(false);
      params.showToast(`Импортировано из ${file.name}`);
    } catch (err: any) {
      params.showToast(err?.message || "Ошибка импорта документа");
    } finally {
      params.setImporting(false);
    }
  };

  const handleImportGoogleDocs = async () => {
    if (!params.importUrl.trim()) return;
    params.setImporting(true);
    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(params.company.id)}/contracts/import-gdocs`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ url: params.importUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Ошибка импорта Google Документа");

      applyImportedResult(data);
      params.setImportOpen(false);
      params.setImportUrl("");
      params.showToast("Документ Google Docs загружен в редактор");
    } catch (err: any) {
      params.showToast(err?.message || "Не удалось загрузить Google Документ");
    } finally {
      params.setImporting(false);
    }
  };

  return {
    buildResolvedHtml,
    handleSaveToDb,
    handleDownloadPdf,
    handleSavePdfToDb,
    handleUploadDbImage,
    handleImportFile,
    handleImportGoogleDocs,
  };
}
