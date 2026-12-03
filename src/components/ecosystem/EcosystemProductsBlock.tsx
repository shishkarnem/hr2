import React from "react";
import {
  DEFAULT_ECOSYSTEM_LAYOUT,
  EcosystemFooterLayout,
  EcosystemProductButton,
  getEcosystemButtonClass,
  getEcosystemContainerClass,
  sanitizeSafeHref,
} from "./ecosystemLayout";

interface Props {
  products: EcosystemProductButton[];
  layout?: Partial<EcosystemFooterLayout> | null;
  forceViewport?: "responsive" | "mobile";
  showTitle?: boolean;
  disableNavigation?: boolean;
}

export default function EcosystemProductsBlock({
  products,
  layout,
  forceViewport = "responsive",
  showTitle = true,
  disableNavigation = false,
}: Props) {
  const mergedLayout: EcosystemFooterLayout = {
    ...DEFAULT_ECOSYSTEM_LAYOUT,
    ...(layout || {}),
  };
  const visibleProducts = (products || []).filter((p) => p.is_active !== false);
  const containerCls = getEcosystemContainerClass(mergedLayout, forceViewport);
  const btnCls = getEcosystemButtonClass(mergedLayout, forceViewport);

  return (
    <div className="bg-transparent backdrop-blur-xl border border-[#E7C768]/35 rounded-3xl p-5 sm:p-6 space-y-4 w-full min-w-0">
      {showTitle && mergedLayout.blockTitle && (
        <h3 className="text-base font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
          {mergedLayout.blockTitle}
        </h3>
      )}

      {visibleProducts.length === 0 ? (
        <div className="text-sm text-slate-200 py-3">
          Кнопки продуктов экосистемы пока не добавлены.
        </div>
      ) : (
        <div className={containerCls} data-testid="ecosystem-buttons-container">
          {visibleProducts.map((item) => {
            const safeHref = sanitizeSafeHref(item.url);
            return (
              <a
                key={item.id}
                href={safeHref}
                target={disableNavigation ? undefined : "_blank"}
                rel={disableNavigation ? undefined : "noopener noreferrer"}
                onClick={disableNavigation ? (e) => e.preventDefault() : undefined}
                className={btnCls}
              >
                {item.is_support && (
                  <svg className="w-4 h-4 shrink-0 text-[#17344F]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.062 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.831-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z" />
                  </svg>
                )}
                <span className="break-words">{item.title}</span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
