const fs = require('fs');
const zlib = require('zlib');

function readUInt32(buffer, offset) {
  return buffer.readUInt32BE(offset);
}

function bytesPerPixel(colorType, bitDepth) {
  if (bitDepth !== 8) throw new Error(`Unsupported PNG bit depth: ${bitDepth}`);
  switch (colorType) {
    case 0: return 1; // grayscale
    case 2: return 3; // RGB
    case 4: return 2; // grayscale + alpha
    case 6: return 4; // RGBA
    default: throw new Error(`Unsupported PNG color type: ${colorType}`);
  }
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
    throw new Error('Not a PNG file');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < buffer.length) {
    const length = readUInt32(buffer, offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const data = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = readUInt32(data, 0);
      height = readUInt32(data, 4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[10] !== 0 || data[11] !== 0 || data[12] !== 0) {
        throw new Error('Unsupported PNG compression/filter/interlace mode');
      }
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  const bpp = bytesPerPixel(colorType, bitDepth);
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * 4);
  let rawOffset = 0;
  let outOffset = 0;
  let prev = Buffer.alloc(stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[rawOffset++];
    const line = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const value = raw[rawOffset++];
      const left = x >= bpp ? line[x - bpp] : 0;
      const up = prev[x] || 0;
      const upLeft = x >= bpp ? prev[x - bpp] : 0;
      if (filter === 0) line[x] = value;
      else if (filter === 1) line[x] = (value + left) & 255;
      else if (filter === 2) line[x] = (value + up) & 255;
      else if (filter === 3) line[x] = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) line[x] = (value + paethPredictor(left, up, upLeft)) & 255;
      else throw new Error(`Unsupported PNG row filter: ${filter}`);
    }

    for (let x = 0; x < width; x++) {
      const i = x * bpp;
      if (colorType === 0) {
        const g = line[i];
        pixels[outOffset++] = g;
        pixels[outOffset++] = g;
        pixels[outOffset++] = g;
        pixels[outOffset++] = 255;
      } else if (colorType === 2) {
        pixels[outOffset++] = line[i];
        pixels[outOffset++] = line[i + 1];
        pixels[outOffset++] = line[i + 2];
        pixels[outOffset++] = 255;
      } else if (colorType === 4) {
        const g = line[i];
        pixels[outOffset++] = g;
        pixels[outOffset++] = g;
        pixels[outOffset++] = g;
        pixels[outOffset++] = line[i + 1];
      } else if (colorType === 6) {
        pixels[outOffset++] = line[i];
        pixels[outOffset++] = line[i + 1];
        pixels[outOffset++] = line[i + 2];
        pixels[outOffset++] = line[i + 3];
      }
    }
    prev = line;
  }

  return { width, height, pixels };
}

function luminance(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function computeImageQuality(filePath, options = {}) {
  const thresholds = {
    nonBackgroundPixelRatio: options.nonBackgroundPixelRatio ?? 0.01,
    centralVariance: options.centralVariance ?? 20,
    centralNonBackgroundRatio: options.centralNonBackgroundRatio ?? 0.005,
    backgroundTolerance: options.backgroundTolerance ?? 12,
    backgroundRgb: Array.isArray(options.backgroundRgb) ? options.backgroundRgb.slice(0, 3).map(Number) : undefined,
  };
  const { width, height, pixels } = decodePng(filePath);
  const backgroundRgb = thresholds.backgroundRgb;
  const sampleX = Math.floor(width * 0.02);
  const sampleY = Math.floor(height * 0.02);
  const sampleIndex = (sampleY * width + sampleX) * 4;
  const bg = backgroundRgb && backgroundRgb.every(Number.isFinite)
    ? backgroundRgb
    : [pixels[sampleIndex], pixels[sampleIndex + 1], pixels[sampleIndex + 2]];

  let nonBg = 0;
  let centralNonBg = 0;
  let centralCount = 0;
  let centralSum = 0;
  let centralSumSq = 0;
  const x0 = Math.floor(width * 0.25);
  const x1 = Math.ceil(width * 0.75);
  const y0 = Math.floor(height * 0.25);
  const y1 = Math.ceil(height * 0.75);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const a = pixels[i + 3];
      const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      const isNonBg = a > 10 && dist > thresholds.backgroundTolerance;
      if (isNonBg) nonBg += 1;

      if (x >= x0 && x < x1 && y >= y0 && y < y1) {
        centralCount += 1;
        const gray = luminance(r, g, b);
        centralSum += gray;
        centralSumSq += gray * gray;
        if (isNonBg) centralNonBg += 1;
      }
    }
  }

  const nonBackgroundPixelRatio = nonBg / (width * height);
  const centralNonBackgroundRatio = centralCount ? centralNonBg / centralCount : 0;
  const centralMean = centralCount ? centralSum / centralCount : 0;
  const centralVariance = centralCount ? Math.max(0, centralSumSq / centralCount - centralMean * centralMean) : 0;
  const passed =
    nonBackgroundPixelRatio >= thresholds.nonBackgroundPixelRatio &&
    centralVariance >= thresholds.centralVariance &&
    centralNonBackgroundRatio >= thresholds.centralNonBackgroundRatio;

  return {
    passed,
    width,
    height,
    thresholds,
    metrics: {
      nonBackgroundPixelRatio,
      centralVariance,
      centralNonBackgroundRatio,
      backgroundRgb: bg,
    },
  };
}

module.exports = { computeImageQuality, decodePng };
