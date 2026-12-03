import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Building2, Check, Edit3, Loader2, Plus, Trash2, X } from "lucide-react";
import { CompanyRequisite, ContractSignatureAsset } from "@/lib/contracts/contractMacros";
import { getJurisdictionSpec } from "@/lib/contracts/jurisdictions/jurisdictionsCatalog";
import { getAuthHeaders } from "@/lib/dbClient";
import { FileUploadService } from "@/services/FileUploadService";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";
import SignaturePaintModal from "../SignaturePaintModal";
import { EMPTY_REQUISITE_FORM, RequisiteFormBody } from "../requisites/RequisiteFormBody";

interface RequisitesManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  employerId: string;
  requisites: CompanyRequisite[];
  selectedRequisiteId: string;
  onSelectRequisiteId: (reqId: string) => void;
  onRequisitesChanged: (nextList: CompanyRequisite[], createdOrUpdatedId?: string) => void;
  onSignatureCreated?: (sig: ContractSignatureAsset) => void;
}

export default function RequisitesManagerModal({
  isOpen,
  onClose,
  companyId,
  employerId,
  requisites,
  selectedRequisiteId,
  onSelectRequisiteId,
  onRequisitesChanged,
  onSignatureCreated,
}: RequisitesManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<CompanyRequisite>>(EMPTY_REQUISITE_FORM);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [paintKind, setPaintKind] = useState<"signature" | "seal" | null>(null);

  if (!isOpen || typeof document === "undefined") return null;

  const refreshWorkspaceReqs = async (preferredId?: string) => {
    const res = await fetch(`/api/companies/${encodeURIComponent(companyId)}/contracts/workspace`, {
      headers: getAuthHeaders(),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.requisites)) {
      onRequisitesChanged(data.requisites, preferredId);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg(null);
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
      const savedId = json.requisite?.id;
      await refreshWorkspaceReqs(savedId);
      if (savedId) onSelectRequisiteId(savedId);
      setEditingId(null);
    } catch (err: any) {
      setErrMsg(err?.message || "Не удалось сохранить реквизиты");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (reqId: string) => {
    const res = await fetch(
      `/api/companies/${encodeURIComponent(companyId)}/contracts/requisites/${encodeURIComponent(reqId)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (res.ok) {
      await refreshWorkspaceReqs();
      if (selectedRequisiteId === reqId) onSelectRequisiteId("");
    }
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

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/20">
          <div>
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <Building2 className="w-5 h-5 text-[#E7C768]" />
              <span>Выбор и заполнение реквизитов компании</span>
              <ContractHelpTrigger topicKey="req.section" variant="section" />
            </h3>
            <p className="text-[14px] text-white/85">
              Выберите профиль юрлица (РФ, Казахстан, СНГ, Весь мир) или подберите организацию по ИНН / БИН / УНП.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId("new");
                  setForm({ ...EMPTY_REQUISITE_FORM, is_default: requisites.length === 0 });
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Новые реквизиты</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {errMsg && (
          <div className="p-3 rounded-2xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold">
            {errMsg}
          </div>
        )}

        <div className="flex-1 overflow-y-auto custom-gold-scrollbar pr-1 space-y-4">
          {editingId ? (
            <form onSubmit={handleSave} className="p-4 sm:p-5 rounded-2xl border border-[#E7C768]/50 space-y-4">
              <div className="text-[15px] font-bold text-[#F4EE8E] flex items-center gap-2">
                <span>{editingId === "new" ? "Создание нового профиля реквизитов" : "Редактирование реквизитов"}</span>
                <ContractHelpTrigger topicKey="req.section" />
              </div>

              <RequisiteFormBody
                companyId={companyId}
                employerId={employerId}
                form={form}
                setForm={setForm}
                onQuickUploadMedia={handleQuickUploadMedia}
                onOpenPaint={(k) => setPaintKind(k)}
                inputClassName="w-full px-3.5 py-2 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55"
              />

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-4 py-2 rounded-xl border border-white/25 text-[14px] font-semibold cursor-pointer"
                >
                  Назад к списку
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-2 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>Сохранить и выбрать</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {requisites.length === 0 ? (
                <div className="md:col-span-2 p-8 rounded-2xl border border-white/20 text-center space-y-3">
                  <div className="text-[15px] font-bold text-[#F4EE8E]">
                    Профили реквизитов ещё не заполнены
                  </div>
                  <p className="text-[14px] text-white/80">
                    Создайте профиль реквизитов — и все макросы автоматически подставят реальные данные.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId("new");
                      setForm({ ...EMPTY_REQUISITE_FORM, is_default: true });
                    }}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Заполнить первые реквизиты</span>
                  </button>
                </div>
              ) : (
                requisites.map((req) => {
                  const isSelected = selectedRequisiteId === req.id || (!selectedRequisiteId && req.is_default);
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
                    <div
                      key={req.id}
                      className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                        isSelected ? "border-[#E7C768]" : "border-white/20 hover:border-white/45"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[15px] font-bold text-[#F4EE8E] flex flex-wrap items-center gap-2">
                              <span className="break-words">{req.title}</span>
                              <span className="px-2 py-0.5 rounded-lg border border-white/25 text-white text-[14px] font-normal">
                                {req.country_name || spec.name} • {req.legal_form}
                              </span>
                            </div>
                            <div className="text-[14px] text-white font-semibold break-words">
                              {req.full_name || req.short_name || "Без полного названия"}
                            </div>
                          </div>
                        </div>

                        <div className="text-[14px] text-white/85 space-y-0.5 break-words">
                          <div>
                            {taxLabel}: {req.inn || "—"}
                            {req.kpp ? ` • ${kppLabel}: ${req.kpp}` : ""}
                            {req.ogrn ? ` • ${regLabel}: ${req.ogrn}` : ""}
                          </div>
                          <div>
                            Банк: {req.bank_name || "—"}
                            {req.currency ? ` (${req.currency})` : ""}
                            {req.bank_iban ? ` • IBAN: ${req.bank_iban}` : req.checking_account ? ` • Р/с: ${req.checking_account}` : ""}
                          </div>
                          {extraCodes && <div className="text-[#F4EE8E]/90">{extraCodes}</div>}
                          <div>
                            Подписант: {req.signer_fio || "—"} ({req.signer_position || "—"} • {req.acting_basis || "Устав"})
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectRequisiteId(req.id);
                            onClose();
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-[14px] font-bold cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? "bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F]"
                              : "border border-[#E7C768] text-[#F4EE8E]"
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>{isSelected ? "Выбрано для договора" : "Выбрать для договора"}</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(req.id);
                              setForm({ ...EMPTY_REQUISITE_FORM, ...req });
                            }}
                            className="px-3 py-1.5 rounded-xl border border-white/25 text-white text-[14px] hover:border-[#E7C768] flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4 text-[#E7C768]" />
                            <span>Изменить</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(req.id)}
                            className="p-2 rounded-xl border border-white/20 text-white/80 hover:border-[#E7C768] cursor-pointer"
                            title="Удалить профиль"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        <SignaturePaintModal
          isOpen={Boolean(paintKind)}
          onClose={() => setPaintKind(null)}
          kind={paintKind || "signature"}
          ownerId={employerId}
          onSaved={async (res) => {
            const resp = await fetch(`/api/companies/${encodeURIComponent(companyId)}/contracts/signatures`, {
              method: "POST",
              headers: getAuthHeaders(),
              body: JSON.stringify({ kind: res.kind, title: res.title, image_url: res.original_url }),
            });
            const data = await resp.json();
            if (resp.ok && data.signature && onSignatureCreated) {
              onSignatureCreated(data.signature);
            }
            setForm((prev) => ({
              ...prev,
              [res.kind === "seal" ? "seal_url" : "signature_url"]: res.original_url,
            }));
          }}
        />
      </div>
    </div>,
    document.body
  );
}
