// A PDF file with one page of outlines. Each glyph is in it once, and is then used
// wherever it occurs.
import { parseColor } from "./testpage-data.js";

const format = (value) => `${Math.round(value * 1000) / 1000}`;

// Takes the same calls as a Path2D
class PDFPath {
  constructor() {
    this.items = [];
    this.bounds = [Infinity, Infinity, -Infinity, -Infinity];
  }

  _add(operator, ...values) {
    const { bounds } = this;
    for (let i = 0; i < values.length; i += 2) {
      const [x, y] = [values[i], values[i + 1]];
      bounds[0] = Math.min(bounds[0], x);
      bounds[1] = Math.min(bounds[1], y);
      bounds[2] = Math.max(bounds[2], x);
      bounds[3] = Math.max(bounds[3], y);
    }
    this.items.push([...values.map(format), operator].join(" "));
  }

  moveTo(x, y) {
    this._add("m", x, y);
    this.current = [x, y];
  }

  lineTo(x, y) {
    this._add("l", x, y);
    this.current = [x, y];
  }

  bezierCurveTo(x1, y1, x2, y2, x, y) {
    this._add("c", x1, y1, x2, y2, x, y);
    this.current = [x, y];
  }

  // PDF only has cubic curves
  quadraticCurveTo(x1, y1, x, y) {
    const [x0, y0] = this.current;
    const third = (a, b) => a + ((b - a) * 2) / 3;
    this.bezierCurveTo(third(x0, x1), third(y0, y1), third(x, x1), third(y, y1), x, y);
  }

  closePath() {
    this.items.push("h");
  }
}

async function deflate(text) {
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Not in the notation with an exponent, which PDF doesn't know
const formatFactor = (value) => `${Number(value.toFixed(6))}`.replace(/^.*e.*$/, "0");

// `items` have a `path` with a method drawToPath2d(), a matrix to the page in points,
// with y going down, and a color. With an `outline`, the weight of a line in points,
// they are not filled.
export async function makePDF({ size, items, paper, title }) {
  const color = (value) => parseColor(value).map(format).join(" ");
  const forms = new Map(); // path and weight -> { path, weight, number }
  const content = [
    `${color(paper)} rg 0 0 ${format(size.width)} ${format(size.height)} re f`,
  ];
  const pathNumbers = new Map();
  let currentColor;
  for (const { path, matrix, color: itemColor, outline } of items) {
    if (!pathNumbers.has(path)) {
      pathNumbers.set(path, pathNumbers.size);
    }
    const [a, b, c, d, e, f] = matrix;
    const weight = outline ? outline / Math.hypot(a, b) : 0;
    const key = `${pathNumbers.get(path)} ${weight}`;
    if (!forms.has(key)) {
      forms.set(key, { path, weight, number: forms.size });
    }
    if (itemColor !== currentColor) {
      currentColor = itemColor;
      content.push(`${color(itemColor)} rg ${color(itemColor)} RG`);
    }
    const factors = [a, -b, c, -d].map(formatFactor).join(" ");
    content.push(
      `q ${factors} ${format(e)} ${format(size.height - f)} cm /G${forms.get(key).number} Do Q`
    );
  }

  const parts = [];
  const offsets = [];
  let length = 0;
  const encoder = new TextEncoder();
  const write = (data) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const writeObject = (number, dictionary, stream) => {
    offsets[number] = length;
    write(`${number} 0 obj\n`);
    if (stream) {
      write(
        `<< ${dictionary} /Filter /FlateDecode /Length ${stream.length} >>\nstream\n`
      );
      write(stream);
      write("\nendstream");
    } else {
      write(`<< ${dictionary} >>`);
    }
    write("\nendobj\n");
  };

  const FIRST_GLYPH = 6;
  const glyphNames = [...forms.values()].map(
    ({ number: i }) => `/G${i} ${FIRST_GLYPH + i} 0 R`
  );
  const pageBox = `[0 0 ${format(size.width)} ${format(size.height)}]`;
  // Text in a PDF is UTF-16 if it starts with a byte order mark
  const titleHex = `\ufeff${title}`
    .split("")
    .map((c) => c.charCodeAt(0).toString(16).padStart(4, "0"))
    .join("");

  write("%PDF-1.5\n");
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // This is a binary file
  writeObject(1, "/Type /Catalog /Pages 2 0 R");
  writeObject(2, "/Type /Pages /Kids [3 0 R] /Count 1");
  writeObject(
    3,
    `/Type /Page /Parent 2 0 R /MediaBox ${pageBox} /Contents 4 0 R ` +
      `/Resources << /XObject << ${glyphNames.join(" ")} >> >>`
  );
  writeObject(4, "", await deflate(content.join("\n")));
  writeObject(5, `/Title <${titleHex}> /Producer (Fontra)`);
  for (const { path, weight, number: i } of forms.values()) {
    const pdfPath = new PDFPath();
    path.drawToPath2d(pdfPath);
    const bounds = pdfPath.items.length ? pdfPath.bounds : [0, 0, 0, 0];
    // Corners of a line stick out further than half its weight
    const box = bounds.map((value, j) => value + (j < 2 ? -5 : 5) * weight);
    writeObject(
      FIRST_GLYPH + i,
      `/Type /XObject /Subtype /Form /BBox [${box.map(format).join(" ")}]`,
      await deflate(
        `${weight ? `${format(weight)} w\n` : ""}${pdfPath.items.join("\n")}\n${weight ? "S" : "f"}`
      )
    );
  }

  const start = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) {
    write(`${`${offset}`.padStart(10, "0")} 00000 n \n`);
  }
  write(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 5 0 R >>\n` +
      `startxref\n${start}\n%%EOF\n`
  );
  return new Blob(parts, { type: "application/pdf" });
}
