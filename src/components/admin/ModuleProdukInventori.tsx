import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Boxes,
  Camera,
  ChefHat,
  ClipboardCheck,
  Coffee,
  Flame,
  ImagePlus,
  Layers,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { processAndUploadMenuImage } from '../../lib/imageUpload';
import {
  checkRecipeCapacity,
  computeInventorySummary,
  computeMenuGramAndHPP,
  formatGram,
  formatRupiah,
  getEtalaseRemainingQty,
  getEtalaseRemainingValue,
  getRemainingGram,
} from '../../lib/accounting';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import type { AppState, MenuCategory, MenuItem } from '../../types';

interface ModuleProdukInventoriProps {
  state: AppState;
  onToggleMenu: (menuId: string) => void;
  onAddMenu: (data: {
    name: string;
    category: MenuItem['category'];
    stockMode?: MenuItem['stockMode'];
    price: number;
    variantPrices?: { PANAS?: number; DINGIN?: number };
    desc: string;
    image?: string;
    recipe: Array<{ ingId: string; gram: number }>;
  }) => void;
  onUpdatePrice: (
    menuId: string,
    newPrice: number,
    variantPrices?: { PANAS?: number; DINGIN?: number }
  ) => void;
  onUpdateMenuRecipe?: (menuId: string, recipe: Array<{ ingId: string; gram: number }>) => void;
  onUpdateMenuImage: (menuId: string, imageUrl: string) => void;
  onRestock: (params: {
    ingId: string;
    addGram: number;
    totalCost: number;
    payMethod: 'Tunai / Kas' | 'Tunai (Kas Pribadi / Owner)' | 'Transfer Bank' | 'Utang Supplier (Tempo)';
    supplierId: string;
  }) => void;
  onOpnameWaste: (params: { ingId: string; lossGram: number; reason: string }) => void;
  onCookEtalase: (menuId: string, batchQty: number) => void;
  onWasteEtalase: (menuId: string, wasteQty: number, reason: string) => void;
  activeSubTab?: 'stok_kafe' | 'stok_resto' | 'katalog' | 'resep' | 'mutasi';
  onChangeSubTab?: (tab: 'stok_kafe' | 'stok_resto' | 'katalog' | 'resep' | 'mutasi') => void;
}

export function ModuleProdukInventori({
  state,
  onToggleMenu,
  onAddMenu,
  onUpdatePrice,
  onUpdateMenuRecipe,
  onUpdateMenuImage,
  onRestock,
  onOpnameWaste,
  onCookEtalase,
  onWasteEtalase,
  activeSubTab,
  onChangeSubTab,
}: ModuleProdukInventoriProps) {
  const [internalSubTab, setInternalSubTab] = useState<
    'stok_kafe' | 'stok_resto' | 'katalog' | 'resep' | 'mutasi'
  >('stok_kafe');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: 'stok_kafe' | 'stok_resto' | 'katalog' | 'resep' | 'mutasi') => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [modalMode, setModalMode] = useState<
    | 'restock'
    | 'opname'
    | 'add_menu'
    | 'cook_etalase'
    | 'waste_etalase'
    | 'edit_photo'
    | 'edit_recipe'
    | 'edit_price'
    | null
  >(null);

  useEffect(() => {
    if (!modalMode) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalMode(null);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [modalMode]);
  const [ingSearch, setIngSearch] = useState('');
  const [ingGroup, setIngGroup] = useState<'ALL' | 'BA' | 'DR' | 'SR' | 'BH' | 'DS'>('ALL');
  const [restoSearch, setRestoSearch] = useState('');
  const [katalogSearch, setKatalogSearch] = useState('');
  const [katalogCatFilter, setKatalogCatFilter] = useState<'Semua' | MenuCategory>('Semua');
  const [katalogUnitFilter, setKatalogUnitFilter] = useState<'ALL' | 'DIRECT_BOM' | 'ETALASE_BATCH'>('ALL');
  const [resepSearch, setResepSearch] = useState('');
  const [resepCatFilter, setResepCatFilter] = useState<'Semua' | MenuCategory>('Semua');
  const [mutasiTypeFilter, setMutasiTypeFilter] = useState<'ALL' | 'IN' | 'OUT' | 'WASTE'>('ALL');
  const summary = computeInventorySummary(state.ingredients, state.etalase || []);
  const totalCafeSKU = useMemo(
    () => state.ingredients.filter((ing) => ing.unitType !== 'RESTO').length,
    [state.ingredients]
  );

  const cafeIngredients = useMemo(() => {
    const q = ingSearch.toLowerCase();
    return state.ingredients.filter((ing) => {
      if (ing.unitType === 'RESTO') return false;
      const code = ing.code.toUpperCase();
      const matchGroup =
        ingGroup === 'ALL' ||
        (ingGroup === 'BA' && code.startsWith('BA')) ||
        (ingGroup === 'DR' && code.startsWith('DR')) ||
        (ingGroup === 'SR' && (code.startsWith('SR') || code.startsWith('GR'))) ||
        (ingGroup === 'BH' && (code.startsWith('BH') || code.startsWith('BM') || code.startsWith('SY'))) ||
        (ingGroup === 'DS' && code.startsWith('DS'));
      const matchQ = ing.name.toLowerCase().includes(q) || code.toLowerCase().includes(q);
      return matchGroup && matchQ;
    });
  }, [state.ingredients, ingSearch, ingGroup]);

  const restoIngredients = useMemo(() => {
    const q = restoSearch.toLowerCase();
    return state.ingredients.filter(
      (ing) =>
        ing.unitType === 'RESTO' &&
        (ing.name.toLowerCase().includes(q) || ing.code.toLowerCase().includes(q))
    );
  }, [state.ingredients, restoSearch]);

  const restoMenus = useMemo(
    () => state.menus.filter((m) => m.stockMode === 'ETALASE_BATCH'),
    [state.menus]
  );

  const filteredKatalogMenus = useMemo(() => {
    const q = katalogSearch.toLowerCase();
    return state.menus.filter((m) => {
      const matchCat = katalogCatFilter === 'Semua' || m.category === katalogCatFilter;
      const matchUnit = katalogUnitFilter === 'ALL' || m.stockMode === katalogUnitFilter;
      const matchQ = m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q);
      return matchCat && matchUnit && matchQ;
    });
  }, [state.menus, katalogSearch, katalogCatFilter, katalogUnitFilter]);

  const filteredResepMenus = useMemo(() => {
    const q = resepSearch.toLowerCase();
    return state.menus.filter((m) => {
      const matchCat = resepCatFilter === 'Semua' || m.category === resepCatFilter;
      const matchQ = m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [state.menus, resepSearch, resepCatFilter]);

  // Restock Form
  const [restockIngId, setRestockIngId] = useState(state.ingredients[0]?.id || 'ing_beras');
  const [restockQty, setRestockQty] = useState(2000);
  const [restockCost, setRestockCost] = useState(30000);
  const [restockMethod, setRestockMethod] = useState<
    'Tunai / Kas' | 'Tunai (Kas Pribadi / Owner)' | 'Transfer Bank' | 'Utang Supplier (Tempo)'
  >('Tunai / Kas');
  const [restockSupplierId, setRestockSupplierId] = useState(state.suppliers[0]?.id || 'sup_1');

  // Opname Form
  const [opnameIngId, setOpnameIngId] = useState(state.ingredients[0]?.id || 'ing_beras');
  const [opnameLoss, setOpnameLoss] = useState(100);
  const [opnameReason, setOpnameReason] = useState('');
  const [confirmOpname, setConfirmOpname] = useState<
    { ingId: string; lossGram: number; reason: string } | null
  >(null);
  const [confirmWaste, setConfirmWaste] = useState<
    { menuId: string; menuName: string; qty: number; reason: string } | null
  >(null);
  const [confirmRestock, setConfirmRestock] = useState<
    {
      ingId: string;
      addGram: number;
      totalCost: number;
      payMethod: 'Tunai / Kas' | 'Tunai (Kas Pribadi / Owner)' | 'Transfer Bank' | 'Utang Supplier (Tempo)';
      supplierId: string;
    } | null
  >(null);

  const DEFAULT_RECIPE_BY_CAT: Record<MenuCategory, Array<{ ingId: string; gram: number }>> = {
    Coffee: [
      { ingId: 'ba004', gram: 15 },
      { ingId: 'ba015', gram: 120 },
      { ingId: 'dr010', gram: 100 },
      { ingId: 'ba016', gram: 100 },
    ],
    'Milk Base': [
      { ingId: 'dr010', gram: 100 },
      { ingId: 'dr018', gram: 15 },
      { ingId: 'ba015', gram: 60 },
      { ingId: 'ba016', gram: 100 },
    ],
    Juice: [
      { ingId: 'bh024', gram: 100 },
      { ingId: 'ba001', gram: 25 },
      { ingId: 'ba015', gram: 100 },
      { ingId: 'ba016', gram: 80 },
    ],
    Mocktail: [
      { ingId: 'sr001', gram: 20 },
      { ingId: 'ba009', gram: 150 },
      { ingId: 'ba015', gram: 50 },
      { ingId: 'ba016', gram: 80 },
    ],
    Tea: [
      { ingId: 'ba008', gram: 1 },
      { ingId: 'ba001', gram: 25 },
      { ingId: 'ba015', gram: 150 },
    ],
    Dessert: [
      { ingId: 'ds_bundcake', gram: 1 },
      { ingId: 'ds_whippy', gram: 50 },
      { ingId: 'ds_icecream', gram: 50 },
    ],
    Makanan: [
      { ingId: 'ing_beras', gram: 160 },
      { ingId: 'ing_ayam', gram: 150 },
      { ingId: 'ing_bumbu', gram: 25 },
    ],
  };

  // Add Menu Form
  const [menuName, setMenuName] = useState('');
  const [menuCat, setMenuCat] = useState<MenuItem['category']>('Coffee');
  const [menuStockMode, setMenuStockMode] = useState<MenuItem['stockMode']>('DIRECT_BOM');
  const [menuPrice, setMenuPrice] = useState(18000);
  const [menuHasVariantPrice, setMenuHasVariantPrice] = useState(false);
  const [menuPriceHot, setMenuPriceHot] = useState(18000);
  const [menuPriceIce, setMenuPriceIce] = useState(20000);
  const [menuDesc, setMenuDesc] = useState('');
  const [menuImage, setMenuImage] = useState('');
  const [menuImageUploading, setMenuImageUploading] = useState(false);
  const [menuRecipeDraft, setMenuRecipeDraft] = useState<Array<{ ingId: string; gram: number }>>(
    () => DEFAULT_RECIPE_BY_CAT.Coffee
  );
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState<number>(0);
  const [editingHasVariantPrice, setEditingHasVariantPrice] = useState<boolean>(false);
  const [editingPriceHot, setEditingPriceHot] = useState<number>(0);
  const [editingPriceIce, setEditingPriceIce] = useState<number>(0);

  // Edit Recipe Modal State
  const [recipeMenuId, setRecipeMenuId] = useState<string | null>(null);
  const [editRecipeDraft, setEditRecipeDraft] = useState<Array<{ ingId: string; gram: number }>>([]);

  // Edit Photo Modal State
  const [photoMenuId, setPhotoMenuId] = useState<string | null>(null);
  const [photoDraftUrl, setPhotoDraftUrl] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);

  // Cook & Waste Etalase Forms
  const [etalaseMenuId, setEtalaseMenuId] = useState(restoMenus[0]?.id || 'mkn_1');
  const [cookQty, setCookQty] = useState(5);
  const [wasteQty, setWasteQty] = useState(1);
  const [wasteReason, setWasteReason] = useState('Sisa tidak terjual akhir shift');

  const openRecipeEditor = (menu: MenuItem) => {
    setRecipeMenuId(menu.id);
    setEditRecipeDraft(
      menu.recipe && menu.recipe.length > 0
        ? menu.recipe.map((r) => ({ ingId: r.ingId, gram: r.gram }))
        : [{ ingId: 'ba015', gram: 100 }]
    );
    setModalMode('edit_recipe');
  };

  const renderRecipeEditor = (
    draft: Array<{ ingId: string; gram: number }>,
    setDraft: React.Dispatch<React.SetStateAction<Array<{ ingId: string; gram: number }>>>,
    sellingPrice: number
  ) => {
    const basicHpp = draft.reduce((sum, r) => {
      const ing = state.ingredients.find((i) => i.id === r.ingId);
      return sum + (ing ? ing.costPerGram * (Number(r.gram) || 0) : 0);
    }, 0);
    const totalGram = draft.reduce((sum, r) => sum + (Number(r.gram) || 0), 0);
    const marginPct =
      sellingPrice > 0 ? Math.round(((sellingPrice - basicHpp) / sellingPrice) * 100) : 0;

    const addOrIncrementIng = (ingId: string, defaultGram: number) => {
      setDraft((prev) => {
        if (prev.some((r) => r.ingId === ingId)) return prev;
        return [...prev, { ingId, gram: defaultGram }];
      });
    };

    return (
      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-stone-800 text-[11px]">
            Komposisi Bahan Baku (Resep BOM)
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {state.ingredients.some((i) => i.id === 'ba015') && (
              <button
                type="button"
                onClick={() => addOrIncrementIng('ba015', 100)}
                className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold hover:bg-sky-100"
              >
                + Air Mineral (ml)
              </button>
            )}
            {state.ingredients.some((i) => i.id === 'ba016') && (
              <button
                type="button"
                onClick={() => addOrIncrementIng('ba016', 100)}
                className="px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-semibold hover:bg-cyan-100"
              >
                + Es Crystal (g)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const firstUnused =
                  state.ingredients.find((i) => !draft.some((d) => d.ingId === i.id)) ||
                  state.ingredients[0];
                if (firstUnused) {
                  setDraft((prev) => [...prev, { ingId: firstUnused.id, gram: 15 }]);
                }
              }}
              className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold hover:bg-emerald-100"
            >
              + Bahan Lain
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {draft.map((row, idx) => {
            const ing = state.ingredients.find((i) => i.id === row.ingId);
            return (
              <div key={`${row.ingId}-${idx}`} className="flex items-center gap-1.5">
                <select
                  value={row.ingId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setDraft((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, ingId: nextId } : r))
                    );
                  }}
                  className="flex-1 min-w-0 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-[11px]"
                >
                  {state.ingredients.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name} ({opt.unit || 'g'})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={row.gram}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value));
                    setDraft((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, gram: val } : r))
                    );
                  }}
                  className="w-20 px-2 py-1.5 border border-stone-300 rounded-lg text-right font-mono text-[11px] bg-white"
                />
                <span className="text-[10px] text-stone-500 w-6 shrink-0">
                  {ing?.unit || 'g'}
                </span>
                <button
                  type="button"
                  disabled={draft.length <= 1}
                  onClick={() => setDraft((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1 text-rose-500 hover:text-rose-700 disabled:opacity-30"
                  title="Hapus bahan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-1.5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
          <span className="text-stone-600">
            Total Takaran: <strong>{totalGram} g/ml</strong>
          </span>
          <span className="font-bold text-emerald-800">
            Basic HPP {formatRupiah(Math.round(basicHpp))} · Margin {marginPct}%
          </span>
        </div>
      </div>
    );
  };

  const handleAddMenu = (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuName.trim() || menuPrice <= 0) return;
    const validRecipe = menuRecipeDraft.filter((r) => r.ingId && r.gram > 0);
    onAddMenu({
      name: menuName.trim(),
      category: menuCat,
      stockMode: menuStockMode,
      price: menuPrice,
      variantPrices: menuHasVariantPrice
        ? { PANAS: menuPriceHot, DINGIN: menuPriceIce }
        : undefined,
      desc: menuDesc.trim(),
      image: menuImage.trim() || undefined,
      recipe: validRecipe.length > 0 ? validRecipe : DEFAULT_RECIPE_BY_CAT[menuCat],
    });
    setMenuName('');
    setMenuDesc('');
    setMenuImage('');
    setMenuHasVariantPrice(false);
    setMenuRecipeDraft(DEFAULT_RECIPE_BY_CAT[menuCat]);
    setModalMode(null);
  };

  return (
    <div className="space-y-5">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-stone-500">Total Bahan Kafe</div>
            <div className="text-base font-extrabold text-stone-900">{totalCafeSKU} SKU</div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-stone-500">Nilai Aset Stok</div>
            <div className="text-base font-extrabold text-stone-900">
              {formatRupiah(summary.totalAssetValue)}
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-stone-500">Stok Menipis</div>
            <div className="text-base font-extrabold text-stone-900">{summary.lowStockCount} bahan</div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-stone-500">Status Stok</div>
            <div
              className={`text-base font-extrabold ${
                summary.lowStockCount === 0 ? 'text-emerald-700' : 'text-amber-600'
              }`}
            >
              {summary.lowStockCount === 0 ? 'Aman' : 'Waspada'}
            </div>
          </div>
        </div>
      </div>

      {/* Tab 1A: Stok Kafe (Bahan Baku Racik Langsung) */}
      {subTab === 'stok_kafe' && (
        <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-stone-800">
                Unit Kafe · Bahan Baku Racik Langsung ({cafeIngredients.length} SKU)
              </span>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Pemakaian terpotong otomatis per gram/ml resep & langsung masuk HPP saat kasir memproses order.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEtalaseMenuId(restoMenus[0]?.id || 'mkn_1');
                  setCookQty(5);
                  setModalMode('cook_etalase');
                }}
                className="pl-1.5 pr-4 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <span className="w-7 h-7 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0">
                  <Flame className="w-3.5 h-3.5" />
                </span>
                Masak ke Etalase
              </button>
              <button
                type="button"
                onClick={() => setModalMode('restock')}
                className="pl-1.5 pr-4 py-1.5 rounded-full bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold inline-flex items-center gap-2"
              >
                <span className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                Restock Bahan
              </button>
              <button
                type="button"
                onClick={() => setModalMode('opname')}
                className="pl-1.5 pr-4 py-1.5 rounded-full bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold inline-flex items-center gap-2"
              >
                <span className="w-7 h-7 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                </span>
                Stok Opname
              </button>
              <button
                type="button"
                onClick={() => setModalMode('add_menu')}
                className="pl-1.5 pr-4 py-1.5 rounded-full bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold inline-flex items-center gap-2"
              >
                <span className="w-7 h-7 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                Menu Baru
              </button>
            </div>
          </div>
          <div className="px-5 py-2.5 border-b border-stone-100 bg-stone-50/60 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
              {(
                [
                  { id: 'ALL', label: 'Semua Bahan Kafe' },
                  { id: 'BA', label: 'BA · Bar & Kopi' },
                  { id: 'DR', label: 'DR · Dairy & Es Krim' },
                  { id: 'SR', label: 'SR/GR · Syrup & Groceries' },
                  { id: 'BH', label: 'BH/BM/SY · Buah & Sayur' },
                  { id: 'DS', label: 'DS · Dessert & Pastry' },
                ] as const
              ).map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setIngGroup(grp.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap ${
                    ingGroup === grp.id
                      ? 'bg-stone-900 text-white'
                      : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {grp.label}
                </button>
              ))}
            </div>
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={ingSearch}
                onChange={(e) => setIngSearch(e.target.value)}
                placeholder="Cari kode/nama bahan kafe..."
                className="pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                  <th className="py-3 px-4 font-medium">Bahan Baku Kafe</th>
                  <th className="py-3 px-3 font-medium text-right">Awal</th>
                  <th className="py-3 px-3 font-medium text-right">Masuk</th>
                  <th className="py-3 px-3 font-medium text-right">Terpakai</th>
                  <th className="py-3 px-3 font-medium text-right">Sisa Aktual</th>
                  <th className="py-3 px-3 font-medium text-right">Modal / Unit</th>
                  <th className="py-3 px-3 font-medium text-right">Nilai Aset</th>
                  <th className="py-3 px-4 font-medium text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {cafeIngredients.length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        title="Bahan tidak ditemukan"
                        description="Tidak ada bahan baku kafe yang cocok dengan pencarian atau filter grup ini."
                      />
                    </td>
                  </tr>
                )}
                {cafeIngredients.map((ing) => {
                  const rem = getRemainingGram(ing);
                  const assetVal = rem * ing.costPerGram;
                  const isLow = rem <= ing.minGram;
                  return (
                    <tr key={ing.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-800">
                          {ing.code} · {ing.name}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          Minimum: {formatGram(ing.minGram, ing.unit)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right text-stone-500 tabular-nums">
                        {formatGram(ing.initialGram, ing.unit)}
                      </td>
                      <td className="py-3 px-3 text-right text-emerald-700 font-medium tabular-nums">
                        +{formatGram(ing.restockGram, ing.unit)}
                      </td>
                      <td className="py-3 px-3 text-right text-green-700 font-medium tabular-nums">
                        -{formatGram(ing.usedGram + ing.wasteGram, ing.unit)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-stone-900 tabular-nums">
                        {formatGram(rem, ing.unit)}
                      </td>
                      <td className="py-3 px-3 text-right text-stone-600 tabular-nums">
                        Rp {Math.round(ing.costPerGram).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-800 tabular-nums">
                        {formatRupiah(assetVal)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isLow
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isLow ? 'Menipis' : 'Aman'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
                      </div>
        </div>
      )}

      {/* Tab 1B: Stok Resto & Etalase Matang */}
      {subTab === 'stok_resto' && (
        <div className="space-y-5">
          {/* Etalase Makanan Matang */}
          <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-stone-900">
                  1. Etalase Makanan Siap Jual ({summary.totalEtalaseRemainQty} porsi tersedia)
                </span>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Bahan mentah dimasak menjadi porsi etalase (aset matang). Saat terjual, porsi etalase terpotong dan baru diakui sebagai HPP. Sisa tidak terjual dicatat sebagai Waste.
                </p>
              </div>
              <span className="text-xs font-bold text-emerald-800 tabular-nums">
                Nilai Aset Etalase: {formatRupiah(summary.totalEtalaseAssetValue)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                    <th className="py-3 px-4 font-medium">Menu Resto (Etalase)</th>
                    <th className="py-3 px-3 font-medium text-right">Dimasak</th>
                    <th className="py-3 px-3 font-medium text-right">Terjual</th>
                    <th className="py-3 px-3 font-medium text-right">Sisa / Waste</th>
                    <th className="py-3 px-3 font-medium text-right">Siap Jual</th>
                    <th className="py-3 px-3 font-medium text-right">HPP / Porsi</th>
                    <th className="py-3 px-3 font-medium text-right">Nilai Etalase</th>
                    <th className="py-3 px-4 font-medium text-right">Aksi Dapur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(state.etalase || []).map((et) => {
                    const avail = getEtalaseRemainingQty(et);
                    const val = getEtalaseRemainingValue(et);
                    return (
                      <tr key={et.menuId} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-stone-900">{et.menuName}</div>
                          <div className="text-[11px] text-stone-400">
                            {et.category} · Dimasak: {et.lastCookedAt} · Masa simpan etalase 6 jam
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right text-stone-600 tabular-nums">
                          {et.cookedQty} porsi
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-700 font-medium tabular-nums">
                          {et.soldQty} porsi
                        </td>
                        <td className="py-3 px-3 text-right text-red-600 tabular-nums">
                          {et.wasteQty} porsi
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-stone-900 tabular-nums">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] ${
                              avail > 0
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {avail} porsi
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-stone-600 tabular-nums">
                          {formatRupiah(et.unitCostHPP)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-800 tabular-nums">
                          {formatRupiah(val)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEtalaseMenuId(et.menuId);
                                setCookQty(5);
                                setModalMode('cook_etalase');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Flame className="w-3 h-3" /> Masak
                            </button>
                            <button
                              type="button"
                              disabled={avail <= 0}
                              onClick={() => {
                                setEtalaseMenuId(et.menuId);
                                setWasteQty(Math.min(1, avail));
                                setModalMode('waste_etalase');
                              }}
                              className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-40 text-red-700 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Sisa
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bahan Mentah Dapur Resto */}
          <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-stone-800">
                  2. Gudang Bahan Mentah Resto ({restoIngredients.length} SKU Dapur)
                </span>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Bahan mentah terpotong saat tombol &ldquo;Masak&rdquo; dijalankan untuk mengisi Etalase Resto.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={restoSearch}
                    onChange={(e) => setRestoSearch(e.target.value)}
                    placeholder="Cari bahan dapur resto..."
                    className="pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <span className="text-xs font-bold text-emerald-800 tabular-nums">
                  Aset Bahan Mentah Resto: {formatRupiah(summary.restoRawAssetValue)}
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                    <th className="py-3 px-4 font-medium">Bahan Mentah Resto</th>
                    <th className="py-3 px-3 font-medium text-right">Awal</th>
                    <th className="py-3 px-3 font-medium text-right">Masuk</th>
                    <th className="py-3 px-3 font-medium text-right">Dimasak / Keluar</th>
                    <th className="py-3 px-3 font-medium text-right">Sisa Aktual</th>
                    <th className="py-3 px-3 font-medium text-right">Modal / Unit</th>
                    <th className="py-3 px-3 font-medium text-right">Nilai Aset</th>
                    <th className="py-3 px-4 font-medium text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {restoIngredients.length === 0 && (
                    <tr>
                      <td colSpan={8}>
                        <EmptyState
                          title="Bahan tidak ditemukan"
                          description="Tidak ada bahan mentah resto yang cocok dengan pencarian ini."
                        />
                      </td>
                    </tr>
                  )}
                  {restoIngredients.map((ing) => {
                    const rem = getRemainingGram(ing);
                    const assetVal = rem * ing.costPerGram;
                    const isLow = rem <= ing.minGram;
                    return (
                      <tr key={ing.id} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-stone-800">
                            {ing.code} · {ing.name}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            Minimum: {formatGram(ing.minGram, ing.unit)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right text-stone-500 tabular-nums">
                          {formatGram(ing.initialGram, ing.unit)}
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-700 font-medium tabular-nums">
                          +{formatGram(ing.restockGram, ing.unit)}
                        </td>
                        <td className="py-3 px-3 text-right text-green-700 font-medium tabular-nums">
                          -{formatGram(ing.usedGram + ing.wasteGram, ing.unit)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-stone-900 tabular-nums">
                          {formatGram(rem, ing.unit)}
                        </td>
                        <td className="py-3 px-3 text-right text-stone-600 tabular-nums">
                          Rp {Math.round(ing.costPerGram).toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-800 tabular-nums">
                          {formatRupiah(assetVal)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              isLow
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isLow ? 'Menipis' : 'Aman'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
                      </div>
        </div>
      )}

      {/* Tab 2: Katalog Menu */}
      {subTab === 'katalog' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['Semua', 'Coffee', 'Milk Base', 'Juice', 'Mocktail', 'Tea', 'Dessert', 'Makanan'] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setKatalogCatFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    katalogCatFilter === cat
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                value={katalogUnitFilter}
                onChange={(e) =>
                  setKatalogUnitFilter(e.target.value as 'ALL' | 'DIRECT_BOM' | 'ETALASE_BATCH')
                }
                className="px-2.5 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50 font-semibold text-stone-700"
              >
                <option value="ALL">Semua Unit</option>
                <option value="DIRECT_BOM">Unit Kafe</option>
                <option value="ETALASE_BATCH">Unit Resto</option>
              </select>
              <div className="relative flex-1 sm:w-52">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={katalogSearch}
                  onChange={(e) => setKatalogSearch(e.target.value)}
                  placeholder="Cari menu katalog..."
                  className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50 focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setModalMode('add_menu')}
                className="pl-1.5 pr-4 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0"
              >
                <span className="w-7 h-7 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                Menu Baru
              </button>
            </div>
          </div>

          {filteredKatalogMenus.length === 0 ? (
            <EmptyState
              icon={Utensils}
              title="Menu tidak ditemukan"
              description="Tidak ada menu yang cocok dengan pencarian, kategori, atau filter unit ini."
            />
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredKatalogMenus.map((item) => {
            const { hpp, totalGram, marginPct } = computeMenuGramAndHPP(item, state.ingredients);
            const isEditing = editingPriceId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl border border-stone-200/90 bg-white flex flex-col justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    title="Ubah foto produk"
                    onClick={() => {
                      setPhotoMenuId(item.id);
                      setPhotoDraftUrl(item.image || '');
                      setModalMode('edit_photo');
                    }}
                    className="relative group w-14 h-14 rounded-xl overflow-hidden border border-stone-200 shrink-0 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-stone-900/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                      <Camera className="w-4 h-4" />
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs text-stone-900 truncate">{item.name}</div>
                    <div className="text-xs text-emerald-800 font-bold mt-0.5 tabular-nums">
                      {formatRupiah(item.price)}
                    </div>
                    {item.variantPrices && (
                      <div className="text-[10px] text-sky-700 font-semibold mt-0.5 tabular-nums">
                        Panas {formatRupiah(item.variantPrices.PANAS ?? item.price)} · Dingin{' '}
                        {formatRupiah(item.variantPrices.DINGIN ?? item.price)}
                      </div>
                    )}
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      HPP {formatRupiah(hpp)} · {totalGram}g · Margin {marginPct}%
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-stone-100">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={100}
                        step={500}
                        value={editingPriceVal}
                        onChange={(e) => setEditingPriceVal(Number(e.target.value))}
                        className={`w-24 px-2 py-1 border rounded-lg text-xs ${
                          editingPriceVal < 100 ? 'border-red-400 bg-red-50/50' : 'border-stone-300'
                        }`}
                      />
                      <button
                        type="button"
                        disabled={editingPriceVal < 100}
                        onClick={() => {
                          onUpdatePrice(item.id, editingPriceVal);
                          setEditingPriceId(null);
                        }}
                        className="px-2.5 py-1 bg-stone-900 text-white rounded-lg text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Simpan
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceId(item.id);
                          setEditingPriceVal(item.price);
                          setEditingHasVariantPrice(Boolean(item.variantPrices));
                          setEditingPriceHot(item.variantPrices?.PANAS ?? item.price);
                          setEditingPriceIce(item.variantPrices?.DINGIN ?? item.price + 2000);
                          setModalMode('edit_price');
                        }}
                        className="text-xs font-medium text-stone-600 hover:text-emerald-800 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" /> Harga
                      </button>
                      {onUpdateMenuRecipe && (
                        <button
                          type="button"
                          onClick={() => openRecipeEditor(item)}
                          className="text-xs font-medium text-sky-700 hover:text-sky-900 inline-flex items-center gap-1"
                        >
                          <BookOpen className="w-3 h-3" /> Resep ({item.recipe.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoMenuId(item.id);
                          setPhotoDraftUrl(item.image || '');
                          setModalMode('edit_photo');
                        }}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1"
                      >
                        <Camera className="w-3 h-3" /> Foto
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleMenu(item.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      item.available
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-stone-100 border-stone-300 text-stone-500'
                    }`}
                  >
                    {item.available ? 'Tersedia' : 'Habis'}
                  </button>
                </div>
              </div>
            );
          })}
          </div>
          )}
        </div>
      )}

      {/* Tab 3: Resep & HPP */}
      {subTab === 'resep' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['Semua', 'Coffee', 'Milk Base', 'Juice', 'Mocktail', 'Tea', 'Dessert', 'Makanan'] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setResepCatFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    resepCatFilter === cat
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-48">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={resepSearch}
                  onChange={(e) => setResepSearch(e.target.value)}
                  placeholder="Cari resep..."
                  className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50 focus:bg-white"
                />
              </div>
              <div className="text-[11px] text-stone-500">
                Basic HPP + POMEC 10% + Flex 5% + Svc 5% + Labour 15% + Cup
              </div>
            </div>
          </div>

          {filteredResepMenus.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Resep tidak ditemukan"
              description="Tidak ada resep yang cocok dengan pencarian atau kategori ini."
            />
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredResepMenus.map((menu) => {
              const {
                hpp,
                totalGram,
                grossProfit,
                marginPct,
                pomec,
                flexibility,
                service,
                labour,
                cupCost,
                fullSellingCost,
                netPortionMarginPct,
                breakdown,
              } = computeMenuGramAndHPP(menu, state.ingredients);
              return (
                <div
                  key={menu.id}
                  className="p-4 rounded-2xl border border-stone-200/90 bg-white space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                    <div>
                      <span className="font-bold text-xs text-stone-900">{menu.name}</span>
                      <span className="ml-2 text-[10px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                        {menu.category}
                      </span>
                      <span className="ml-1.5 text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full">
                        {totalGram}g / porsi
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs tabular-nums">
                      <span className="text-stone-500">Basic HPP {formatRupiah(hpp)}</span>
                      <span className="bg-emerald-50 text-emerald-700 font-semibold px-2 py-0.5 rounded-full text-[11px]">
                        Jual {formatRupiah(menu.price)} ({marginPct}%)
                      </span>
                      {onUpdateMenuRecipe && (
                        <button
                          type="button"
                          onClick={() => openRecipeEditor(menu)}
                          className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-semibold text-[11px] inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" /> Edit Resep
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="bg-stone-50 px-3 py-2 rounded-xl border border-stone-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="text-stone-600">
                      POMEC {formatRupiah(pomec)} · Flex {formatRupiah(flexibility)} · Svc{' '}
                      {formatRupiah(service)} · Labour {formatRupiah(labour)}
                      {cupCost > 0 ? ` · Cup ${formatRupiah(cupCost)}` : ''}
                    </span>
                    <span className="font-bold text-emerald-800">
                      Selling Cost {formatRupiah(fullSellingCost)} (Net Margin {netPortionMarginPct}%) · Laba Kotor{' '}
                      {formatRupiah(grossProfit)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    {breakdown.map((b) => (
                      <div
                        key={b.ingId}
                        className="flex items-center justify-between bg-stone-50 px-3 py-1.5 rounded-xl border border-stone-200/70"
                      >
                        <span className="text-stone-700 truncate pr-2">{b.name}</span>
                        <span className="font-semibold text-stone-900 whitespace-nowrap tabular-nums">
                          {b.gram}
                          {b.unit} · {formatRupiah(b.cost)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* Tab 4: Mutasi Stok */}
      {subTab === 'mutasi' && (
        <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-100">
            <span className="text-xs font-bold text-stone-800">
              Riwayat Mutasi Bahan & Etalase ({state.stockLogs.length} transaksi)
            </span>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Jejak audit setiap stok masuk, keluar/dimasak, dan susut/waste pada bahan baku maupun etalase.
            </p>
          </div>
          <div className="px-5 py-2.5 border-b border-stone-100 bg-stone-50/60 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'IN', label: 'Masuk' },
                { id: 'OUT', label: 'Keluar / Masak' },
                { id: 'WASTE', label: 'Susut / Waste' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMutasiTypeFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  mutasiTypeFilter === f.id
                    ? 'bg-stone-900 text-white'
                    : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                  <th className="py-3 px-4 font-medium">Keterangan</th>
                  <th className="py-3 px-3 font-medium text-center">Tipe</th>
                  <th className="py-3 px-4 font-medium text-right">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(() => {
                  const filteredLogs = state.stockLogs.filter(
                    (log) => mutasiTypeFilter === 'ALL' || log.type === mutasiTypeFilter
                  );
                  if (filteredLogs.length === 0) {
                    return (
                      <tr>
                        <td colSpan={3}>
                          <EmptyState
                            icon={ClipboardCheck}
                            title="Belum ada mutasi"
                            description="Belum ada riwayat mutasi stok untuk filter yang dipilih."
                          />
                        </td>
                      </tr>
                    );
                  }
                  return filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-800">{log.title}</div>
                        <div className="text-[11px] text-stone-400">{log.detail}</div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            log.type === 'IN'
                              ? 'bg-emerald-50 text-emerald-700'
                              : log.type === 'WASTE'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {log.type === 'IN' ? 'Masuk' : log.type === 'WASTE' ? 'Susut' : 'Keluar'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-stone-500">{log.time}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Restock / Opname / Add Menu */}
      {modalMode && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div
            className={`bg-white rounded-2xl w-full overflow-hidden shadow-2xl border border-stone-200 max-h-[90vh] flex flex-col ${
              modalMode === 'add_menu' || modalMode === 'edit_recipe' ? 'max-w-3xl' : 'max-w-md'
            }`}
          >
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">
                {modalMode === 'restock'
                  ? 'Restock Bahan Baku'
                  : modalMode === 'opname'
                  ? 'Stok Opname / Susut Bahan Mentah'
                  : modalMode === 'cook_etalase'
                  ? 'Masak Batch ke Etalase Resto'
                  : modalMode === 'waste_etalase'
                  ? 'Catat Sisa / Waste Etalase Resto'
                  : modalMode === 'edit_photo'
                  ? 'Kelola Foto Produk Menu'
                  : 'Tambah Menu Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalMode === 'restock' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setModalMode(null);
                  setConfirmRestock({
                    ingId: restockIngId,
                    addGram: restockQty,
                    totalCost: restockCost,
                    payMethod: restockMethod,
                    supplierId: restockSupplierId,
                  });
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Bahan Baku</label>
                  <select
                    value={restockIngId}
                    onChange={(e) => setRestockIngId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {state.ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.code} — {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Supplier</label>
                  <select
                    value={restockSupplierId}
                    onChange={(e) => setRestockSupplierId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Jumlah (g/ml)</label>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      value={restockQty}
                      onChange={(e) => setRestockQty(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Total Biaya (Rp)</label>
                    <input
                      type="number"
                      min={1000}
                      step={500}
                      value={restockCost}
                      onChange={(e) => setRestockCost(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Pembayaran</label>
                  <select
                    value={restockMethod}
                    onChange={(e) => setRestockMethod(e.target.value as typeof restockMethod)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="Tunai / Kas">Tunai — Kas Usaha</option>
                    <option value="Tunai (Kas Pribadi / Owner)">Tunai — Kas Pribadi / Kas Owner</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Utang Supplier (Tempo)">Utang Supplier (Tempo)</option>
                  </select>
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                  >
                    Lanjut Konfirmasi
                  </button>
                </div>
              </form>
            )}

            {modalMode === 'opname' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!opnameReason.trim() || opnameLoss <= 0) return;
                  setModalMode(null);
                  setConfirmOpname({ ingId: opnameIngId, lossGram: opnameLoss, reason: opnameReason.trim() });
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Bahan Baku</label>
                  <select
                    value={opnameIngId}
                    onChange={(e) => setOpnameIngId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {state.ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.code} — {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Selisih / Susut (g/ml)</label>
                  <input
                    type="number"
                    min={10}
                    step={10}
                    value={opnameLoss}
                    onChange={(e) => setOpnameLoss(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Alasan Koreksi</label>
                  <input
                    type="text"
                    required
                    value={opnameReason}
                    onChange={(e) => setOpnameReason(e.target.value)}
                    placeholder="Contoh: Susut timbangan akhir shift"
                    className={`w-full px-3 py-2 border rounded-xl ${
                      !opnameReason.trim() ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                    }`}
                  />
                  {!opnameReason.trim() && (
                    <p className="text-[11px] text-red-600 mt-1">Alasan koreksi wajib diisi.</p>
                  )}
                </div>
                <p className="text-[11px] text-stone-500 bg-stone-50 p-2.5 rounded-xl border border-stone-200/80">
                  Nilai persediaan bahan baku akan dikurangi secara permanen sesuai jumlah susut ini.
                </p>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={!opnameReason.trim() || opnameLoss <= 0}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold"
                  >
                    Lanjut Konfirmasi
                  </button>
                </div>
              </form>
            )}

            {modalMode === 'add_menu' && (
              <form onSubmit={handleAddMenu} className="flex flex-col flex-1 min-h-0 text-xs">
                <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-5">
                  {/* Kolom Kiri: Info Menu, Harga & Varian */}
                  <div className="md:col-span-5 space-y-3">
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">Nama Menu</label>
                      <input
                        type="text"
                        required
                        value={menuName}
                        onChange={(e) => setMenuName(e.target.value)}
                        placeholder="Contoh: Kopi Susu Gula Aren"
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">Kategori</label>
                        <select
                          value={menuCat}
                          onChange={(e) => {
                            const nextCat = e.target.value as MenuItem['category'];
                            setMenuCat(nextCat);
                            setMenuRecipeDraft(DEFAULT_RECIPE_BY_CAT[nextCat]);
                          }}
                          className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                        >
                          <option value="Coffee">Coffee</option>
                          <option value="Milk Base">Milk Base</option>
                          <option value="Juice">Juice</option>
                          <option value="Mocktail">Mocktail</option>
                          <option value="Tea">Tea</option>
                          <option value="Dessert">Dessert</option>
                          <option value="Makanan">Makanan</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">Harga Dasar (Rp)</label>
                        <input
                          type="number"
                          required
                          min={1000}
                          step={500}
                          value={menuPrice}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setMenuPrice(val);
                            setMenuPriceHot(val);
                            setMenuPriceIce(val + 2000);
                          }}
                          className="w-full px-3 py-2 border border-stone-300 rounded-xl font-semibold"
                        />
                      </div>
                    </div>

                    {/* Penyesuaian Harga Varian Panas / Dingin */}
                    {['Coffee', 'Milk Base', 'Juice', 'Tea', 'Mocktail'].includes(menuCat) && (
                      <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                        <label className="flex items-center justify-between cursor-pointer">
                          <span className="font-bold text-emerald-900 text-[11px]">
                            Beda Harga Panas / Dingin?
                          </span>
                          <input
                            type="checkbox"
                            checked={menuHasVariantPrice}
                            onChange={(e) => setMenuHasVariantPrice(e.target.checked)}
                            className="w-4 h-4 accent-emerald-700"
                          />
                        </label>
                        {menuHasVariantPrice && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <div>
                              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                                Harga PANAS (Rp)
                              </label>
                              <input
                                type="number"
                                min={1000}
                                step={500}
                                value={menuPriceHot}
                                onChange={(e) => setMenuPriceHot(Number(e.target.value))}
                                className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                                Harga DINGIN (Rp)
                              </label>
                              <input
                                type="number"
                                min={1000}
                                step={500}
                                value={menuPriceIce}
                                onChange={(e) => setMenuPriceIce(Number(e.target.value))}
                                className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">Skema Stok Unit</label>
                      <select
                        value={menuStockMode}
                        onChange={(e) => setMenuStockMode(e.target.value as MenuItem['stockMode'])}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                      >
                        <option value="DIRECT_BOM">Kafe (Racik Langsung per Resep)</option>
                        <option value="ETALASE_BATCH">Resto (Masak ke Etalase Siap Jual)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">Deskripsi</label>
                      <input
                        type="text"
                        value={menuDesc}
                        onChange={(e) => setMenuDesc(e.target.value)}
                        placeholder="Keterangan singkat menu"
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Foto Produk (Opsional)
                      </label>
                      <div className="flex items-center gap-3">
                        {menuImage ? (
                          <img
                            src={menuImage}
                            alt="Preview"
                            className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-stone-100 border border-dashed border-stone-300 flex items-center justify-center text-stone-400 shrink-0">
                            <ImagePlus className="w-5 h-5" />
                          </div>
                        )}
                        <label className="flex-1 cursor-pointer px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold inline-flex items-center justify-center gap-1.5 transition">
                          <Upload className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{menuImageUploading ? 'Mengunggah...' : 'Pilih Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setMenuImageUploading(true);
                              try {
                                const url = await processAndUploadMenuImage(file, `new_${Date.now()}`);
                                setMenuImage(url);
                              } finally {
                                setMenuImageUploading(false);
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Kolom Kanan: Komposisi Resep BOM yang Lega */}
                  <div className="md:col-span-7 flex flex-col justify-between">
                    {renderRecipeEditor(menuRecipeDraft, setMenuRecipeDraft, menuPrice)}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50 flex justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2 rounded-xl border border-stone-300 bg-white text-stone-600 font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                  >
                    Simpan Menu
                  </button>
                </div>
              </form>
            )}

            {modalMode === 'cook_etalase' && (() => {
              const selectedMenu = restoMenus.find((m) => m.id === etalaseMenuId) || restoMenus[0];
              const cookCap = selectedMenu
                ? checkRecipeCapacity(selectedMenu, state.ingredients, cookQty)
                : { ok: false, maxPortions: 0, shortages: [] };
              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!cookCap.ok) return;
                    onCookEtalase(etalaseMenuId, cookQty);
                    setModalMode(null);
                  }}
                  className="p-5 space-y-3 text-xs"
                >
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Menu Resto (Etalase Batch)
                    </label>
                    <select
                      value={etalaseMenuId}
                      onChange={(e) => setEtalaseMenuId(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                    >
                      {restoMenus.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.category})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-stone-700">
                        Jumlah Porsi Dimasak (Masuk Etalase)
                      </label>
                      <button
                        type="button"
                        onClick={() => setCookQty(Math.max(1, cookCap.maxPortions))}
                        className="text-[11px] font-semibold text-emerald-800 hover:underline"
                      >
                        Maks tersedia: {cookCap.maxPortions} porsi
                      </button>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={cookQty}
                      onChange={(e) => setCookQty(Math.max(1, Number(e.target.value)))}
                      className={`w-full px-3 py-2 border rounded-xl ${
                        !cookCap.ok ? 'border-red-400 bg-red-50/40' : 'border-stone-300'
                      }`}
                    />
                  </div>
                  {!cookCap.ok ? (
                    <div className="text-[11px] text-red-700 bg-red-50 p-3 rounded-xl border border-red-200 space-y-1">
                      <div className="font-bold">
                        Bahan baku tidak cukup! Maksimal bisa dimasak: {cookCap.maxPortions} porsi.
                      </div>
                      {cookCap.shortages.map((s) => (
                        <div key={s.ingId}>
                          • {s.code} {s.name}: butuh {Math.round(s.required)}
                          {s.unit}, sisa {Math.round(s.available)}
                          {s.unit} (kurang {Math.round(s.deficit)}
                          {s.unit})
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-500 bg-stone-50 p-2.5 rounded-xl border border-stone-200/80">
                      Bahan baku mentah akan otomatis terpotong dan dipindahkan nilainya ke{' '}
                      <strong>Aset Etalase Resto</strong> (belum menjadi HPP sampai terjual).
                    </p>
                  )}
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={!cookCap.ok}
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold"
                    >
                      {cookCap.ok
                        ? `Proses Masak (${cookQty} Porsi)`
                        : 'Stok Bahan Tidak Cukup'}
                    </button>
                  </div>
                </form>
              );
            })()}

            {modalMode === 'waste_etalase' && (() => {
              const currentEt = (state.etalase || []).find((e) => e.menuId === etalaseMenuId);
              const maxWaste = currentEt ? getEtalaseRemainingQty(currentEt) : 0;
              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (maxWaste <= 0 || !wasteReason.trim()) return;
                    setModalMode(null);
                    setConfirmWaste({
                      menuId: etalaseMenuId,
                      menuName: currentEt?.menuName || '',
                      qty: Math.min(maxWaste, wasteQty),
                      reason: wasteReason.trim(),
                    });
                  }}
                  className="p-5 space-y-3 text-xs"
                >
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Menu Etalase Sisa / Kedaluwarsa
                    </label>
                    <select
                      value={etalaseMenuId}
                      onChange={(e) => setEtalaseMenuId(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                    >
                      {(state.etalase || []).map((et) => (
                        <option key={et.menuId} value={et.menuId}>
                          {et.menuName} (Sisa: {getEtalaseRemainingQty(et)} porsi)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-stone-700">
                        Jumlah Porsi Waste / Kedaluwarsa
                      </label>
                      {maxWaste > 0 && (
                        <button
                          type="button"
                          onClick={() => setWasteQty(maxWaste)}
                          className="text-[11px] font-semibold text-red-700 hover:underline"
                        >
                          Semua Sisa ({maxWaste} porsi)
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, maxWaste)}
                      value={wasteQty}
                      onChange={(e) => setWasteQty(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Alasan / Kondisi</label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {[
                        'Kedaluwarsa / Lewat Masa Simpan Etalase',
                        'Sisa Tidak Terjual Akhir Shift',
                        'Basi / Rusak Penyimpanan',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWasteReason(preset)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
                            wasteReason === preset
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={wasteReason}
                      onChange={(e) => setWasteReason(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                  <p className="text-[11px] text-red-700 bg-red-50 p-2.5 rounded-xl border border-red-200/80">
                    Nilai modal porsi ini akan dihapus dari Aset Etalase dan masuk sebagai{' '}
                    <strong>Beban Waste / Kedaluwarsa</strong> di Laba Rugi (Neraca tetap seimbang).
                  </p>
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={maxWaste <= 0 || !wasteReason.trim()}
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold"
                    >
                      Lanjut Konfirmasi ({Math.min(maxWaste, wasteQty)} Porsi)
                    </button>
                  </div>
                </form>
              );
            })()}
            {modalMode === 'edit_photo' && (() => {
              const targetMenu = state.menus.find((m) => m.id === photoMenuId);
              if (!targetMenu) return null;
              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!photoDraftUrl.trim()) return;
                    onUpdateMenuImage(targetMenu.id, photoDraftUrl.trim());
                    setModalMode(null);
                  }}
                  className="p-5 space-y-4 text-xs"
                >
                  <div className="flex items-center gap-3.5 bg-stone-50 p-3 rounded-2xl border border-stone-200">
                    <img
                      src={photoDraftUrl || targetMenu.image}
                      alt={targetMenu.name}
                      className="w-20 h-20 rounded-xl object-cover border border-stone-200 bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        {targetMenu.category}
                      </div>
                      <div className="font-bold text-sm text-stone-900 truncate">
                        {targetMenu.name}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        Foto otomatis tampil di Katalog Admin, POS, dan Etalase Mobile Pelanggan.
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 mb-1.5">
                      Unggah Foto Baru (JPG / PNG / WebP)
                    </label>
                    <label className="w-full cursor-pointer px-4 py-3 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-800 font-semibold flex items-center justify-center gap-2 transition">
                      <Upload className="w-4 h-4" />
                      <span>
                        {photoUploading ? 'Memproses & mengunggah foto...' : 'Pilih Foto dari Komputer / HP'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setPhotoUploading(true);
                          try {
                            const url = await processAndUploadMenuImage(file, targetMenu.id);
                            setPhotoDraftUrl(url);
                          } finally {
                            setPhotoUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Atau Tautan / Path Gambar
                    </label>
                    <input
                      type="text"
                      value={photoDraftUrl}
                      onChange={(e) => setPhotoDraftUrl(e.target.value)}
                      placeholder="/uploads/... atau https://..."
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={photoUploading || !photoDraftUrl.trim()}
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold"
                    >
                      Simpan Foto
                    </button>
                  </div>
                </form>
              );
            })()}

            {modalMode === 'edit_recipe' && recipeMenuId && (() => {
              const targetMenu = state.menus.find((m) => m.id === recipeMenuId);
              if (!targetMenu) return null;
              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (onUpdateMenuRecipe) {
                      onUpdateMenuRecipe(targetMenu.id, editRecipeDraft);
                    }
                    setModalMode(null);
                  }}
                  className="p-5 space-y-3 text-xs"
                >
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-stone-900">{targetMenu.name}</div>
                      <div className="text-[11px] text-emerald-800">
                        {targetMenu.category} · Harga Jual {formatRupiah(targetMenu.price)}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-800 bg-white px-2 py-1 rounded-lg border border-emerald-200">
                      Auto-Potong Stok
                    </span>
                  </div>

                  {renderRecipeEditor(editRecipeDraft, setEditRecipeDraft, targetMenu.price)}

                  <p className="text-[11px] text-stone-500">
                    Semua bahan di atas (termasuk Air Mineral / Es Batu) otomatis berkurang dari stok setiap kali menu ini terjual di Kasir POS atau Self-Order.
                  </p>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                    >
                      Simpan &amp; Sinkronkan Resep
                    </button>
                  </div>
                </form>
              );
            })()}

            {modalMode === 'edit_price' && editingPriceId && (() => {
              const targetMenu = state.menus.find((m) => m.id === editingPriceId);
              if (!targetMenu) return null;
              const isDrink = ['Coffee', 'Milk Base', 'Juice', 'Tea', 'Mocktail'].includes(
                targetMenu.category
              );
              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editingPriceVal < 100) return;
                    onUpdatePrice(
                      targetMenu.id,
                      editingPriceVal,
                      editingHasVariantPrice
                        ? { PANAS: editingPriceHot, DINGIN: editingPriceIce }
                        : undefined
                    );
                    setEditingPriceId(null);
                    setModalMode(null);
                  }}
                  className="p-5 space-y-4 text-xs"
                >
                  <div>
                    <div className="font-bold text-sm text-stone-900">{targetMenu.name}</div>
                    <div className="text-[11px] text-stone-500">{targetMenu.category}</div>
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Harga Dasar Menu (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={100}
                      step={500}
                      value={editingPriceVal}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setEditingPriceVal(val);
                        if (!editingHasVariantPrice) {
                          setEditingPriceHot(val);
                          setEditingPriceIce(val + 2000);
                        }
                      }}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl font-bold"
                    />
                  </div>
                  {isDrink && (
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="font-bold text-emerald-900 text-[11px]">
                          Beda Harga Panas / Dingin?
                        </span>
                        <input
                          type="checkbox"
                          checked={editingHasVariantPrice}
                          onChange={(e) => setEditingHasVariantPrice(e.target.checked)}
                          className="w-4 h-4 accent-emerald-700"
                        />
                      </label>
                      {editingHasVariantPrice && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                              Harga PANAS (Rp)
                            </label>
                            <input
                              type="number"
                              min={100}
                              step={500}
                              value={editingPriceHot}
                              onChange={(e) => setEditingPriceHot(Number(e.target.value))}
                              className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                              Harga DINGIN (Rp)
                            </label>
                            <input
                              type="number"
                              min={100}
                              step={500}
                              value={editingPriceIce}
                              onChange={(e) => setEditingPriceIce(Number(e.target.value))}
                              className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPriceId(null);
                        setModalMode(null);
                      }}
                      className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                    >
                      Simpan Harga
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRestock !== null}
        tone="default"
        title="Konfirmasi Restock Bahan?"
        description={
          confirmRestock
            ? `Stok "${state.ingredients.find((i) => i.id === confirmRestock.ingId)?.name || ''}" akan bertambah ${formatGram(confirmRestock.addGram)} dengan biaya ${formatRupiah(confirmRestock.totalCost)} (${confirmRestock.payMethod}).`
            : ''
        }
        confirmLabel="Ya, Simpan Stok"
        onCancel={() => setConfirmRestock(null)}
        onConfirm={() => {
          if (confirmRestock) onRestock(confirmRestock);
          setConfirmRestock(null);
        }}
      />

      <ConfirmDialog
        open={confirmOpname !== null}
        tone="danger"
        title="Catat Susut Stok?"
        description={
          confirmOpname
            ? `Stok "${state.ingredients.find((i) => i.id === confirmOpname.ingId)?.name || ''}" akan dikurangi ${formatGram(confirmOpname.lossGram)} dengan alasan "${confirmOpname.reason}". Nilai persediaan di Neraca akan berkurang permanen.`
            : ''
        }
        confirmLabel="Ya, Catat Susut"
        onCancel={() => setConfirmOpname(null)}
        onConfirm={() => {
          if (confirmOpname) onOpnameWaste(confirmOpname);
          setConfirmOpname(null);
        }}
      />

      <ConfirmDialog
        open={confirmWaste !== null}
        tone="danger"
        title="Catat Waste Etalase?"
        description={
          confirmWaste
            ? `${confirmWaste.qty} porsi "${confirmWaste.menuName}" akan dihapus dari Aset Etalase dan dicatat sebagai Beban Waste dengan alasan "${confirmWaste.reason}".`
            : ''
        }
        confirmLabel="Ya, Catat Waste"
        onCancel={() => setConfirmWaste(null)}
        onConfirm={() => {
          if (confirmWaste) onWasteEtalase(confirmWaste.menuId, confirmWaste.qty, confirmWaste.reason);
          setConfirmWaste(null);
        }}
      />
    </div>
  );
}
