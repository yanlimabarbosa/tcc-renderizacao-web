import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outputDirs = [
  "apps/csr-next/public/assets/news",
  "apps/ssr-next/public/assets/news",
  "apps/ssg-next/public/assets/news"
].map((dir) => join(root, dir));

const assets = [
  ["servicos-essenciais.png", "public", 0],
  ["testes-rede.png", "network", 1],
  ["educacao-digital.png", "education", 2],
  ["comercio-local.png", "commerce", 3],
  ["interatividade.png", "metrics", 4],
  ["layout-estavel.png", "layout", 5],
  ["atendimento-digital.png", "public", 6],
  ["dados-acesso.png", "metrics", 7],
  ["experimento-software.png", "network", 8],
  ["busca-portais.png", "metrics", 9],
  ["midias-responsivas.png", "layout", 10],
  ["coleta-metricas.png", "network", 11]
];

const palettes = {
  public: ["#efede4", "#161512", "#ff4a35", "#c9ff2f", "#31566b"],
  network: ["#151a1d", "#efede4", "#1cb5a5", "#c9ff2f", "#ff4a35"],
  education: ["#f4efe2", "#161512", "#31566b", "#d99b23", "#1cb5a5"],
  commerce: ["#f1eee5", "#161512", "#ff4a35", "#d99b23", "#31566b"],
  metrics: ["#111313", "#efede4", "#c9ff2f", "#1cb5a5", "#ff4a35"],
  layout: ["#f6f2e8", "#161512", "#31566b", "#c9ff2f", "#ff4a35"]
};

const width = 1280;
const height = 720;

function hexToRgb(hex) {
  const normalized = hex.replace("#", "");
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16)
  ];
}

function makeCrcTable() {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
}

const crcTable = makeCrcTable();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function writePng(pixels) {
  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const scanlines = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1);
    scanlines[rowStart] = 0;
    pixels.copy(scanlines, rowStart + 1, y * width * 3, (y + 1) * width * 3);
  }

  return Buffer.concat([
    header,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(scanlines, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function drawPixel(buffer, x, y, color) {
  if (x < 0 || y < 0 || x >= width || y >= height) {
    return;
  }
  const offset = (Math.floor(y) * width + Math.floor(x)) * 3;
  buffer[offset] = color[0];
  buffer[offset + 1] = color[1];
  buffer[offset + 2] = color[2];
}

function rect(buffer, x, y, w, h, color) {
  for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy += 1) {
    for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx += 1) {
      drawPixel(buffer, xx, yy, color);
    }
  }
}

function strokeRect(buffer, x, y, w, h, color, size = 5) {
  rect(buffer, x, y, w, size, color);
  rect(buffer, x, y + h - size, w, size, color);
  rect(buffer, x, y, size, h, color);
  rect(buffer, x + w - size, y, size, h, color);
}

function line(buffer, x0, y0, x1, y1, color, size = 3) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    rect(buffer, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, color);
  }
}

function circle(buffer, cx, cy, radius, color) {
  const radiusSquared = radius * radius;
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= radiusSquared) {
        drawPixel(buffer, x, y, color);
      }
    }
  }
}

function fillBackground(buffer, colors, variant) {
  const bg = hexToRgb(colors[0]);
  const alt = hexToRgb(colors[2]);
  const dark = hexToRgb(colors[1]);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      const diagonal = Math.floor((x + y + variant * 31) / 46) % 2;
      const grit = (x * 17 + y * 29 + variant * 53) % 47 === 0 ? 18 : 0;
      buffer[offset] = Math.max(0, Math.min(255, bg[0] - diagonal * 8 + grit));
      buffer[offset + 1] = Math.max(0, Math.min(255, bg[1] - diagonal * 8 + grit));
      buffer[offset + 2] = Math.max(0, Math.min(255, bg[2] - diagonal * 8 + grit));
    }
  }

  for (let x = -height; x < width; x += 95) {
    line(buffer, x, height, x + height, 0, alt, 2);
  }

  rect(buffer, 0, 0, width, 26, dark);
  rect(buffer, 0, height - 26, width, 26, dark);
}

function drawPhone(buffer, colors, x, y, accentIndex = 2) {
  const ink = hexToRgb(colors[1]);
  const paper = hexToRgb(colors[0]);
  const accent = hexToRgb(colors[accentIndex]);
  strokeRect(buffer, x, y, 260, 430, ink, 10);
  rect(buffer, x + 18, y + 42, 224, 314, paper);
  rect(buffer, x + 42, y + 76, 130, 18, accent);
  rect(buffer, x + 42, y + 118, 170, 12, ink);
  rect(buffer, x + 42, y + 151, 115, 12, ink);
  rect(buffer, x + 42, y + 220, 174, 80, accent);
  circle(buffer, x + 130, y + 388, 18, ink);
}

function drawChart(buffer, colors, x, y, w, h) {
  const ink = hexToRgb(colors[1]);
  const accent = hexToRgb(colors[2]);
  const cyan = hexToRgb(colors[3]);
  strokeRect(buffer, x, y, w, h, ink, 5);
  for (let i = 0; i < 6; i += 1) {
    const barHeight = 52 + ((i * 41 + w) % 170);
    rect(buffer, x + 42 + i * 72, y + h - barHeight - 34, 36, barHeight, i % 2 ? cyan : accent);
  }
  line(buffer, x + 38, y + h - 64, x + 148, y + 122, ink, 5);
  line(buffer, x + 148, y + 122, x + 270, y + 190, ink, 5);
  line(buffer, x + 270, y + 190, x + 410, y + 84, ink, 5);
}

function drawGrid(buffer, colors, x, y, w, h) {
  const ink = hexToRgb(colors[1]);
  const accent = hexToRgb(colors[2]);
  const cyan = hexToRgb(colors[3]);
  strokeRect(buffer, x, y, w, h, ink, 5);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const color = (row + col) % 3 === 0 ? accent : (row + col) % 3 === 1 ? cyan : ink;
      rect(buffer, x + 30 + col * 88, y + 30 + row * 70, 55, 42, color);
    }
  }
}

function drawSignal(buffer, colors, x, y) {
  const ink = hexToRgb(colors[1]);
  const accent = hexToRgb(colors[2]);
  rect(buffer, x, y + 230, 34, 130, ink);
  line(buffer, x + 17, y + 230, x - 82, y + 42, ink, 5);
  line(buffer, x + 17, y + 230, x + 118, y + 42, ink, 5);
  circle(buffer, x + 17, y + 34, 16, accent);
  for (let i = 0; i < 4; i += 1) {
    line(buffer, x + 17, y + 34, x - 150 - i * 44, y + 20 + i * 52, accent, 4);
    line(buffer, x + 17, y + 34, x + 150 + i * 44, y + 20 + i * 52, accent, 4);
  }
}

function renderAsset(theme, variant) {
  const colors = palettes[theme];
  const buffer = Buffer.alloc(width * height * 3);
  fillBackground(buffer, colors, variant);

  const ink = hexToRgb(colors[1]);
  const accent = hexToRgb(colors[2]);
  const cyan = hexToRgb(colors[3]);
  const hot = hexToRgb(colors[4]);

  rect(buffer, 78, 74, 360, 22, accent);
  rect(buffer, 78, 112, 260, 14, ink);
  rect(buffer, 78, 144, 210, 14, ink);
  rect(buffer, 1040, 72, 112, 112, hot);
  strokeRect(buffer, 1024, 56, 144, 144, ink, 5);

  if (theme === "public") {
    drawPhone(buffer, colors, 144, 210, 2);
    drawSignal(buffer, colors, 780, 210);
    drawChart(buffer, colors, 474, 250, 300, 260);
  } else if (theme === "network") {
    drawSignal(buffer, colors, 332, 248);
    drawChart(buffer, colors, 520, 198, 500, 330);
    for (let i = 0; i < 8; i += 1) circle(buffer, 930 + i * 26, 150 + (i % 3) * 24, 8, cyan);
  } else if (theme === "education") {
    drawPhone(buffer, colors, 780, 178, 3);
    drawGrid(buffer, colors, 136, 220, 520, 330);
    rect(buffer, 218, 508, 390, 18, hot);
  } else if (theme === "commerce") {
    drawGrid(buffer, colors, 690, 182, 430, 330);
    drawPhone(buffer, colors, 162, 186, 4);
    rect(buffer, 472, 288, 135, 135, accent);
    strokeRect(buffer, 452, 268, 176, 176, ink, 6);
  } else if (theme === "metrics") {
    drawChart(buffer, colors, 118, 196, 550, 360);
    drawPhone(buffer, colors, 798, 176, 2);
    circle(buffer, 994, 278, 58, hot);
    circle(buffer, 994, 278, 28, colors[0] ? hexToRgb(colors[0]) : ink);
  } else {
    drawGrid(buffer, colors, 116, 168, 520, 360);
    drawPhone(buffer, colors, 828, 180, 3);
    line(buffer, 692, 186, 1090, 530, hot, 10);
  }

  return writePng(buffer);
}

for (const outputDir of outputDirs) {
  mkdirSync(outputDir, { recursive: true });
  for (const [filename, theme, variant] of assets) {
    writeFileSync(join(outputDir, filename), renderAsset(theme, variant));
  }
}

console.log(`Generated ${assets.length * outputDirs.length} news assets.`);
