export interface ThemePalette {
  themeAccent: string;
  themeBg: string;
  themeSurface: string;
}

export interface PaletteRecommendation extends ThemePalette {
  id: string;
  name: string;
  description: string;
  sourceLabel: string;
}

export interface ImagePaletteAnalysis {
  extractedSwatches: string[];
  recommendations: PaletteRecommendation[];
}

export const DEFAULT_THEME_PALETTE: ThemePalette = {
  themeAccent: '#E5C92A',
  themeBg: '#0A0A0C',
  themeSurface: '#141418',
};

const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(value: string | undefined | null): value is string {
  return typeof value === 'string' && HEX_REGEX.test(value.trim());
}

export function normalizeHex(value: string | undefined | null, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim().toUpperCase();
  return HEX_REGEX.test(trimmed) ? trimmed : fallback;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export function hexToRgb(hex: string): RGB {
  const clean = normalizeHex(hex, '#0A0A0C').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToRgbString(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
}

function rgbToHex({ r, g, b }: RGB): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      default:
        h = ((rn - gn) / d + 4) * 60;
        break;
    }
  }

  return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hn < 60) {
    r1 = c;
    g1 = x;
  } else if (hn < 120) {
    r1 = x;
    g1 = c;
  } else if (hn < 180) {
    g1 = c;
    b1 = x;
  } else if (hn < 240) {
    g1 = x;
    b1 = c;
  } else if (hn < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function relativeLuminance({ r, g, b }: RGB): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexToRgb(hexA));
  const lumB = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks stark dark or stark light button ink so text over any accent color stays WCAG legible.
 */
export function getContrastInk(accentHex: string): string {
  const darkInk = '#0A0A0C';
  const lightInk = '#FFFFFF';
  return getContrastRatio(accentHex, darkInk) >= getContrastRatio(accentHex, lightInk)
    ? darkInk
    : lightInk;
}

/**
 * Derives a smooth hover variant for any accent color.
 */
export function deriveHoverColor(accentHex: string): string {
  const hsl = rgbToHsl(hexToRgb(accentHex));
  const nextL = hsl.l >= 72 ? Math.max(52, hsl.l - 9) : Math.min(84, hsl.l + 8);
  return rgbToHex(hslToRgb({ h: hsl.h, s: Math.min(100, hsl.s + 4), l: nextL }));
}

/**
 * Ensures an extracted accent color pops cleanly against dark stage surfaces (WCAG >= 4.5:1).
 */
function calibrateStageAccent(hex: string, bgHex: string): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  let s = hsl.s < 25 ? Math.max(hsl.s, 18) : Math.min(92, Math.max(58, hsl.s));
  let l = Math.max(50, Math.min(72, hsl.l));

  let candidate = rgbToHex(hslToRgb({ h: hsl.h, s, l }));
  let guard = 0;
  while (getContrastRatio(candidate, bgHex) < 4.8 && l < 84 && guard < 12) {
    l += 3;
    candidate = rgbToHex(hslToRgb({ h: hsl.h, s, l }));
    guard++;
  }
  return candidate;
}

/**
 * Builds a rich, dark tinted background & elevated surface anchored to a given hue.
 */
function buildDarkStagePair(hue: number, saturationTint: number): { bg: string; surface: string } {
  const bg = rgbToHex(hslToRgb({ h: hue, s: saturationTint, l: 5 }));
  const surface = rgbToHex(hslToRgb({ h: hue, s: Math.min(34, saturationTint + 6), l: 10 }));
  return { bg, surface };
}

function colorDistance(a: RGB, b: RGB): number {
  return Math.sqrt(
    Math.pow(a.r - b.r, 2) + Math.pow(a.g - b.g, 2) + Math.pow(a.b - b.b, 2)
  );
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer la imagen para extraer colores.'));
    img.src = src;
  });
}

interface ColorCluster {
  rgb: RGB;
  hsl: HSL;
  hex: string;
  weight: number;
  vibrancyScore: number;
}

/**
 * Extracts visually distinct dominant & vibrant color clusters from one or more images on Canvas.
 */
async function extractClustersFromSources(sources: string[]): Promise<ColorCluster[]> {
  const validSources = sources.map((s) => s.trim()).filter(Boolean);
  if (validSources.length === 0) return [];

  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();

  for (const src of validSources) {
    const img = await loadImageElement(src);
    const canvas = document.createElement('canvas');
    const maxDim = 96;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 96) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 96) * scale));

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;

    ctx.drawImage(img, 0, 0, width, height);
    let data: Uint8ClampedArray;
    try {
      data = ctx.getImageData(0, 0, width, height).data;
    } catch {
      throw new Error(
        'Esta imagen externa bloquea la lectura de píxeles (CORS). Súbela desde tu dispositivo para extraer su paleta.'
      );
    }

    // Quantize pixels into 5-bit color buckets (step 16) while skipping transparent pixels
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha < 140) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count += 1;
      } else {
        buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
      }
    }
  }

  const rawClusters: ColorCluster[] = [];
  buckets.forEach((bucket) => {
    const rgb: RGB = {
      r: Math.round(bucket.rSum / bucket.count),
      g: Math.round(bucket.gSum / bucket.count),
      b: Math.round(bucket.bSum / bucket.count),
    };
    const hsl = rgbToHsl(rgb);
    const hex = rgbToHex(rgb);

    // Favor vibrant mid-lightness colors for accents while keeping dominant tones available
    const lightnessFactor = 1 - Math.abs(hsl.l - 54) / 56;
    const saturationFactor = hsl.s / 100;
    const vibrancyScore =
      Math.log2(bucket.count + 1) * (0.35 + saturationFactor * 1.45) * Math.max(0.2, lightnessFactor);

    rawClusters.push({
      rgb,
      hsl,
      hex,
      weight: bucket.count,
      vibrancyScore,
    });
  });

  // Sort by vibrancy score & deduplicate similar hues/colors
  rawClusters.sort((a, b) => b.vibrancyScore - a.vibrancyScore);

  const distinct: ColorCluster[] = [];
  for (const cluster of rawClusters) {
    const tooClose = distinct.some((c) => colorDistance(c.rgb, cluster.rgb) < 42);
    if (!tooClose) {
      distinct.push(cluster);
    }
    if (distinct.length >= 10) break;
  }

  return distinct;
}

/**
 * Analyzes an image (or logo + background together) and returns raw swatches + 3 curated dark-stage palettes.
 */
export async function analyzeImageColors(
  sources: string[],
  sourceLabel: string
): Promise<ImagePaletteAnalysis> {
  const clusters = await extractClustersFromSources(sources);

  if (clusters.length === 0) {
    return {
      extractedSwatches: [DEFAULT_THEME_PALETTE.themeAccent],
      recommendations: [
        {
          id: 'default-dml',
          name: 'Clásica DML',
          description: 'Paleta original dorada sobre negro obsidiana.',
          sourceLabel,
          ...DEFAULT_THEME_PALETTE,
        },
      ],
    };
  }

  // Pick chromatic accents (saturation >= 22%, not near-black or near-white)
  const vibrantCandidates = clusters.filter(
    (c) => c.hsl.s >= 22 && c.hsl.l >= 18 && c.hsl.l <= 85
  );
  const darkAnchorCandidates = [...clusters]
    .filter((c) => c.hsl.l <= 45)
    .sort((a, b) => b.weight - a.weight);

  const primaryCluster = vibrantCandidates[0] || clusters[0];
  const secondaryCluster =
    vibrantCandidates.find(
      (c) =>
        Math.abs(c.hsl.h - primaryCluster.hsl.h) >= 28 &&
        Math.abs(c.hsl.h - primaryCluster.hsl.h) <= 332
    ) ||
    vibrantCandidates[1] ||
    clusters[1] ||
    primaryCluster;

  const darkAnchorHue = (darkAnchorCandidates[0] || primaryCluster).hsl.h;

  // Recommendation 1: Vibrante (Escenario) — boldest accent from image + deep matching tint
  const rec1Stage = buildDarkStagePair(darkAnchorHue, 24);
  const rec1Accent = calibrateStageAccent(primaryCluster.hex, rec1Stage.bg);

  // Recommendation 2: Equilibrada (Elegante) — secondary accent (or complementary shift) + subtle obsidian tint
  const secondaryBaseHex =
    secondaryCluster.hex === primaryCluster.hex
      ? rgbToHex(
          hslToRgb({
            h: (primaryCluster.hsl.h + 36) % 360,
            s: Math.max(58, primaryCluster.hsl.s),
            l: 60,
          })
        )
      : secondaryCluster.hex;
  const rec2Stage = buildDarkStagePair(secondaryCluster.hsl.h, 16);
  const rec2Accent = calibrateStageAccent(secondaryBaseHex, rec2Stage.bg);

  // Recommendation 3: Alto Contraste — pure deep obsidian + crisp luminous primary hue
  const rec3Bg = '#09090B';
  const rec3Surface = '#131317';
  const rec3Accent = calibrateStageAccent(
    rgbToHex(
      hslToRgb({
        h: primaryCluster.hsl.h,
        s: Math.min(96, Math.max(72, primaryCluster.hsl.s + 12)),
        l: 62,
      })
    ),
    rec3Bg
  );

  // Visible raw swatches (up to 6 distinct colors from the image)
  const swatches = Array.from(
    new Set(
      [...vibrantCandidates, ...clusters]
        .slice(0, 6)
        .map((c) => c.hex)
    )
  ).slice(0, 6);

  return {
    extractedSwatches: swatches,
    recommendations: [
      {
        id: 'vibrant-stage',
        name: 'Escenario Vibrante',
        description: 'Toma el color dominante más vivo y tiñe el fondo oscuro en armonía.',
        sourceLabel,
        themeAccent: rec1Accent,
        themeBg: rec1Stage.bg,
        themeSurface: rec1Stage.surface,
      },
      {
        id: 'balanced-accent',
        name: 'Armonía Secundaria',
        description: 'Resalta un tono complementario de la imagen con paneles elegantes.',
        sourceLabel,
        themeAccent: rec2Accent,
        themeBg: rec2Stage.bg,
        themeSurface: rec2Stage.surface,
      },
      {
        id: 'high-contrast',
        name: 'Alto Contraste',
        description: 'Negro profundo neutro con acento luminoso ideal para bares oscuros.',
        sourceLabel,
        themeAccent: rec3Accent,
        themeBg: rec3Bg,
        themeSurface: rec3Surface,
      },
    ],
  };
}

/**
 * Applies the active theme palette to root CSS custom properties and mobile browser theme-color meta.
 */
export function applyThemeToDocument(palette: ThemePalette): void {
  if (typeof document === 'undefined') return;
  const accent = normalizeHex(palette.themeAccent, DEFAULT_THEME_PALETTE.themeAccent);
  const bg = normalizeHex(palette.themeBg, DEFAULT_THEME_PALETTE.themeBg);
  const surface = normalizeHex(palette.themeSurface, DEFAULT_THEME_PALETTE.themeSurface);
  const accentHover = deriveHoverColor(accent);
  const accentInk = getContrastInk(accent);

  const root = document.documentElement;
  root.style.setProperty('--theme-accent', accent);
  root.style.setProperty('--theme-accent-hover', accentHover);
  root.style.setProperty('--theme-accent-ink', accentInk);
  root.style.setProperty('--theme-bg', bg);
  root.style.setProperty('--theme-surface', surface);
  root.style.setProperty('--theme-bg-rgb', hexToRgbString(bg));

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', bg);
  }
}

export const SETTINGS_CACHE_KEY = 'kraoke_dml_cached_settings_v1';

export interface CachedAppSettingsPayload {
  appName: string;
  subtitle: string;
  logoUrl: string;
  backgroundUrl: string;
  overlayOpacity: number;
  songsPerBlock: number;
  enabledBlocks: number;
  sessionId: string;
  themeAccent: string;
  themeBg: string;
  themeSurface: string;
  // Precomputed for instant zero-JS-math application inside index.html <head>
  themeAccentHover: string;
  themeAccentInk: string;
  themeBgRgb: string;
}

export function readCachedSettings(): CachedAppSettingsPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAppSettingsPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    const themeAccent = normalizeHex(parsed.themeAccent, DEFAULT_THEME_PALETTE.themeAccent);
    const themeBg = normalizeHex(parsed.themeBg, DEFAULT_THEME_PALETTE.themeBg);
    const themeSurface = normalizeHex(parsed.themeSurface, DEFAULT_THEME_PALETTE.themeSurface);
    return {
      appName: typeof parsed.appName === 'string' && parsed.appName.trim() ? parsed.appName : '',
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : '',
      logoUrl: typeof parsed.logoUrl === 'string' ? parsed.logoUrl : '',
      backgroundUrl: typeof parsed.backgroundUrl === 'string' ? parsed.backgroundUrl : '',
      overlayOpacity: typeof parsed.overlayOpacity === 'number' ? parsed.overlayOpacity : 0.82,
      songsPerBlock: typeof parsed.songsPerBlock === 'number' ? parsed.songsPerBlock : 10,
      enabledBlocks: typeof parsed.enabledBlocks === 'number' ? parsed.enabledBlocks : 2,
      sessionId: typeof parsed.sessionId === 'string' && parsed.sessionId ? parsed.sessionId : 'jornada_1',
      themeAccent,
      themeBg,
      themeSurface,
      themeAccentHover: deriveHoverColor(themeAccent),
      themeAccentInk: getContrastInk(themeAccent),
      themeBgRgb: hexToRgbString(themeBg),
    };
  } catch {
    return null;
  }
}

export function writeCachedSettings(
  settings: Omit<CachedAppSettingsPayload, 'themeAccentHover' | 'themeAccentInk' | 'themeBgRgb'>
): void {
  if (typeof window === 'undefined') return;
  const themeAccent = normalizeHex(settings.themeAccent, DEFAULT_THEME_PALETTE.themeAccent);
  const themeBg = normalizeHex(settings.themeBg, DEFAULT_THEME_PALETTE.themeBg);
  const themeSurface = normalizeHex(settings.themeSurface, DEFAULT_THEME_PALETTE.themeSurface);

  const payload: CachedAppSettingsPayload = {
    ...settings,
    themeAccent,
    themeBg,
    themeSurface,
    themeAccentHover: deriveHoverColor(themeAccent),
    themeAccentInk: getContrastInk(themeAccent),
    themeBgRgb: hexToRgbString(themeBg),
  };

  try {
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // If large base64 background exceeds storage quota, cache branding & colors without heavy background image
    try {
      window.localStorage.setItem(
        SETTINGS_CACHE_KEY,
        JSON.stringify({ ...payload, backgroundUrl: '' })
      );
    } catch {
      // Ignore storage failures in private browsing
    }
  }
}

