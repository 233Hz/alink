import { describe, expect, it } from 'vitest';
import {
  generateIdenticonSvg,
  getGeneratedIconDataUrl,
  hashString,
  hashStringToBytes,
} from './iconGenerator';

describe('hashStringToBytes', () => {
  it('固定返回 16 个 0-255 的字节', () => {
    const bytes = hashStringToBytes('ALink 测试');
    expect(bytes).toHaveLength(16);
    expect(bytes.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)).toBe(true);
  });

  it('相同输入得到相同结果，不同输入不冲突', () => {
    expect(hashStringToBytes('vue')).toEqual(hashStringToBytes('vue'));
    expect(hashStringToBytes('vue')).not.toEqual(hashStringToBytes('react'));
  });

  it('空输入走默认 seed 而不是崩溃', () => {
    expect(hashStringToBytes('')).toHaveLength(16);
  });
});

describe('hashString', () => {
  it('返回无符号 32 位整数', () => {
    const value = hashString('example');
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(0xffffffff);
  });
});

describe('generateIdenticonSvg', () => {
  it('生成合法的 7x7 SVG，并启用 crispEdges', () => {
    const svg = generateIdenticonSvg('https://github.com');
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7 7"')).toBe(true);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('<rect width="7" height="7" fill="#ffffff"/>');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('同一 seed 结果稳定（保证刷新后图标不变）', () => {
    expect(generateIdenticonSvg('stable-seed')).toBe(generateIdenticonSvg('stable-seed'));
  });

  it('稀疏图案会补足最少像素块，避免出现空白图标', () => {
    const svg = generateIdenticonSvg('sparse');
    const filled = svg.match(/<rect x="\d" y="\d"/g) ?? [];
    expect(filled.length).toBeGreaterThan(0);
  });
});

describe('getGeneratedIconDataUrl', () => {
  it('输出可用于 img src 的 data URL', () => {
    expect(getGeneratedIconDataUrl('seed')).toMatch(/^data:image\/svg\+xml;utf8,/);
  });
});
