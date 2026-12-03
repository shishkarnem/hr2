import React, { useRef, useState } from "react";
import { Loader2, PenTool, Search, Upload } from "lucide-react";
import { CompanyRequisite } from "@/lib/contracts/contractMacros";
import {
  AUTHORITY_TYPE_OPTIONS,
  CURRENCY_OPTIONS,
  JURISDICTIONS_CATALOG,
  composeActingBasis,
  getJurisdictionSpec,
} from "@/lib/contracts/jurisdictions/jurisdictionsCatalog";
import { LiquidGlassSelect } from "../menu/PortalDropdown";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";
import {
  DaDataBankLookup,
  DaDataPartyLookup,
  DaDataPartyResult,
  lookupDaDataBank,
  lookupDaDataParty,
} from "./DaDataQuickLookup";
import {
  DaDataAddressInput,
  ExtractedCompanyRequisitePayload,
  RequisitesTextImporter,
} from "./DaDataSmartHelpers";

export const EMPTY_REQUISITE_FORM: Partial<CompanyRequisite> = {
  title: "",
  country_code: "RU",
  country_name: "Россия",
  legal_form: "ООО",
  full_name: "",
  short_name: "",
  inn: "",
  kpp: "",
  ogrn: "",
  tax_id_label: "ИНН",
  reg_id_label: "ОГРН / ОГРНИП",
  kpp_label: "КПП",
  legal_address: "",
  actual_address: "",
  bank_name: "",
  bik: "",
  bank_swift: "",
  bank_iban: "",
  corr_account: "",
  checking_account: "",
  currency: "RUB",
  signer_fio: "",
  signer_position: "Генеральный директор",
  authority_type: "charter",
  poa_number: "",
  poa_date: "",
  acting_basis: "Устав",
  phone: "",
  email: "",
  website: "",
  seal_url: "",
  signature_url: "",
  logo_url: "",
  extra_requisites_json: "{}",
  is_default: false,
};

function parseExtraRequisites(raw?: string): Record<string, string> {
  if (!raw || typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const clean = String(v ?? "").trim();
      if (clean) out[k] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

interface RequisiteFormBodyProps {
  companyId: string;
  employerId?: string;
  form: Partial<CompanyRequisite>;
  setForm: React.Dispatch<React.SetStateAction<Partial<CompanyRequisite>>>;
  onQuickUploadMedia: (field: "seal_url" | "signature_url" | "logo_url", file: File | null) => void;
  onOpenPaint: (kind: "signature" | "seal") => void;
  inputClassName?: string;
}

export function RequisiteFormBody({
  companyId,
  employerId,
  form,
  setForm,
  onQuickUploadMedia,
  onOpenPaint,
  inputClassName,
}: RequisiteFormBodyProps) {
  const spec = getJurisdictionSpec(form.country_code || "RU");
  const currentFormMeta = spec.legalForms.find((lf) => lf.value === form.legal_form);
  const showKpp = spec.fields.showKpp && !currentFormMeta?.hideKpp;
  const extraMap = parseExtraRequisites(form.extra_requisites_json);
  const hasAnyExtra = Object.keys(extraMap).length > 0;
  const showIntlBank =
    spec.fields.showInternationalBankByDefault ||
    Boolean(form.bank_swift || form.bank_iban || extraMap.routing_number || extraMap.intermediary_bank);
  const authorityType = String(form.authority_type || "charter");

  const activeTaxIdLabel = (form.tax_id_label || "").trim() || spec.fields.taxIdLabel;
  const activeRegIdLabel = (form.reg_id_label || "").trim() || spec.fields.regIdLabel;
  const activeKppLabel = (form.kpp_label || "").trim() || spec.fields.kppLabel;

  const [innLoading, setInnLoading] = useState(false);
  const [bikLoading, setBikLoading] = useState(false);
  const [registryNote, setRegistryNote] = useState<string | null>(null);
  const [extraExpanded, setExtraExpanded] = useState(false);
  const lastAutoInnRef = useRef<string>("");
  const lastAutoBikRef = useRef<string>("");

  const updateExtraField = (key: string, value: string) => {
    setForm((prev) => {
      const next = parseExtraRequisites(prev.extra_requisites_json);
      const clean = value.trim();
      if (clean) next[key] = value;
      else delete next[key];
      return { ...prev, extra_requisites_json: JSON.stringify(next) };
    });
  };

  const inputCls =
    inputClassName ||
    "w-full px-3.5 py-2 rounded-xl bg-transparent border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55";

  const countryOptions = JURISDICTIONS_CATALOG.map((c) => ({
    value: c.code,
    label: c.name,
    subLabel: `${c.region} • ${c.fields.taxIdLabel}`,
  }));

  const legalFormOptions = spec.legalForms.map((lf) => ({
    value: lf.value,
    label: lf.label,
  }));

  const currencyValue = String(form.currency || spec.fields.defaultCurrency).trim();
  const currencyOptions = CURRENCY_OPTIONS.some((c) => c.value === currencyValue)
    ? CURRENCY_OPTIONS
    : [{ value: currencyValue, label: currencyValue }, ...CURRENCY_OPTIONS];

  const handleCountryChange = (nextCode: string) => {
    const nextSpec = getJurisdictionSpec(nextCode);
    const firstForm = nextSpec.legalForms[0];
    setForm((prev) => {
      const nextAuthority = firstForm?.defaultAuthority || prev.authority_type || "charter";
      return {
        ...prev,
        country_code: nextSpec.code,
        country_name: nextSpec.name,
        legal_form: firstForm?.value || prev.legal_form || "ООО",
        currency: nextSpec.fields.defaultCurrency,
        tax_id_label: nextSpec.fields.taxIdLabel,
        reg_id_label: nextSpec.fields.regIdLabel,
        kpp_label: nextSpec.fields.kppLabel,
        signer_position: firstForm?.defaultPosition || prev.signer_position,
        authority_type: nextAuthority,
        acting_basis: composeActingBasis({
          authorityType: nextAuthority,
          poaNumber: prev.poa_number,
          poaDate: prev.poa_date,
        }),
      };
    });
  };

  const handleLegalFormChange = (nextFormValue: string) => {
    const lfMeta = spec.legalForms.find((lf) => lf.value === nextFormValue);
    setForm((prev) => {
      const nextAuth = lfMeta?.defaultAuthority || prev.authority_type || "charter";
      const nextBasis = composeActingBasis({
        authorityType: nextAuth,
        poaNumber: prev.poa_number,
        poaDate: prev.poa_date,
        customBasis: prev.acting_basis,
      });
      return {
        ...prev,
        legal_form: nextFormValue,
        kpp: lfMeta?.hideKpp ? "" : prev.kpp,
        signer_position: lfMeta?.defaultPosition || prev.signer_position,
        authority_type: nextAuth,
        acting_basis: nextBasis,
      };
    });
  };

  const handleAuthorityChange = (nextAuth: string) => {
    setForm((prev) => ({
      ...prev,
      authority_type: nextAuth,
      acting_basis:
        nextAuth === "custom"
          ? prev.acting_basis || ""
          : composeActingBasis({
              authorityType: nextAuth,
              poaNumber: prev.poa_number,
              poaDate: prev.poa_date,
              customBasis: prev.acting_basis,
            }),
    }));
  };

  const handleApplyDaDataParty = (party: DaDataPartyResult) => {
    setForm((prev) => ({
      ...prev,
      title: prev.title || party.short_name || party.title,
      country_code: party.country_code,
      country_name: party.country_name,
      legal_form: party.legal_form || prev.legal_form,
      full_name: party.full_name || prev.full_name,
      short_name: party.short_name || prev.short_name,
      inn: party.inn || prev.inn,
      kpp: party.kpp,
      ogrn: party.ogrn || prev.ogrn,
      legal_address: party.legal_address || prev.legal_address,
      actual_address: party.actual_address || party.legal_address || prev.actual_address,
      signer_fio: party.signer_fio || prev.signer_fio,
      signer_position: party.signer_position || prev.signer_position,
      authority_type: party.authority_type || prev.authority_type,
      acting_basis: party.acting_basis || prev.acting_basis,
      phone: party.phone || prev.phone,
      email: party.email || prev.email,
      website: party.website || prev.website,
    }));
    const missingHints: string[] = [];
    if (!party.phone) missingHints.push("телефон");
    if (!party.website) missingHints.push("сайт");
    setRegistryNote(
      `Загружено из реестра: ${party.short_name || party.full_name}, юридический и почтовый адреса${party.signer_fio ? ", руководитель" : ""}. ` +
        `Банковские реквизиты (Банк, БИК, К/с, Р/с) отсутствуют в ЕГРЮЛ по банковской тайне — введите 9 цифр БИК (Банк и К/с заполнятся сами) и укажите Р/с` +
        (missingHints.length ? `, а также ${missingHints.join(" и ")} при наличии.` : ".")
    );
  };

  const handleLookupByInnField = async (rawInn: string) => {
    const clean = rawInn.replace(/\s+/g, "").trim();
    if (!spec.supportsDaDataParty || clean.length < 9 || innLoading) return;
    lastAutoInnRef.current = clean;
    setInnLoading(true);
    try {
      const list = await lookupDaDataParty(companyId, clean, spec.code);
      if (list[0]) {
        handleApplyDaDataParty(list[0]);
      } else {
        setRegistryNote("По указанному ИНН/БИН/УНП организация в реестре не найдена.");
      }
    } catch (err: any) {
      setRegistryNote(err?.message || "Не удалось получить данные по ИНН");
    } finally {
      setInnLoading(false);
    }
  };

  const handleLookupByBikField = async (rawBik: string) => {
    const clean = rawBik.replace(/\s+/g, "").trim();
    if (!spec.supportsDaDataBank || clean.length < 9 || bikLoading) return;
    lastAutoBikRef.current = clean;
    setBikLoading(true);
    try {
      const banks = await lookupDaDataBank(companyId, clean);
      if (banks[0]) {
        const b = banks[0];
        setForm((prev) => ({
          ...prev,
          bank_name: b.bank_name || prev.bank_name,
          bik: b.bik || clean,
          bank_swift: b.swift || prev.bank_swift,
          corr_account: b.corr_account || prev.corr_account,
        }));
      }
    } finally {
      setBikLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-white">
      {/* 1. Страна / Юрисдикция и быстрый подбор по DaData */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Страна и юрисдикция</span>
            <ContractHelpTrigger topicKey="req.country" />
          </label>
          <LiquidGlassSelect
            ariaLabel="Страна и юрисдикция"
            value={spec.code}
            options={countryOptions}
            onChange={handleCountryChange}
            className="w-full py-2"
            minDropdownWidth={290}
          />
        </div>

        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Организационно-правовая форма</span>
            <ContractHelpTrigger topicKey="req.legal_form" />
          </label>
          <LiquidGlassSelect
            ariaLabel="Организационно-правовая форма"
            value={
              spec.legalForms.some((lf) => lf.value === form.legal_form)
                ? String(form.legal_form)
                : "Другое"
            }
            options={legalFormOptions}
            onChange={handleLegalFormChange}
            className="w-full py-2"
            minDropdownWidth={300}
          />
        </div>
      </div>

      <DaDataPartyLookup
        companyId={companyId}
        countryCode={spec.code}
        countryName={spec.name}
        supported={spec.supportsDaDataParty}
        onApplyParty={handleApplyDaDataParty}
      />

      {registryNote && (
        <div className="p-3 rounded-2xl bg-transparent border border-[#E7C768]/50 text-[14px] text-[#F4EE8E] leading-snug">
          {registryNote}
        </div>
      )}

      <RequisitesTextImporter
        companyId={companyId}
        employerId={employerId}
        countryCode={spec.code}
        onApplyAiRequisite={(req: ExtractedCompanyRequisitePayload) => {
          const nextSpec = getJurisdictionSpec(req.country_code || spec.code || "RU");
          const nextExtra = parseExtraRequisites(req.extra_requisites_json);
          setForm((prev) => ({
            ...prev,
            title: req.title || req.short_name || req.full_name || prev.title,
            country_code: nextSpec.code,
            country_name: req.country_name || nextSpec.name,
            legal_form: req.legal_form || nextSpec.legalForms[0]?.value || prev.legal_form,
            full_name: req.full_name || req.short_name || prev.full_name,
            short_name: req.short_name || prev.short_name,
            inn: req.inn || prev.inn,
            kpp: req.kpp ?? "",
            ogrn: req.ogrn || prev.ogrn,
            tax_id_label: req.tax_id_label || nextSpec.fields.taxIdLabel,
            reg_id_label: req.reg_id_label || nextSpec.fields.regIdLabel,
            kpp_label: req.kpp_label ?? nextSpec.fields.kppLabel,
            legal_address: req.legal_address || prev.legal_address,
            actual_address: req.actual_address || req.legal_address || prev.actual_address,
            bank_name: req.bank_name || prev.bank_name,
            bik: req.bik || prev.bik,
            bank_swift: req.bank_swift || prev.bank_swift,
            bank_iban: req.bank_iban || prev.bank_iban,
            checking_account: req.checking_account || prev.checking_account,
            corr_account: req.corr_account || prev.corr_account,
            currency: req.currency || nextSpec.fields.defaultCurrency,
            signer_fio: req.signer_fio || prev.signer_fio,
            signer_position: req.signer_position || prev.signer_position,
            authority_type: req.authority_type || prev.authority_type,
            poa_number: req.poa_number || "",
            poa_date: req.poa_date || "",
            acting_basis: req.acting_basis || prev.acting_basis,
            phone: req.phone || prev.phone,
            email: req.email || prev.email,
            website: req.website || prev.website,
            extra_requisites_json: req.extra_requisites_json || prev.extra_requisites_json || "{}",
          }));
          if (Object.keys(nextExtra).length > 0) setExtraExpanded(true);
          setRegistryNote(
            `ИИ заполнил реквизиты (${req.country_name || nextSpec.name}, ${req.legal_form || ""}${req.currency ? `, ${req.currency}` : ""}). ` +
              `Проверьте заполненные поля и нажмите «Сохранить реквизиты» для записи в базу данных.`
          );
        }}
      />

      {/* 2. Наименование и коды */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Название профиля *</span>
            <ContractHelpTrigger topicKey="req.title" />
          </label>
          <input
            required
            value={form.title || ""}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Основное ООО / ТОО / ИП / Зарубежное юрлицо"
            className={inputCls}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Краткое название</span>
            <ContractHelpTrigger topicKey="req.short_name" />
          </label>
          <input
            value={form.short_name || ""}
            onChange={(e) => setForm((p) => ({ ...p, short_name: e.target.value }))}
            placeholder="ООО «РентРоп» / ТОО «РентРоп» / RentRop Limited"
            className={inputCls}
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[14px] font-semibold flex items-center gap-1.5">
          <span>Полное наименование для преамбулы</span>
          <ContractHelpTrigger topicKey="req.full_name" />
        </label>
        <input
          value={form.full_name || ""}
          onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
          placeholder="Общество с ограниченной ответственностью «...» / ФГУП «...»"
          className={inputCls}
        />
      </div>

      <div className={`grid grid-cols-1 ${showKpp ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3`}>
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>{activeTaxIdLabel}</span>
            <ContractHelpTrigger topicKey="req.inn" />
          </label>
          <div className="flex gap-1.5">
            <input
              value={form.inn || ""}
              onChange={(e) => {
                const nextInn = e.target.value;
                setForm((p) => ({ ...p, inn: nextInn }));
                const digits = nextInn.replace(/\D/g, "");
                const isCompleteId =
                  (spec.code === "RU" && (digits.length === 10 || digits.length === 12)) ||
                  (spec.code === "KZ" && digits.length === 12) ||
                  (spec.code === "BY" && digits.length === 9);
                if (spec.supportsDaDataParty && isCompleteId && digits !== lastAutoInnRef.current) {
                  handleLookupByInnField(digits);
                }
              }}
              placeholder={spec.fields.taxIdPlaceholder}
              className={`${inputCls} flex-1 min-w-0`}
            />
            {spec.supportsDaDataParty && (
              <button
                type="button"
                disabled={innLoading || String(form.inn || "").trim().length < 9}
                onClick={() => handleLookupByInnField(String(form.inn || ""))}
                title="Заполнить сведения и адреса по ИНН"
                className="px-3 py-2 rounded-xl border border-[#E7C768]/70 text-[#F4EE8E] text-[14px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0 hover:bg-white/10"
              >
                {innLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
        {showKpp && (
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1.5">
              <span>{activeKppLabel}</span>
              <ContractHelpTrigger topicKey="req.kpp" />
            </label>
            <input
              value={form.kpp || ""}
              onChange={(e) => setForm((p) => ({ ...p, kpp: e.target.value }))}
              placeholder={spec.fields.kppPlaceholder}
              className={inputCls}
            />
          </div>
        )}
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>{activeRegIdLabel}</span>
            <ContractHelpTrigger topicKey="req.ogrn" />
          </label>
          <input
            value={form.ogrn || ""}
            onChange={(e) => setForm((p) => ({ ...p, ogrn: e.target.value }))}
            placeholder={spec.fields.regIdPlaceholder}
            className={inputCls}
          />
        </div>
      </div>

      {/* 3. Адреса */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Юридический адрес</span>
            <ContractHelpTrigger topicKey="req.legal_address" />
          </label>
          <DaDataAddressInput
            companyId={companyId}
            enabled={spec.code === "RU"}
            value={form.legal_address || ""}
            onChange={(val) => setForm((p) => ({ ...p, legal_address: val }))}
            placeholder="Индекс, страна, город, улица, дом, офис"
            className={inputCls}
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[14px] font-semibold flex items-center gap-1.5">
              <span>Фактический / почтовый адрес</span>
              <ContractHelpTrigger topicKey="req.actual_address" />
            </label>
            {form.legal_address && form.actual_address !== form.legal_address && (
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, actual_address: p.legal_address || "" }))}
                className="text-[14px] text-[#E7C768] hover:underline cursor-pointer shrink-0"
              >
                Как юридический
              </button>
            )}
          </div>
          <DaDataAddressInput
            companyId={companyId}
            enabled={spec.code === "RU"}
            value={form.actual_address || ""}
            onChange={(val) => setForm((p) => ({ ...p, actual_address: val }))}
            placeholder="Если отличается от юридического адреса"
            className={inputCls}
          />
        </div>
      </div>

      {/* 4. Банк, БИК/SWIFT, Р/с/IBAN и валюта */}
      <div className="p-3.5 rounded-2xl border border-white/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-1.5">
            <span>Банковские реквизиты и валюта расчётов</span>
            <ContractHelpTrigger topicKey="req.bank_name" />
          </div>
          <div className="w-full sm:w-56">
            <LiquidGlassSelect
              ariaLabel="Валюта расчётов"
              value={currencyValue}
              options={currencyOptions}
              onChange={(v) => setForm((p) => ({ ...p, currency: v }))}
              className="w-full py-1.5"
              minDropdownWidth={240}
            />
          </div>
        </div>

        {spec.supportsDaDataBank && (
          <DaDataBankLookup
            companyId={companyId}
            onApplyBank={(bank) =>
              setForm((prev) => ({
                ...prev,
                bank_name: bank.bank_name || prev.bank_name,
                bik: bank.bik || bank.swift || prev.bik,
                bank_swift: bank.swift || prev.bank_swift,
                corr_account: bank.corr_account || prev.corr_account,
              }))
            }
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>Банк</span>
              <ContractHelpTrigger topicKey="req.bank_name" />
            </label>
            <input
              value={form.bank_name || ""}
              onChange={(e) => setForm((p) => ({ ...p, bank_name: e.target.value }))}
              placeholder="Название банка"
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>{spec.fields.bankCodeLabel}</span>
              <ContractHelpTrigger topicKey="req.bik" />
              {bikLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E7C768]" />}
            </label>
            <input
              value={form.bik || ""}
              onChange={(e) => {
                const nextBik = e.target.value;
                setForm((p) => ({ ...p, bik: nextBik }));
                const digits = nextBik.replace(/\D/g, "");
                if (spec.supportsDaDataBank && digits.length === 9 && digits !== lastAutoBikRef.current) {
                  handleLookupByBikField(digits);
                }
              }}
              placeholder={spec.fields.bankCodePlaceholder}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>{spec.fields.accountLabel}</span>
              <ContractHelpTrigger topicKey="req.checking_account" />
            </label>
            <input
              value={form.checking_account || ""}
              onChange={(e) => setForm((p) => ({ ...p, checking_account: e.target.value }))}
              placeholder={spec.fields.accountPlaceholder}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>{spec.fields.corrLabel}</span>
              <ContractHelpTrigger topicKey="req.corr_account" />
            </label>
            <input
              value={form.corr_account || ""}
              onChange={(e) => setForm((p) => ({ ...p, corr_account: e.target.value }))}
              placeholder={spec.fields.corrPlaceholder}
              className={inputCls}
            />
          </div>
        </div>

        {showIntlBank && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-[14px] font-semibold flex items-center gap-1.5">
                <span>SWIFT / BIC (международный)</span>
                <ContractHelpTrigger topicKey="req.swift_iban" />
              </label>
              <input
                value={form.bank_swift || ""}
                onChange={(e) => setForm((p) => ({ ...p, bank_swift: e.target.value }))}
                placeholder="Например: KCJBKZKX или SXPYDKKK"
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] font-semibold flex items-center gap-1.5">
                <span>IBAN / Международный счёт</span>
                <ContractHelpTrigger topicKey="req.swift_iban" />
              </label>
              <input
                value={form.bank_iban || ""}
                onChange={(e) => setForm((p) => ({ ...p, bank_iban: e.target.value }))}
                placeholder="KZ... / AE... / GB... / USD & EUR Account"
                className={inputCls}
              />
            </div>
          </div>
        )}
      </div>

      {/* 5. Подписант и полномочия (Устав / Доверенность с номером и датой / ЕГРИП / НПД) */}
      <div className="p-3.5 rounded-2xl border border-white/20 space-y-3">
        <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-1.5">
          <span>Подписант и документ полномочий</span>
          <ContractHelpTrigger topicKey="req.authority_type" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>ФИО подписанта (Им. п.)</span>
              <ContractHelpTrigger topicKey="req.signer_fio" />
            </label>
            <input
              value={form.signer_fio || ""}
              onChange={(e) => setForm((p) => ({ ...p, signer_fio: e.target.value }))}
              placeholder="Петров Пётр Петрович"
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>Должность подписанта</span>
              <ContractHelpTrigger topicKey="req.signer_position" />
            </label>
            <input
              value={form.signer_position || ""}
              onChange={(e) => setForm((p) => ({ ...p, signer_position: e.target.value }))}
              placeholder="Генеральный директор / Представитель"
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[14px] font-semibold flex items-center gap-1">
              <span>Тип полномочий</span>
              <ContractHelpTrigger topicKey="req.authority_type" />
            </label>
            <LiquidGlassSelect
              ariaLabel="Тип полномочий подписанта"
              value={authorityType}
              options={AUTHORITY_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              onChange={handleAuthorityChange}
              className="w-full py-2"
              minDropdownWidth={300}
            />
          </div>
        </div>

        {authorityType === "poa" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[14px] font-semibold flex items-center gap-1.5">
                <span>Номер доверенности</span>
                <ContractHelpTrigger topicKey="req.poa" />
              </label>
              <input
                value={form.poa_number || ""}
                onChange={(e) => {
                  const nextNum = e.target.value;
                  setForm((p) => ({
                    ...p,
                    poa_number: nextNum,
                    acting_basis: composeActingBasis({
                      authorityType: "poa",
                      poaNumber: nextNum,
                      poaDate: p.poa_date,
                    }),
                  }));
                }}
                placeholder="Например: 15/2026"
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] font-semibold flex items-center gap-1.5">
                <span>Дата выдачи доверенности</span>
                <ContractHelpTrigger topicKey="req.poa" />
              </label>
              <input
                value={form.poa_date || ""}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm((p) => ({
                    ...p,
                    poa_date: nextDate,
                    acting_basis: composeActingBasis({
                      authorityType: "poa",
                      poaNumber: p.poa_number,
                      poaDate: nextDate,
                    }),
                  }));
                }}
                placeholder="01.02.2026 г."
                className={inputCls}
              />
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Текст «Действует на основании...» (для преамбулы договора)</span>
            <ContractHelpTrigger topicKey="req.acting_basis" />
          </label>
          <input
            value={form.acting_basis || ""}
            onChange={(e) => setForm((p) => ({ ...p, acting_basis: e.target.value }))}
            placeholder="Устав / Доверенность № 15/2026 от 01.02.2026 г. / Лист записи ЕГРИП"
            className={inputCls}
          />
        </div>
      </div>

      {/* 6. Контакты */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Телефон компании</span>
            <ContractHelpTrigger topicKey="req.contacts" />
          </label>
          <input
            value={form.phone || ""}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            placeholder="+7 (495) 000-00-00"
            className={inputCls}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Email компании</span>
            <ContractHelpTrigger topicKey="req.contacts" />
          </label>
          <input
            value={form.email || ""}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="info@company.com"
            className={inputCls}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Сайт компании</span>
            <ContractHelpTrigger topicKey="req.contacts" />
          </label>
          <input
            value={form.website || ""}
            onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
            placeholder="https://company.com"
            className={inputCls}
          />
        </div>
      </div>

      {/* 6.1 Дополнительные коды и международные банковские поля (сохраняются в БД) */}
      <div className="p-3.5 rounded-2xl border border-white/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[14px] font-bold text-[#F4EE8E]">
            Дополнительные коды и банковские сведения (ОКПО, ОКАТО, ОКВЭД, Routing / ABA)
          </div>
          <button
            type="button"
            onClick={() => setExtraExpanded((v) => !v)}
            className="px-3 py-1 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold cursor-pointer hover:bg-white/10"
          >
            {extraExpanded || hasAnyExtra ? "Скрыть доп. поля" : "Показать доп. поля"}
          </button>
        </div>
        {(extraExpanded || hasAnyExtra) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(
              [
                ["okpo", "ОКПО", "12345678"],
                ["okato", "ОКАТО", "45286575000"],
                ["oktmo", "ОКТМО", "45379000"],
                ["okved", "ОКВЭД (основной)", "62.01"],
                ["routing_number", "Routing / ABA (США и др.)", "021000021"],
                ["intermediary_bank", "Банк-корреспондент", "Citibank N.A. SWIFT..."],
                ["tax_regime", "Налоговый режим", "ОСНО / УСН / НПД"],
              ] as const
            ).map(([k, lbl, ph]) => (
              <div key={k} className="space-y-1">
                <label className="text-[14px] font-semibold">{lbl}</label>
                <input
                  value={extraMap[k] || ""}
                  onChange={(e) => updateExtraField(k, e.target.value)}
                  placeholder={ph}
                  className={inputCls}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 7. Графика PNG */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        {(
          [
            ["signature_url", "Подпись руководителя (PNG)", "signature"],
            ["seal_url", "Печать организации (PNG)", "seal"],
            ["logo_url", "Логотип компании", "logo"],
          ] as const
        ).map(([field, label, kind]) => (
          <div key={field} className="p-3 rounded-2xl border border-white/20 space-y-2">
            <div className="text-[14px] font-semibold flex items-center gap-1.5">
              <span>{label}</span>
              <ContractHelpTrigger topicKey="req.media" />
            </div>
            {form[field] && (
              <img
                src={String(form[field])}
                alt={label}
                className="h-14 object-contain bg-white rounded-lg p-1"
              />
            )}
            <div className="flex flex-wrap gap-2">
              <label className="px-3 py-1.5 rounded-xl border border-white/25 text-[14px] cursor-pointer hover:border-[#E7C768] flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-[#E7C768]" />
                <span>Файл</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => onQuickUploadMedia(field, e.target.files?.[0] || null)}
                />
              </label>
              {kind !== "logo" && (
                <button
                  type="button"
                  onClick={() => onOpenPaint(kind)}
                  className="px-3 py-1.5 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] cursor-pointer flex items-center gap-1.5"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Paint PNG</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <label className="flex items-center gap-2 text-[14px] cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(form.is_default)}
          onChange={(e) => setForm((p) => ({ ...p, is_default: e.target.checked }))}
          className="w-4 h-4 accent-[#E7C768]"
        />
        <span>Использовать по умолчанию для новых договоров</span>
        <ContractHelpTrigger topicKey="req.is_default" />
      </label>
    </div>
  );
}
