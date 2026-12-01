export const DEFAULT_WEIGHT_UNIT = 't';

export const WEIGHT_UNITS = [
  { value: 't', label: '吨（t）', symbol: '吨', factor: 1_000_000_000, precision: 9 },
  { value: 'kg', label: 'Kg（公斤）', symbol: 'kg', factor: 1_000_000, precision: 6 },
  { value: 'jin', label: '斤（市斤）', symbol: '斤', factor: 500_000, precision: 6 },
  { value: 'g', label: '克（g）', symbol: 'g', factor: 1_000, precision: 3 },
];

function unitInfo(unit) {
  const info = WEIGHT_UNITS.find((item) => item.value === unit);
  if (!info) throw new Error('请选择吨、公斤、斤或克');
  return info;
}

function powerOfTen(exponent) {
  let result = 1n;
  for (let index = 0; index < exponent; index += 1) result *= 10n;
  return result;
}

export function toMilligrams(value, unit = 'kg') {
  const info = unitInfo(unit);
  const text = String(value ?? '').trim();
  if (!text || text.length > 80) throw new Error('请输入有效重量');
  const match = text.match(/^\+?(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
  if (!match) throw new Error('重量必须是大于或等于 0 的数字');
  const exponent = Number(match[3] || 0);
  if (Math.abs(exponent) > 30) throw new Error('重量超出可记录范围');
  const fraction = match[2] || '';
  const scale = fraction.length - exponent;
  let amount = BigInt(match[1] + fraction) * BigInt(info.factor);
  if (scale > 0) {
    const divisor = powerOfTen(scale);
    if (amount % divisor !== 0n) throw new Error('重量最多精确到 0.001 克，请减少小数位');
    amount /= divisor;
  } else if (scale < 0) {
    amount *= powerOfTen(-scale);
  }
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('重量超出可记录范围');
  return Number(amount);
}

export function milligramsToDecimal(value, unit = 'kg') {
  if ((typeof value !== 'bigint' && !Number.isSafeInteger(value)) || value < 0)
    throw new Error('重量数据无效');
  const factor = BigInt(unitInfo(unit).factor);
  const amount = BigInt(value);
  const whole = amount / factor;
  let remainder = amount % factor;
  if (remainder === 0n) return whole.toString();
  let fraction = '';
  while (remainder > 0n) {
    remainder *= 10n;
    fraction += (remainder / factor).toString();
    remainder %= factor;
  }
  return `${whole}.${fraction}`;
}

export function formatWeight(value, unit = DEFAULT_WEIGHT_UNIT) {
  if (value === null || value === undefined) return '重量单位待确认';
  const text = milligramsToDecimal(value, unit);
  const [whole, fraction] = text.split('.');
  return `${Number(whole).toLocaleString('zh-CN')}${fraction ? `.${fraction}` : ''} ${unitInfo(unit).symbol}`;
}

export function convertWeight(value, from = 'kg', to = 'kg') {
  return milligramsToDecimal(toMilligrams(value, from), to);
}

export function sumMilligrams(values) {
  return values.reduce((sum, value) => sum + BigInt(value ?? 0), 0n);
}
