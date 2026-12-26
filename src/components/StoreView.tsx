import { useState } from 'react';
import { ShoppingBag, Plus } from 'lucide-react';
import { formatUZS, STORE_CATALOG } from '../lib/catalog';
import { CatalogItem, ItemCategory } from '../types';
import { PackageVisual } from './PackageVisual';

interface StoreViewProps {
  onAddToCart: (item: CatalogItem) => void;
  onQuickBuy: (item: CatalogItem) => void;
  cartCount: number;
  onOpenCart: () => void;
}

const CATEGORIES: { id: 'all' | ItemCategory; label: string }[] = [
  { id: 'all', label: 'Barchasi' },
  { id: 'case', label: 'Caselar' },
  { id: 'rank', label: 'Ranklar' },
  { id: 'key', label: 'Kalitlar' },
  { id: 'shards', label: 'Shardslar' },
];

export function StoreView({ onAddToCart, onQuickBuy, cartCount, onOpenCart }: StoreViewProps) {
  const [filter, setFilter] = useState<'all' | ItemCategory>('all');

  const items =
    filter === 'all' ? STORE_CATALOG : STORE_CATALOG.filter((i) => i.category === filter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            INFERNO SMP Do'koni
          </h1>
          <p className="mt-2 text-sm sm:text-base text-white/65 max-w-2xl">
            Barcha narxlar rasmiy so'mda (UZS) ko'rsatilgan. Har bir paket uchun alohida
            Minecraft uslubidagi ko'rinish.
          </p>
        </div>

        <button
          onClick={onOpenCart}
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-sm font-semibold text-white flex items-center gap-2 self-start md:self-auto transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4 text-amber-300" />
          <span>Savatcha</span>
          <span className="font-mono text-amber-300 tabular-nums">({cartCount})</span>
        </button>
      </div>

      {/* Category Filter Segmented Control */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black/45 border border-white/12">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setFilter(cat.id)}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              filter === cat.id
                ? 'bg-amber-500 text-[#0b0c10]'
                : 'text-white/70 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((item) => (
          <article
            key={item.id}
            className="glass-panel glass-hover rounded-2xl overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] w-full overflow-hidden bg-black/40 relative">
              <PackageVisual item={item} />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b0c12]/85 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white/80">
                <span>
                  {item.category === 'rank'
                    ? 'Rank · 30 kunlik'
                    : item.category === 'case'
                    ? 'Promo Case'
                    : item.category === 'key'
                    ? 'Sandiq kaliti'
                    : 'Valyuta to\'plami'}
                </span>
                {item.featured && <span className="text-amber-300 font-semibold">Ommabop</span>}
              </div>
            </div>

            <div className="p-6 flex-1 flex flex-col justify-between gap-5">
              <div>
                <p className="text-xs text-white/55">{item.subtitle}</p>
                <h2 className="mt-1 text-xl font-bold text-white">{item.name}</h2>

                <ul className="mt-4 space-y-1.5 text-sm text-white/75">
                  {item.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.accent }}
                      />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-white/55">Narxi</span>
                  <span className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                    {formatUZS(item.price)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => onAddToCart(item)}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/16 border border-white/14 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Savatchaga</span>
                  </button>
                  <button
                    onClick={() => onQuickBuy(item)}
                    className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold transition-colors cursor-pointer"
                  >
                    Sotib olish
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
