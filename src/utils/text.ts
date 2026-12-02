import type { SeedSongInput } from '../data/initialCatalog';

/**
 * Strips accents/diacritics and lowercases text for accent- and case-insensitive
 * searching and alphabetical sorting.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function compareAlphabetical(a: string, b: string): number {
  return normalizeText(a).localeCompare(normalizeText(b), 'es', { sensitivity: 'base' });
}

/**
 * Deterministic Firestore-safe document ID encoding for email addresses.
 * Must stay 100% synchronized with `myEmailKey()` in firestore.rules.
 */
export function encodeEmailKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, '_AT_')
    .replace(/\./g, '_DOT_')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function normalizeLanguage(raw: string): string {
  const norm = normalizeText(raw);
  if (norm === 'espanol' || norm === 'spanish' || norm === 'es') return 'Español';
  if (norm === 'ingles' || norm === 'english' || norm === 'en') return 'Inglés';
  if (norm === 'italiano') return 'Italiano';
  if (norm === 'portugues') return 'Portugués';
  const trimmed = raw.trim();
  if (!trimmed) return 'Español';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

export function inferGenre(artist: string, language: string): string {
  const a = normalizeText(artist);
  if (
    a.includes('metallica') ||
    a.includes('rata blanca') ||
    a.includes('kraken') ||
    a.includes('angeles del infierno')
  ) {
    return 'Heavy Metal';
  }
  if (a.includes('heroes del silencio') || a.includes('kronos') || a.includes('bon jovi')) {
    return 'Hard Rock';
  }
  if (a.includes('weeknd')) return 'Synth-Pop';
  if (a.includes('la mosca')) return 'Ska / Rock';
  if (a.includes('the cure') || a.includes('la union') || a.includes('prisioneros')) {
    return 'New Wave / Post-Punk';
  }
  if (
    a.includes('radiohead') ||
    a.includes('green day') ||
    a.includes('audioslave') ||
    a.includes('cranberries') ||
    a.includes('hoobastank') ||
    a.includes('zoe') ||
    a.includes('rem')
  ) {
    return 'Rock Alternativo';
  }
  if (a.includes('aerosmith') || a.includes('rolling stones') || a.includes('guns')) {
    return 'Rock Clásico';
  }
  if (
    a.includes('mana') ||
    a.includes('vilma palma') ||
    a.includes('hombres g') ||
    a.includes('jarabe de palo') ||
    a.includes('elefante') ||
    a.includes('duncan dhu') ||
    a.includes('sting')
  ) {
    return 'Pop Rock';
  }
  if (a.includes('grignani') || a.includes('battisti')) return 'Balada Pop';
  return normalizeText(language) === 'ingles' ? 'Rock Clásico' : 'Rock en Español';
}

/**
 * Parses a Markdown song list (supports standard Markdown tables AND pipe/dash bullet lists).
 * Examples:
 *   | Canción | Artista | Idioma | Género |
 *   | AFUERA | CAIFANES | Español | Rock en Español |
 *   or:
 *   - AFUERA | CAIFANES | Español | Rock en Español
 */
export function parseSongsMarkdown(mdText: string): Omit<SeedSongInput, 'id'>[] {
  const lines = mdText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const parsed: Omit<SeedSongInput, 'id'>[] = [];

  for (const line of lines) {
    // Skip markdown headings and table separator rows like |---|---|---|
    if (line.startsWith('#') || /^\|?[\s:\-|]+\|?$/.test(line)) {
      continue;
    }

    let cols: string[] = [];

    if (line.includes('|')) {
      // Markdown table row or pipe-separated list item
      const cleaned = line
        .replace(/^[-*+]\s+/, '')
        .replace(/^\d+\.\s+/, '')
        .replace(/^\|/, '')
        .replace(/\|$/, '');
      cols = cleaned.split('|').map((c) => c.replace(/\*\*/g, '').trim());
    } else if (/^([-*+]|\d+\.)\s+/.test(line)) {
      // Bullet or numbered list with comma or " - " separators
      const cleaned = line
        .replace(/^[-*+]\s+/, '')
        .replace(/^\d+\.\s+/, '')
        .replace(/\*\*/g, '')
        .trim();
      if (cleaned.includes(',')) {
        cols = splitCsvLine(cleaned).map((c) => c.trim());
      } else if (cleaned.includes(' - ')) {
        cols = cleaned.split(' - ').map((c) => c.trim());
      }
    }

    if (cols.length < 2) continue;

    // Detect header rows
    const joinedNorm = normalizeText(cols.join(' '));
    if (
      joinedNorm.includes('canciones') ||
      joinedNorm.includes('banda / artista') ||
      ((joinedNorm.includes('titulo') || joinedNorm.includes('cancion')) &&
        joinedNorm.includes('artista'))
    ) {
      continue;
    }

    // Handle leading numeric index column (e.g. | 1 | AFUERA | CAIFANES | ESPAÑOL |)
    let offset = 0;
    if (/^\d+$/.test(cols[0]) || cols[0] === '') {
      offset = 1;
    }

    const title = (cols[offset] || '').trim().slice(0, 140);
    const artist = (cols[offset + 1] || '').trim().slice(0, 120);
    const rawLang = (cols[offset + 2] || 'Español').trim();
    const rawGenre = (cols[offset + 3] || '').trim();

    if (!title || !artist) continue;

    const language = normalizeLanguage(rawLang);
    const genre = rawGenre ? rawGenre.slice(0, 50) : inferGenre(artist, language);

    parsed.push({
      title: title.toUpperCase(),
      artist: artist.toUpperCase(),
      language,
      genre,
    });
  }

  return parsed;
}

/**
 * Automatically detects whether an uploaded file is Markdown or CSV and parses songs.
 */
export function parseSongsFile(content: string, fileName: string): Omit<SeedSongInput, 'id'>[] {
  const lower = fileName.toLowerCase();
  const looksLikeMarkdown =
    lower.endsWith('.md') ||
    lower.endsWith('.markdown') ||
    content.includes('|---') ||
    content.includes('| ---') ||
    /^\s*\|.+\|.+\|/m.test(content);

  if (looksLikeMarkdown) {
    const mdRows = parseSongsMarkdown(content);
    if (mdRows.length > 0) return mdRows;
  }

  const csvRows = parseSongsCsv(content);
  if (csvRows.length > 0) return csvRows;

  return parseSongsMarkdown(content);
}

/**
 * Parses a comma-separated CSV file (flexible header detection, handles accents/quotes).
 */
export function parseSongsCsv(csvText: string): Omit<SeedSongInput, 'id'>[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[,;]+$/.test(l));

  const parsed: Omit<SeedSongInput, 'id'>[] = [];
  for (const line of lines) {
    const delimiter = !line.includes(',') && line.includes(';') ? ';' : ',';
    const cols = splitCsvLine(line, delimiter).map((c) => c.trim());
    if (cols.length < 2) continue;

    // Detect header rows
    const joinedNorm = normalizeText(cols.join(' '));
    if (
      joinedNorm.includes('canciones') ||
      joinedNorm.includes('banda / artista') ||
      ((joinedNorm.includes('titulo') || joinedNorm.includes('cancion')) &&
        joinedNorm.includes('artista'))
    ) {
      continue;
    }

    // Handle leading index column (e.g., "1,A UN MINUTO DE TI,MIKEL ERENTXUN,ESPAÑOL")
    let offset = 0;
    if (/^\d+$/.test(cols[0]) || cols[0] === '') {
      offset = 1;
    }

    const title = (cols[offset] || '').trim().slice(0, 140);
    const artist = (cols[offset + 1] || '').trim().slice(0, 120);
    const rawLang = (cols[offset + 2] || 'Español').trim();
    const rawGenre = (cols[offset + 3] || '').trim();

    if (!title || !artist) continue;

    const language = normalizeLanguage(rawLang);
    const genre = rawGenre ? rawGenre.slice(0, 50) : inferGenre(artist, language);

    parsed.push({
      title: title.toUpperCase(),
      artist: artist.toUpperCase(),
      language,
      genre,
    });
  }

  return parsed;
}

function splitCsvLine(line: string, delimiter = ','): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/**
 * Compresses an uploaded image file client-side via canvas to fit comfortably
 * within Firestore document size bounds while remaining crisp on mobile & desktop.
 */
export async function compressImageToDataUrl(
  file: File,
  options: { maxWidth: number; maxHeight: number; quality: number; maxChars: number; preserveAlpha?: boolean }
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
    el.src = dataUrl;
  });

  let { width, height } = img;
  const ratio = Math.min(options.maxWidth / width, options.maxHeight / height, 1);
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Error al procesar la imagen.');
  ctx.drawImage(img, 0, 0, width, height);

  const mime = options.preserveAlpha ? 'image/webp' : 'image/jpeg';
  let quality = options.quality;
  let output = canvas.toDataURL(mime, quality);

  while (output.length > options.maxChars && quality > 0.3) {
    quality -= 0.1;
    output = canvas.toDataURL(mime, quality);
  }

  if (output.length > options.maxChars) {
    throw new Error('La imagen es demasiado grande incluso comprimida. Intenta con una imagen más liviana.');
  }

  return output;
}

export function formatRelativeTime(date?: Date | null): string {
  if (!date) return 'Ahora';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return 'Hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}
