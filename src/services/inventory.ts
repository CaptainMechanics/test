import { useEffect, useState } from 'react';
import { DEFAULT_WEIGHT_UNIT } from '../../shared/weight.mjs';
import type { WeightUnit } from '../../shared/weight.mjs';
export type { WeightUnit } from '../../shared/weight.mjs';

export type InventoryDirection = 'increase' | 'decrease';

export type InventoryChangeEntry = {
  quantity?: string | number | null;
  note?: string;
};

export type InventoryChangeFormValues = {
  brand: string;
  type: InventoryDirection;
  unit: WeightUnit;
  entries: InventoryChangeEntry[];
};

export type InventoryBrand = {
  id: string;
  name: string;
  stock: number;
  stockMg: number | null;
  openingStockMg: number | null;
  createdAt: string;
};

export type InventoryRecord = {
  id: string;
  brand: string;
  type: InventoryDirection;
  quantity: number;
  createdAt: string;
  operator: string;
  note: string;
  weightMg: number | null;
  enteredQuantity: string | null;
  enteredUnit: WeightUnit | null;
};

export type InventoryClock = {
  synchronized: boolean;
  status: 'synced' | 'holdover' | 'unavailable';
  timeZone: 'Asia/Shanghai';
  currentTime: string | null;
  currentDate: string | null;
  currentMonth: string | null;
  source: string | null;
  lastSyncedAt: string | null;
  message: string;
};

export type InventoryData = {
  brands: InventoryBrand[];
  records: InventoryRecord[];
  clock: InventoryClock;
  weightSchemaVersion: number;
  openingSchemaVersion: number;
};

type MutationResult = { ok: true; createdAt?: string } | { ok: false; message: string };

const CHANGE_EVENT = 'inventory-management-data-change';
const LEGACY_STORAGE_KEY = 'inventory-management-data-v1';
const MIGRATION_FLAG = 'inventory-management-sqlite-migrated-v1';
const LEGACY_SAMPLE_BRANDS = new Set(['华为', '小米', '苹果', 'OPPO', 'vivo', '荣耀', '联想']);
const API_BASE = process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:4171' : '';

function emptyInventoryData(): InventoryData {
  return {
    brands: [],
    records: [],
    weightSchemaVersion: 1,
    openingSchemaVersion: 1,
    clock: {
      synchronized: false,
      status: 'unavailable',
      timeZone: 'Asia/Shanghai',
      currentTime: null,
      currentDate: null,
      currentMonth: null,
      source: null,
      lastSyncedAt: null,
      message: '正在校准网络时间，请稍候…',
    },
  };
}

function removeLegacySampleData(data: { brands?: any[]; records?: any[] }) {
  const records = (data.records || []).filter((record) => !String(record.id).startsWith('seed-'));
  const brands = (data.brands || [])
    .filter(
      (brand) =>
        !LEGACY_SAMPLE_BRANDS.has(brand.name) ||
        records.some((record) => record.brand === brand.name),
    )
    .map((brand) => {
      const brandRecords = records.filter((record) => record.brand === brand.name);
      if (!LEGACY_SAMPLE_BRANDS.has(brand.name)) {
        return brand;
      }

      const recordedStock = brandRecords.reduce(
        (stock, record) =>
          stock + (record.type === 'increase' ? Number(record.quantity) : -Number(record.quantity)),
        0,
      );
      const firstRealRecord = brandRecords.reduce<string | undefined>(
        (first, record) => (!first || record.createdAt < first ? record.createdAt : first),
        undefined,
      );
      return {
        ...brand,
        stock: Math.max(0, recordedStock),
        createdAt: firstRealRecord ?? brand.createdAt,
      };
    });

  return { brands, records };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new Error('连接不到本地数据服务，请运行 yarn start 或 yarn serve:local。');
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.message || '本地数据操作失败');
  }
  return result as T;
}

async function loadInventoryData(): Promise<InventoryData> {
  const data = await requestJson<InventoryData>('/api/inventory');
  if (!data.clock || data.weightSchemaVersion !== 1 || data.openingSchemaVersion !== 1) {
    throw new Error('本地数据服务版本过旧，请先关闭旧服务，再重新启动程序。');
  }
  if (typeof window === 'undefined') return data;

  try {
    if (window.localStorage.getItem(MIGRATION_FLAG) !== '1') {
      const legacyText = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      const legacy = legacyText
        ? removeLegacySampleData(JSON.parse(legacyText))
        : { brands: [], records: [] };
      if (data.brands.length === 0 && data.records.length === 0) {
        await requestJson('/api/migrate', {
          method: 'POST',
          body: JSON.stringify(legacy),
        });
      }
      window.localStorage.setItem(MIGRATION_FLAG, '1');
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      return await requestJson<InventoryData>('/api/inventory');
    }
  } catch (error) {
    if (error instanceof SyntaxError) {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.localStorage.setItem(MIGRATION_FLAG, '1');
    } else {
      throw error;
    }
  }

  return data;
}

export function useInventoryData() {
  const [data, setData] = useState<InventoryData>(emptyInventoryData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const refresh = async () => {
      const version = ++requestVersion;
      try {
        const nextData = await loadInventoryData();
        if (active && version === requestVersion) {
          setData(nextData);
          setError(undefined);
        }
      } catch (cause) {
        if (active && version === requestVersion) {
          setError(cause instanceof Error ? cause.message : '无法读取本地数据');
        }
      } finally {
        if (active && version === requestVersion) setLoading(false);
      }
    };
    const onChange = () => void refresh();

    void refresh();
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('focus', onChange);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener('focus', onChange);
    };
  }, []);

  return { data, loading, error };
}

async function mutate(path: string, method: string, payload: object): Promise<MutationResult> {
  try {
    const result = await requestJson<{ createdAt?: string }>(path, {
      method,
      body: JSON.stringify(payload),
    });
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return { ok: true, createdAt: result.createdAt };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : '本地数据操作失败',
    };
  }
}

export function addInventoryBrand(
  name: string,
  initialQuantity: string | number = 0,
  unit: WeightUnit = DEFAULT_WEIGHT_UNIT,
): Promise<MutationResult> {
  return mutate('/api/brands', 'POST', { name: name.trim(), initialQuantity, unit });
}

export function deleteInventoryBrand(id: string): Promise<MutationResult> {
  return mutate('/api/brands', 'DELETE', { id });
}

export function updateBrandOpeningStock(
  id: string,
  quantity: string | number,
  unit: WeightUnit,
): Promise<MutationResult> {
  return mutate('/api/brands/opening-stock', 'PATCH', { id, quantity, unit });
}

export function registerInventoryChange(input: {
  brand: string;
  type: InventoryDirection;
  quantity: string | number;
  unit: WeightUnit;
  note?: string;
}): Promise<MutationResult> {
  return mutate('/api/changes', 'POST', input);
}

export function registerInventoryChanges(
  input: InventoryChangeFormValues,
): Promise<MutationResult> {
  return mutate('/api/changes/batch', 'POST', input);
}

export function editInventoryRecord(input: {
  id: string;
  brand: string;
  type: InventoryDirection;
  quantity: string | number;
  unit: WeightUnit;
  note?: string;
}): Promise<MutationResult> {
  return mutate('/api/changes', 'PATCH', input);
}

export function confirmInventoryWeightUnit(
  name: string,
  unit: WeightUnit,
): Promise<MutationResult> {
  return mutate('/api/brands/weight-unit', 'PATCH', { name, unit });
}
