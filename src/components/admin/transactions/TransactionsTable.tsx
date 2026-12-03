import React from "react";
import { Loader2 } from "lucide-react";
import { EntityLink, GLASS_CARD_CLASS, GOLD_TEXT_CLASS } from "../panel/adminConfig";
import { InfiniteScrollTrigger, TablePaginationBar } from "../panel/PaginationControls";
import { formatAdminTransaction } from "./transactionFormatters";

interface TransactionsTableProps {
  txTotal: number;
  txSearchInput: string;
  onTxSearchChange: (val: string) => void;
  txLoading: boolean;
  txRows: any[];
  txMobileRows: any[];
  txMobileHasMore: boolean;
  txLoadingMore: boolean;
  onLoadMoreMobile: () => void;
  txPage: number;
  onPageChange: (page: number) => void;
  onSelectTx: (tx: any) => void;
}

export function TransactionsTable({
  txTotal,
  txSearchInput,
  onTxSearchChange,
  txLoading,
  txRows,
  txMobileRows,
  txMobileHasMore,
  txLoadingMore,
  onLoadMoreMobile,
  txPage,
  onPageChange,
  onSelectTx,
}: TransactionsTableProps) {
  return (
    <div className={`${GLASS_CARD_CLASS} p-4 space-y-3`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h3 className={`text-base font-bold ${GOLD_TEXT_CLASS}`}>
          Последние транзакции — {txTotal}
        </h3>
        <input
          value={txSearchInput}
          onChange={(e) => onTxSearchChange(e.target.value)}
          placeholder="Поиск по клиенту / email / лимиту / заметке…"
          className="w-full sm:w-80 bg-transparent text-sm text-white px-3.5 py-2 rounded-xl border border-white/20 focus:outline-none focus:border-[#E7C768] placeholder:text-slate-300"
        />
      </div>

      {txLoading ? (
        <div className="text-center py-8 text-white text-sm flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#E7C768]" /> Загрузка транзакций...
        </div>
      ) : (
        <>
          <div className="md:hidden space-y-2.5">
            {txMobileRows.map((t) => {
              const fmt = formatAdminTransaction(t);
              return (
                <div
                  key={t.id}
                  onClick={() => onSelectTx(t)}
                  className="rounded-2xl border border-white/15 bg-transparent backdrop-blur-md p-3.5 space-y-1.5 cursor-pointer hover:border-[#E7C768]/60 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-semibold text-white break-words min-w-0">
                      {t._emp_name || t._emp_email || "—"}
                    </span>
                    <div className="text-right shrink-0">
                      <div className={`font-mono font-bold text-sm ${GOLD_TEXT_CLASS}`}>
                        {fmt.amountDisplay}
                      </div>
                      {fmt.amountSubLabel && (
                        <div className="text-sm text-white/90 font-medium break-words">
                          {fmt.amountSubLabel}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-medium text-[#E7C768] break-words">
                    {fmt.typeLabel}
                    {fmt.typeSubLabel ? ` · ${fmt.typeSubLabel}` : ""}
                  </div>
                  <div className="text-sm text-white/90 break-words">{fmt.primaryNote}</div>
                  {fmt.secondaryNote && (
                    <div className="text-sm text-slate-300 break-words">{fmt.secondaryNote}</div>
                  )}
                  <div className="text-sm text-slate-300">
                    {t.created_at ? new Date(t.created_at).toLocaleString() : ""}
                  </div>
                </div>
              );
            })}
            {txMobileRows.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-300">Нет транзакций</div>
            ) : (
              <InfiniteScrollTrigger
                hasMore={txMobileHasMore}
                loading={txLoadingMore}
                loadedCount={txMobileRows.length}
                total={txTotal}
                onLoadMore={onLoadMoreMobile}
                compact
              />
            )}
          </div>

          <div className="hidden md:block space-y-3">
            <div className="overflow-x-auto border border-white/15 rounded-2xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-transparent border-b border-white/15 text-[#E7C768] text-sm font-semibold">
                  <tr>
                    <th className="p-3">Дата</th>
                    <th className="p-3">Клиент</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Тип</th>
                    <th className="p-3">Сумма / лимит</th>
                    <th className="p-3">Заметка</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {txRows.map((t) => {
                    const fmt = formatAdminTransaction(t);
                    return (
                      <tr
                        key={t.id}
                        className="hover:bg-white/5 cursor-pointer transition"
                        onClick={() => onSelectTx(t)}
                      >
                        <td className="p-3 text-slate-300 text-sm whitespace-nowrap align-top">
                          {t.created_at ? new Date(t.created_at).toLocaleString() : ""}
                        </td>
                        <td className="p-3 align-top" onClick={(e) => e.stopPropagation()}>
                          {t._emp_id ? (
                            <EntityLink kind="employer" id={t._emp_id}>
                              {t._emp_name || t._emp_email || "—"}
                            </EntityLink>
                          ) : (
                            <span className="text-slate-300 text-sm">—</span>
                          )}
                        </td>
                        <td className="p-3 text-slate-300 text-sm align-top">
                          {t._emp_email || "—"}
                        </td>
                        <td className="p-3 align-top">
                          <div className="font-medium text-white text-sm">{fmt.typeLabel}</div>
                          {fmt.typeSubLabel && (
                            <div className="text-sm text-[#E7C768] font-medium">
                              {fmt.typeSubLabel}
                            </div>
                          )}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className={`font-mono font-bold text-sm ${GOLD_TEXT_CLASS}`}>
                            {fmt.amountDisplay}
                          </div>
                          {fmt.amountSubLabel && (
                            <div className="text-sm text-white/90">{fmt.amountSubLabel}</div>
                          )}
                        </td>
                        <td className="p-3 max-w-[360px] text-white/90 text-sm align-top" title={fmt.searchTitle}>
                          <div className="break-words">{fmt.primaryNote}</div>
                          {fmt.secondaryNote && (
                            <div className="text-sm text-slate-300 break-words mt-0.5">
                              {fmt.secondaryNote}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {txRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-300 text-sm">
                        Нет транзакций
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <TablePaginationBar
              page={txPage}
              total={txTotal}
              loading={txLoading}
              onPageChange={onPageChange}
            />
          </div>
        </>
      )}
    </div>
  );
}
