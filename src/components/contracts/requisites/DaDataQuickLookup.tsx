import React, { useEffect, useState } from "react";
import { Building2, Landmark, Loader2, Search } from "lucide-react";
import { getAuthHeaders } from "@/lib/dbClient";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

export interface DaDataPartyResult {
  title: string;
  country_code: string;
  country_name: string;
  legal_form: string;
  full_name: string;
  short_name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  legal_address: string;
  actual_address: string;
  signer_fio: string;
  signer_position: string;
  authority_type: string;
  acting_basis: string;
  phone: string;
  email: string;
  website: string;
  status: string;
}

export interface DaDataBankResult {
  bank_name: string;
  bik: string;
  swift: string;
  corr_account: string;
  address: string;
}

export async function lookupDaDataParty(
  companyId: string,
  query: string,
  countryCode: string
): Promise<DaDataPartyResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const res = await fetch(
    `/api/companies/${encodeURIComponent(companyId)}/contracts/dadata/party`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ query: clean, countryCode }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Ошибка запроса к DaData");
  return Array.isArray(data?.suggestions) ? data.suggestions : [];
}

export async function lookupDaDataBank(
  companyId: string,
  query: string
): Promise<DaDataBankResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const res = await fetch(
    `/api/companies/${encodeURIComponent(companyId)}/contracts/dadata/bank`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ query: clean }),
    }
  );
  const data = await res.json();
  if (!res.ok) return [];
  return Array.isArray(data?.suggestions) ? data.suggestions : [];
}

interface DaDataPartyLookupProps {
  companyId: string;
  countryCode: string;
  countryName: string;
  supported: boolean;
  onApplyParty: (party: DaDataPartyResult) => void;
}

export function DaDataPartyLookup({
  companyId,
  countryCode,
  countryName,
  supported,
  onApplyParty,
}: DaDataPartyLookupProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<DaDataPartyResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchedOnce, setSearchedOnce] = useState(false);

  const runSearch = async (q: string) => {
    const clean = q.trim();
    if (!supported || clean.length < 2) {
      setResults([]);
      setSearchedOnce(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/dadata/party`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ query: clean, countryCode }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Ошибка запроса к DaData");
      setResults(Array.isArray(data?.suggestions) ? data.suggestions : []);
      setSearchedOnce(true);
    } catch (err: any) {
      setErrorMsg(err?.message || "Не удалось выполнить поиск");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!supported) {
      setResults([]);
      return;
    }
    const clean = query.trim();
    if (clean.length < 3) {
      setResults([]);
      setSearchedOnce(false);
      return;
    }
    const t = setTimeout(() => {
      runSearch(clean);
    }, 380);
    return () => clearTimeout(t);
  }, [query, countryCode, supported]);

  if (!supported) {
    return (
      <div className="p-3.5 rounded-2xl bg-transparent backdrop-blur-xl border border-white/20 text-[14px] text-white/85 flex flex-wrap items-center gap-2">
        <Building2 className="w-4 h-4 text-[#E7C768] shrink-0" />
        <span>
          Для юрисдикции «{countryName}» заполните реквизиты компании и международные поля SWIFT / IBAN ниже вручную.
        </span>
        <ContractHelpTrigger topicKey="req.swift_iban" />
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl bg-transparent backdrop-blur-xl border border-[#E7C768]/50 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-2">
          <Search className="w-4 h-4 text-[#E7C768] shrink-0" />
          <span>Быстрое автозаполнение по ИНН / БИН / УНП / ОГРН или названию ({countryName})</span>
          <ContractHelpTrigger topicKey="req.dadata" />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              runSearch(query);
            }
          }}
          placeholder={
            countryCode === "KZ"
              ? "Введите БИН (12 цифр) или название ТОО / ИП..."
              : countryCode === "BY"
              ? "Введите УНП (9 цифр) или название компании РБ..."
              : "Введите ИНН, ОГРН, ФИО ИП или название организации..."
          }
          className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-transparent border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55"
        />
        <button
          type="button"
          onClick={() => runSearch(query)}
          disabled={loading || query.trim().length < 2}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>Найти и заполнить</span>
        </button>
      </div>

      {errorMsg && (
        <div className="text-[14px] text-[#F4EE8E]">{errorMsg}</div>
      )}

      {results.length > 0 && (
        <div className="max-h-60 overflow-y-auto custom-gold-scrollbar rounded-2xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/60 p-1.5 space-y-1">
          {results.map((item, idx) => (
            <button
              key={`${item.inn}-${idx}`}
              type="button"
              onClick={() => {
                onApplyParty(item);
                setResults([]);
                setQuery("");
                setSearchedOnce(false);
              }}
              className="w-full text-left px-3 py-2 rounded-xl border border-transparent hover:border-[#E7C768] hover:bg-white/10 transition cursor-pointer space-y-0.5"
            >
              <div className="text-[14px] font-bold text-[#F4EE8E] break-words">
                {item.short_name || item.full_name}
              </div>
              <div className="text-[14px] text-white/90 break-words">
                {countryCode === "KZ" ? "БИН" : countryCode === "BY" ? "УНП" : "ИНН"}: {item.inn || "—"}
                {item.ogrn && item.ogrn !== item.inn ? ` • ОГРН: ${item.ogrn}` : ""}
                {item.signer_fio ? ` • ${item.signer_fio}` : ""}
              </div>
              {item.legal_address && (
                <div className="text-[14px] text-white/75 break-words">{item.legal_address}</div>
              )}
            </button>
          ))}
        </div>
      )}

      {searchedOnce && !loading && results.length === 0 && !errorMsg && (
        <div className="text-[14px] text-white/80">
          По этому запросу в реестре пока не найдено совпадений — проверьте ИНН/БИН или заполните поля ниже вручную.
        </div>
      )}
    </div>
  );
}

interface DaDataBankLookupProps {
  companyId: string;
  onApplyBank: (bank: DaDataBankResult) => void;
}

export function DaDataBankLookup({ companyId, onApplyBank }: DaDataBankLookupProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<DaDataBankResult[]>([]);

  const handleFindBank = async (q: string) => {
    const clean = q.trim();
    if (clean.length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/dadata/bank`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ query: clean }),
        }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data?.suggestions)) {
        setResults(data.suggestions);
      }
    } catch {
      // keep silent on network hiccup
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 3) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => handleFindBank(clean), 380);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleFindBank(query);
              }
            }}
            placeholder="Подбор банка по БИК, SWIFT или названию (например: 044525974 или Сбербанк)..."
            className="w-full px-3.5 py-2 rounded-xl bg-transparent border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55"
          />
        </div>
        <button
          type="button"
          onClick={() => handleFindBank(query)}
          disabled={loading || query.trim().length < 2}
          className="px-3.5 py-2 rounded-xl border border-[#E7C768]/70 text-[#F4EE8E] text-[14px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Landmark className="w-4 h-4" />}
          <span>Подобрать банк</span>
        </button>
      </div>

      {results.length > 0 && (
        <div className="max-h-48 overflow-y-auto custom-gold-scrollbar rounded-2xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/60 p-1.5 space-y-1">
          {results.map((b, i) => (
            <button
              key={`${b.bik}-${i}`}
              type="button"
              onClick={() => {
                onApplyBank(b);
                setResults([]);
                setQuery("");
              }}
              className="w-full text-left px-3 py-2 rounded-xl border border-transparent hover:border-[#E7C768] hover:bg-white/10 transition cursor-pointer"
            >
              <div className="text-[14px] font-bold text-[#F4EE8E] break-words">{b.bank_name}</div>
              <div className="text-[14px] text-white/85 break-words">
                БИК: {b.bik || "—"} {b.swift ? `• SWIFT: ${b.swift}` : ""} {b.corr_account ? `• К/с: ${b.corr_account}` : ""}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
