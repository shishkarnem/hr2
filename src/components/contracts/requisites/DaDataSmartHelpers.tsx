import React, { useEffect, useRef, useState } from "react";
import { ClipboardPaste, Loader2, Sparkles } from "lucide-react";
import { useAIWait } from "@/components/AIWaitProvider";
import { resolveActiveEmployerId } from "@/lib/actorSession";
import { getAuthHeaders } from "@/lib/dbClient";

export interface ExtractedCompanyRequisitePayload {
  title: string;
  country_code: string;
  country_name: string;
  legal_form: string;
  full_name: string;
  short_name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  tax_id_label: string;
  reg_id_label: string;
  kpp_label: string;
  legal_address: string;
  actual_address: string;
  bank_name: string;
  bik: string;
  bank_swift: string;
  bank_iban: string;
  checking_account: string;
  corr_account: string;
  currency: string;
  signer_fio: string;
  signer_position: string;
  authority_type: string;
  poa_number: string;
  poa_date: string;
  acting_basis: string;
  phone: string;
  email: string;
  website: string;
  extra_requisites_json: string;
}

interface AddressSuggestion {
  value: string;
  unrestricted_value: string;
  postal_code: string;
}

interface DaDataAddressInputProps {
  companyId: string;
  enabled: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function DaDataAddressInput({
  companyId,
  enabled,
  value,
  onChange,
  placeholder,
  className,
}: DaDataAddressInputProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const justSelectedRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setSuggestions([]);
      return;
    }
    if (justSelectedRef.current) {
      justSelectedRef.current = false;
      return;
    }
    const clean = value.trim();
    if (clean.length < 5) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/companies/${encodeURIComponent(companyId)}/contracts/dadata/address`,
          {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({ query: clean }),
          }
        );
        const data = await res.json();
        if (res.ok && Array.isArray(data?.suggestions) && data.suggestions.length > 0) {
          setSuggestions(data.suggestions);
          setOpen(true);
        } else {
          setSuggestions([]);
        }
      } catch {
        setSuggestions([]);
      }
    }, 420);
    return () => clearTimeout(timer);
  }, [value, enabled, companyId]);

  return (
    <div ref={wrapRef} className="relative">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          if (suggestions.length > 0) setOpen(true);
        }}
        placeholder={placeholder}
        className={className}
      />
      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-52 overflow-y-auto custom-gold-scrollbar rounded-2xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/60 p-1.5 space-y-1 shadow-2xl">
          {suggestions.map((item, idx) => {
            const full = item.unrestricted_value || item.value;
            return (
              <button
                key={`${full}-${idx}`}
                type="button"
                onClick={() => {
                  justSelectedRef.current = true;
                  onChange(full);
                  setSuggestions([]);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 rounded-xl border border-transparent hover:border-[#E7C768] hover:bg-white/10 text-[14px] text-white transition cursor-pointer break-words"
              >
                {full}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RequisitesTextImporterProps {
  companyId: string;
  employerId?: string;
  countryCode: string;
  onApplyAiRequisite: (requisite: ExtractedCompanyRequisitePayload) => void;
}

export function RequisitesTextImporter({
  companyId,
  employerId,
  countryCode,
  onApplyAiRequisite,
}: RequisitesTextImporterProps) {
  const { run: aiWaitRun } = useAIWait();
  const [expanded, setExpanded] = useState(false);
  const [rawText, setRawText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleParseWithAI = async () => {
    const text = rawText.trim();
    if (text.length < 6 || busy) return;
    setBusy(true);
    setNotice(null);

    try {
      const cleanEmpId = resolveActiveEmployerId({ employer_id: employerId });
      const chatId = `${cleanEmpId}_RRcompany`;

      const res = await aiWaitRun<{ ok: boolean; requisite?: ExtractedCompanyRequisitePayload }>({
        title: "ИИ заполняет реквизиты компании",
        fallback: {
          viewerAllowed: true,
        },
        stages: [
          "Передаём текст в нейросеть",
          "Определяем страну и юрисдикцию",
          "Разделяем реквизиты и банковские поля",
          "Сверяем данные с реестром",
        ],
        task: async (attempt: number) => {
          const response = await fetch(
            `/api/companies/${encodeURIComponent(companyId)}/contracts/requisites/parse-ai`,
            {
              method: "POST",
              headers: getAuthHeaders(),
              body: JSON.stringify({
                raw_text: text,
                chat_id: chatId,
                employer_id: cleanEmpId,
                employer_public_id: cleanEmpId,
                country_code_hint: countryCode,
                use_promax: attempt > 0,
              }),
            }
          );
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data?.requisite) {
            const err: any = new Error(
              data?.error || "Не удалось разобрать реквизиты через нейросеть"
            );
            if (data?.job_id) err.jobId = data.job_id;
            if (data?.retryable) err.fallbackAvailable = true;
            throw err;
          }
          return data;
        },
      });

      if (res?.requisite) {
        onApplyAiRequisite(res.requisite);
        setNotice(
          "Все поля реквизитов заполнены нейросетью. Проверьте данные и нажмите «Сохранить реквизиты»."
        );
        setRawText("");
        setExpanded(false);
      } else {
        setNotice("Разбор текста отменён.");
      }
    } catch (err: any) {
      setNotice(err?.message || "Не удалось разобрать текст реквизитов");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-transparent border border-white/20 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[14px] text-white/90 flex items-center gap-2">
          <ClipboardPaste className="w-4 h-4 text-[#E7C768] shrink-0" />
          <span>Есть карточка компании с банковскими реквизитами (РФ или зарубежная)?</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-3 py-1.5 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold cursor-pointer hover:bg-white/10 transition shrink-0"
        >
          {expanded ? "Скрыть вставку" : "Вставить текстом"}
        </button>
      </div>

      {expanded && (
        <div className="space-y-2 pt-1">
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Вставьте сюда карточку российской или иностранной компании (Наименование, ИНН / БИН / EIN / VAT, КПП, Юр. и почтовый адрес, Банк, БИК / SWIFT, Р/с / IBAN, К/с, ОКПО, ОКВЭД, телефон, email, сайт) — нейросеть сама определит страну, заполнит все поля и дополнит по реестру..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55 resize-y"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy || rawText.trim().length < 6}
              onClick={handleParseWithAI}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Заполнить все поля из текста</span>
            </button>
          </div>
        </div>
      )}

      {notice && <div className="text-[14px] text-[#F4EE8E]">{notice}</div>}
    </div>
  );
}
