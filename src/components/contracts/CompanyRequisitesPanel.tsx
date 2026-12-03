import React, { useState } from "react";
import { Building2, Check, Loader2, PenTool, Plus, Stamp, Trash2 } from "lucide-react";
import { CompanyRequisite, ContractSignatureAsset } from "@/lib/contracts/contractMacros";
import { getJurisdictionSpec } from "@/lib/contracts/jurisdictions/jurisdictionsCatalog";
import { getAuthHeaders } from "@/lib/dbClient";
import { FileUploadService } from "@/services/FileUploadService";
import SignaturePaintModal from "./SignaturePaintModal";
import { ContractHelpTrigger } from "./menu/ContractHelpModal";
import { EMPTY_REQUISITE_FORM, RequisiteFormBody } from "./requisites/RequisiteFormBody";

interface CompanyRequisitesPanelProps {
  companyId: string;
  employerId: string;
  requisites: CompanyRequisite[];
  signatures: ContractSignatureAsset[];
  onRefresh: () => Promise<void>;
}

export default function CompanyRequisitesPanel({
  companyId,
  employerId,
  requisites,
  signatures,
  onRefresh,
}: CompanyRequisitesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<CompanyRequisite>>(EMPTY_REQUISITE_FORM);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [paintKind, setPaintKind] = useState<"signature" | "seal" | null>(null);

  const startCreate = () => {
    setEditingId("new");
    setForm({ ...EMPTY_REQUISITE_FORM, is_default: requisites.length === 0 });
  };

  const startEdit = (req: CompanyRequisite) => {
    setEditingId(req.id);
    setForm({ ...EMPTY_REQUISITE_FORM, ...req });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const isNew = editingId === "new";
      const url = isNew
        ? `/api/companies/${encodeURIComponent(companyId)}/contracts/requisites`
        : `/api/companies/${encodeURIComponent(companyId)}/contracts/requisites/${encodeURIComponent(editingId!)}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Ошибка сохранения реквизитов");
      setEditingId(null);
      await onRefresh();
      setMsg("Реквизиты сохранены в базе данных");
    } catch (err: any) {
      setMsg(err?.message || "Не удалось сохранить реквизиты");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReq = async (reqId: string) => {
    const res = await fetch(
      `/api/companies/${encodeURIComponent(companyId)}/contracts/requisites/${encodeURIComponent(reqId)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (res.ok) await onRefresh();
  };

  const handleDeleteSig = async (sigId: string) => {
    const res = await fetch(
      `/api/companies/${encodeURIComponent(companyId)}/contracts/signatures/${encodeURIComponent(sigId)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (res.ok) await onRefresh();
  };

  const handleQuickUploadMedia = async (field: "seal_url" | "signature_url" | "logo_url", file: File | null) => {
    if (!file) return;
    const uploaded = await FileUploadService.uploadFileResult(file, {
      custom_name: file.name,
      owner_id: employerId,
      description: `Реквизиты компании: ${field}`,
    });
    const url = uploaded.original_url || uploaded.url;
    setForm((prev) => ({ ...prev, [field]: url }));
  };

  return (
    <div className="space-y-6 text-white">
      {msg && (
        <div className="p-3 rounded-2xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold">
          {msg}
        </div>
      )}

      {/* Секция 1: Профили юридических лиц и реквизитов */}
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <Building2 className="w-5 h-5 text-[#E7C768]" />
              <span>Реквизиты и подписанты компании (все страны)</span>
              <ContractHelpTrigger topicKey="req.section" variant="section" />
            </h3>
            <p className="text-[14px] text-slate-200">
              Поддерживаются все страны, формы (ООО, ИП, Самозанятый, ФГУП, ТОО, LLC, Ltd) и быстрый подбор по ИНН / БИН / УНП.
            </p>
          </div>
          <button
            type="button"
            onClick={startCreate}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Добавить реквизиты</span>
          </button>
        </div>

        {editingId && (
          <form onSubmit={handleSave} className="p-4 sm:p-5 rounded-2xl border border-[#E7C768]/50 space-y-4">
            <RequisiteFormBody
              companyId={companyId}
              employerId={employerId}
              form={form}
              setForm={setForm}
              onQuickUploadMedia={handleQuickUploadMedia}
              onOpenPaint={(k) => setPaintKind(k)}
            />

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-4 py-2 rounded-xl border border-white/25 text-[14px] font-semibold cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-2 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>Сохранить реквизиты</span>
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {requisites.map((req) => {
            const spec = getJurisdictionSpec(req.country_code || "RU");
            const taxLabel = req.tax_id_label || spec.fields.taxIdLabel;
            const kppLabel = req.kpp_label || spec.fields.kppLabel;
            const regLabel = req.reg_id_label || spec.fields.regIdLabel;
            let extraCodes = "";
            try {
              const ex = req.extra_requisites_json ? JSON.parse(req.extra_requisites_json) : {};
              extraCodes = [
                ex.okpo ? `ОКПО: ${ex.okpo}` : "",
                ex.okved ? `ОКВЭД: ${ex.okved}` : "",
                ex.routing_number ? `Routing: ${ex.routing_number}` : "",
              ]
                .filter(Boolean)
                .join(" • ");
            } catch {}
            return (
              <div key={req.id} className="p-4 rounded-2xl border border-white/15 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-base font-bold text-[#F4EE8E] flex flex-wrap items-center gap-2">
                      <span className="break-words">{req.title}</span>
                      <span className="px-2 py-0.5 rounded-lg border border-white/25 text-white text-[14px] font-normal">
                        {req.country_name || spec.name} • {req.legal_form}
                      </span>
                      {req.is_default && (
                        <span className="px-2 py-0.5 rounded-lg border border-[#E7C768] text-[14px] font-normal">
                          По умолчанию
                        </span>
                      )}
                    </div>
                    <div className="text-[14px] text-slate-200 break-words">{req.full_name || req.short_name}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(req)}
                      className="px-3 py-1.5 rounded-xl border border-white/25 text-[14px] hover:border-[#E7C768] cursor-pointer"
                    >
                      Изменить
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReq(req.id)}
                      className="p-2 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                      title="Удалить"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="text-[14px] text-slate-300 space-y-0.5 break-words">
                  <div>
                    {taxLabel}: {req.inn || "—"}
                    {req.kpp ? ` • ${kppLabel}: ${req.kpp}` : ""}
                    {req.ogrn ? ` • ${regLabel}: ${req.ogrn}` : ""}
                  </div>
                  <div>
                    Банк: {req.bank_name || "—"}
                    {req.currency ? ` (${req.currency})` : ""}
                    {req.bank_swift ? ` • SWIFT: ${req.bank_swift}` : req.bik ? ` • БИК: ${req.bik}` : ""}
                    {req.bank_iban ? ` • IBAN: ${req.bank_iban}` : req.checking_account ? ` • Счёт: ${req.checking_account}` : ""}
                  </div>
                  {extraCodes && <div className="text-[#F4EE8E]/90">{extraCodes}</div>}
                  <div>
                    Подписант: {req.signer_fio || "—"} ({req.signer_position || "—"} • {req.acting_basis || "Устав"})
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Секция 2: Библиотека масок подписей и печатей */}
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <Stamp className="w-5 h-5 text-[#E7C768]" />
              <span>Библиотека подписей и печатей PNG</span>
              <ContractHelpTrigger topicKey="req.media" variant="section" />
            </h3>
            <p className="text-sm text-slate-200">
              Все рисунки сохраняются в базу данных с прозрачным альфа-фоном для наложения на договоры.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPaintKind("signature")}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <PenTool className="w-4 h-4" />
              <span>Нарисовать подпись</span>
            </button>
            <button
              type="button"
              onClick={() => setPaintKind("seal")}
              className="px-4 py-2 rounded-xl border border-[#E7C768]/60 text-white text-sm font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
            >
              <Stamp className="w-4 h-4 text-[#E7C768]" />
              <span>Добавить печать</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {signatures.map((sig) => (
            <div key={sig.id} className="p-3 rounded-2xl border border-white/15 space-y-2">
              <div className="h-24 rounded-xl bg-white flex items-center justify-center p-2">
                <img src={sig.image_url} alt={sig.title} className="max-h-full max-w-full object-contain" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{sig.title}</div>
                  <div className="text-sm text-[#E7C768]">
                    {sig.kind === "seal" ? "Печать" : sig.kind === "logo" ? "Логотип" : "Подпись"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSig(sig.id)}
                  className="p-1.5 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <SignaturePaintModal
        isOpen={Boolean(paintKind)}
        onClose={() => setPaintKind(null)}
        kind={paintKind || "signature"}
        ownerId={employerId}
        onSaved={async (res) => {
          await fetch(`/api/companies/${encodeURIComponent(companyId)}/contracts/signatures`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({ kind: res.kind, title: res.title, image_url: res.original_url }),
          });
          if (editingId) {
            setForm((prev) => ({
              ...prev,
              [res.kind === "seal" ? "seal_url" : "signature_url"]: res.original_url,
            }));
          }
          await onRefresh();
        }}
      />
    </div>
  );
}
