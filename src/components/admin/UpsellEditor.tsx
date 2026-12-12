"use client";

import { useEffect, useState } from "react";

export interface UpsellFormItem {
  upsellProductId: string;
  upsellPrice: string;
  headline: string;
}

interface CatalogProduct {
  id: string;
  title: string;
  slug: string;
  price: number;
}

interface UpsellEditorProps {
  currentProductId?: string;
  value: UpsellFormItem[];
  onChange: (next: UpsellFormItem[]) => void;
}

export default function UpsellEditor({
  currentProductId,
  value,
  onChange,
}: UpsellEditorProps) {
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);

  useEffect(() => {
    fetch("/api/admin/products")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCatalog(
            data.filter((p: CatalogProduct) => p.id !== currentProductId)
          );
        }
      })
      .catch(() => null);
  }, [currentProductId]);

  const handleAdd = () => {
    onChange([
      ...value,
      { upsellProductId: "", upsellPrice: "", headline: "" },
    ]);
  };

  const handleUpdate = (
    index: number,
    patch: Partial<UpsellFormItem>
  ) => {
    const next = value.map((item, i) =>
      i === index ? { ...item, ...patch } : item
    );
    onChange(next);
  };

  const handleRemove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="bg-surface-container-lowest border border-border-subtle p-space-lg flex flex-col space-y-space-md">
      <div className="flex items-start justify-between gap-space-md border-b border-border-subtle pb-2">
        <div>
          <h2 className="font-label-lg uppercase tracking-wider text-text-editorial">
            Checkout Upsells (Order Bumps)
          </h2>
          <p className="font-body-sm text-text-muted mt-1">
            Offer related digital products as one-click add-ons on checkout to increase order value.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="bg-surface-variant hover:bg-surface-bright text-text-editorial border border-border-subtle px-space-md py-1.5 font-label-sm uppercase tracking-wider shrink-0 transition-colors"
        >
          + Add Upsell
        </button>
      </div>

      {value.length === 0 ? (
        <p className="font-body-sm text-text-muted">
          No upsells configured for this product yet.
        </p>
      ) : (
        <div className="flex flex-col space-y-space-md">
          {value.map((item, idx) => {
            const selectedProd = catalog.find(
              (p) => p.id === item.upsellProductId
            );
            return (
              <div
                key={idx}
                className="bg-surface p-space-md border border-border-subtle flex flex-col space-y-space-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label-sm uppercase text-surface-tint tracking-wider">
                    Upsell #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    className="text-text-muted hover:text-error font-label-sm uppercase text-[11px]"
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                  <div className="flex flex-col space-y-1">
                    <label className="font-label-sm uppercase text-text-muted">
                      Upsell Product
                    </label>
                    <select
                      value={item.upsellProductId}
                      onChange={(e) =>
                        handleUpdate(idx, { upsellProductId: e.target.value })
                      }
                      className="bg-surface-container-lowest text-text-editorial p-space-sm border border-border-subtle focus:border-border-active outline-none font-body-md"
                    >
                      <option value="">Select a product...</option>
                      {catalog.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.title} (₹{prod.price})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col space-y-1">
                    <label className="font-label-sm uppercase text-text-muted">
                      Special Upsell Price (INR, optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={item.upsellPrice}
                      onChange={(e) =>
                        handleUpdate(idx, { upsellPrice: e.target.value })
                      }
                      placeholder={
                        selectedProd
                          ? `Default: ₹${selectedProd.price}`
                          : "Leave empty for regular price"
                      }
                      className="bg-surface-container-lowest text-text-editorial p-space-sm border border-border-subtle focus:border-border-active outline-none font-body-md"
                    />
                  </div>
                </div>

                <div className="flex flex-col space-y-1">
                  <label className="font-label-sm uppercase text-text-muted">
                    Order Bump Pitch (Optional)
                  </label>
                  <input
                    type="text"
                    value={item.headline}
                    onChange={(e) =>
                      handleUpdate(idx, { headline: e.target.value })
                    }
                    placeholder="e.g. Add our Clinical Cheat Sheets bundle for 50% off!"
                    className="bg-surface-container-lowest text-text-editorial p-space-sm border border-border-subtle focus:border-border-active outline-none font-body-md"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
