/** Générateur PDF MineTrack, noir sur blanc, en 12 points. */

const PAGE_W = 210;
const PAGE_H = 297;
const M_LEFT = 25;
const M_RIGHT = 20;
const M_TOP = 25;
const M_BOTTOM = 25;
const CONTENT_W = PAGE_W - M_LEFT - M_RIGHT;
const PT = 0.3528; // 1 pt en mm

const INK = [0, 0, 0];
const FONT_SIZE = 12;

// Polices standard PDF = WinAnsi : on remplace ce qu'elles ne savent pas afficher.
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const REPLACE = { '≤': '<=', '≥': '>=', '≠': '!=', '→': '->', '←': '<-', '✓': 'v', '✔': 'v', '✗': 'x', '·': '·', ' ': ' ', ' ': ' ' };
export function pdfText(value) {
  const s = value === null || value === undefined ? '' : String(value);
  let out = '';
  for (const ch of s) {
    if (REPLACE[ch] !== undefined) out += REPLACE[ch];
    else if (ch.codePointAt(0) <= 0xff || WINANSI_EXTRA.includes(ch)) out += ch;
    // sinon (emoji, symboles) : ignore
  }
  return out.replace(/[ \t]+\n/g, '\n').trim();
}

function writeHeader(writer, { period, title, kind, preparedFor, preparedBy }) {
  const heading = Array.isArray(title) ? title.join(' ') : title;
  writer.heading('', heading, 1);
  if (period) writer.paragraph(period);
  if (kind) writer.paragraph(kind);
  if (preparedFor?.length) writer.paragraph('Préparé pour : ' + preparedFor.join(' · '));
  if (preparedBy) writer.paragraph('Préparé par : ' + preparedBy);
}

class Writer {
  constructor(doc) {
    this.doc = doc;
    this.y = M_TOP;
    this.tableNo = 0;
  }

  newPage() {
    this.doc.addPage();
    this.y = M_TOP;
  }

  ensure(h) {
    if (this.y + h > PAGE_H - M_BOTTOM) this.newPage();
  }

  heading(num, label, level) {
    const doc = this.doc;
    const size = FONT_SIZE;
    // Un titre ne reste jamais seul en bas de page : on reserve la place
    // du titre + le debut de son contenu (en-tete de tableau + 2 lignes).
    this.ensure(level === 1 ? 48 : 42);
    if (level === 1 && this.y > M_TOP + 1) this.y += 4;
    doc.setFont('times', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    const text = [num, pdfText(label)].filter(Boolean).join(' ');
    const lines = doc.splitTextToSize(text, CONTENT_W);
    this.y += size * PT;
    doc.text(lines, M_LEFT, this.y);
    this.y += (lines.length - 1) * size * PT * 1.25 + (level === 1 ? 5 : 3.5);
  }

  paragraph(text) {
    const doc = this.doc;
    const size = FONT_SIZE;
    const lh = size * PT * 1.5;
    doc.setFont('times', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    pdfText(text).split(/\n+/).forEach((para) => {
      const lines = doc.splitTextToSize(para, CONTENT_W);
      let i = 0;
      while (i < lines.length) {
        const room = Math.max(1, Math.floor((PAGE_H - M_BOTTOM - this.y) / lh));
        if (room < 2 && lines.length - i > 1) { this.newPage(); continue; }
        const chunk = lines.slice(i, i + room);
        const last = i + chunk.length >= lines.length;
        chunk.forEach((ln, k) => {
          const isLastLine = last && k === chunk.length - 1;
          this.y += lh * (k === 0 ? 0.8 : 1);
          if (isLastLine || chunk.length === 1) doc.text(ln, M_LEFT, this.y);
          else doc.text(ln, M_LEFT, this.y, { align: 'justify', maxWidth: CONTENT_W });
        });
        this.y += lh * 0.2;
        i += chunk.length;
        if (i < lines.length) this.newPage();
      }
      this.y += 2.5;
    });
  }

  list(items) {
    const doc = this.doc;
    const size = FONT_SIZE;
    const lh = size * PT * 1.45;
    doc.setFont('times', 'normal');
    doc.setFontSize(size);
    items.forEach((it) => {
      const lines = doc.splitTextToSize(pdfText(it), CONTENT_W - 8);
      this.ensure(lines.length * lh + 2);
      doc.setTextColor(...INK);
      doc.text('»', M_LEFT + 1, this.y + lh * 0.8);
      doc.setTextColor(...INK);
      lines.forEach((ln, k) => doc.text(ln, M_LEFT + 7, this.y + lh * (0.8 + k)));
      this.y += lines.length * lh + 1;
    });
    this.y += 2;
  }

  table({ caption, head, rows, widths }) {
    const doc = this.doc;
    const n = head.length;
    const fr = widths && widths.length === n ? widths : Array(n).fill(1);
    const sum = fr.reduce((a, b) => a + b, 0);
    const colW = fr.map((f) => (f / sum) * CONTENT_W);
    const size = FONT_SIZE;
    const lh = size * PT * 1.35;
    const pad = 2;

    const measure = (cells, bold) => {
      doc.setFont('times', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      const wrapped = cells.map((c, i) => doc.splitTextToSize(pdfText(c) || '—', colW[i] - 2 * pad));
      const h = Math.max(...wrapped.map((w) => w.length)) * lh + 2 * pad;
      return { wrapped, h };
    };

    const drawRow = ({ wrapped, h }, bold) => {
      doc.setFont('times', bold ? 'bold' : 'normal');
      let x = M_LEFT;
      doc.setTextColor(...INK);
      wrapped.forEach((lines, i) => {
        lines.forEach((ln, k) => {
          const ty = this.y + pad + lh * (k + 0.78);
          if (bold) doc.text(ln, x + colW[i] / 2, ty, { align: 'center' });
          else doc.text(ln, x + pad, ty);
        });
        x += colW[i];
      });
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.2);
      doc.line(M_LEFT, this.y + h, M_LEFT + CONTENT_W, this.y + h);
      // filets verticaux discrets
      let vx = M_LEFT;
      colW.slice(0, -1).forEach((w) => { vx += w; doc.line(vx, this.y, vx, this.y + h); });
      this.y += h;
    };

    const header = measure(head, true);
    const drawHead = () => {
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.5);
      doc.line(M_LEFT, this.y, M_LEFT + CONTENT_W, this.y);
      drawRow(header, true);
    };

    this.ensure(header.h + (rows[0] ? Math.min(lh + 2 * pad, measure(rows[0], false).h) : 0));
    drawHead();
    rows.forEach((r) => {
      const row = measure(r, false);
      const pageLimit = PAGE_H - M_BOTTOM;
      if (row.h > pageLimit - this.y && row.h <= pageLimit - M_TOP - header.h) {
        this.newPage();
        drawHead();
      }
      const lineCount = Math.round((row.h - 2 * pad) / lh);
      let offset = 0;
      while (offset < lineCount) {
        const room = Math.floor((pageLimit - this.y - 2 * pad) / lh);
        if (room < 1) {
          this.newPage();
          drawHead();
          continue;
        }
        const lines = Math.min(room, lineCount - offset);
        drawRow({ wrapped: row.wrapped.map((cell) => cell.slice(offset, offset + lines)), h: lines * lh + 2 * pad }, false);
        offset += lines;
      }
    });
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.5);
    doc.line(M_LEFT, this.y, M_LEFT + CONTENT_W, this.y);

    this.tableNo += 1;
    if (caption) {
      doc.setFont('times', 'italic');
      doc.setFontSize(FONT_SIZE);
      doc.setTextColor(...INK);
      const lines = doc.splitTextToSize(pdfText(`Tableau ${this.tableNo} : ${caption}`), CONTENT_W);
      this.ensure(lines.length * lh + 5);
      this.y += 5;
      lines.forEach((line) => {
        doc.text(line, M_LEFT, this.y);
        this.y += lh;
      });
    }
    this.y += 6;
  }

  signatures(roles) {
    const doc = this.doc;
    this.ensure(42);
    this.y += 14;
    const w = (CONTENT_W - 20) / roles.length;
    roles.forEach((role, i) => {
      const x = M_LEFT + i * (w + 20 / Math.max(1, roles.length - 1 || 1));
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.3);
      doc.line(x, this.y + 18, x + w, this.y + 18);
      doc.setFont('times', 'bold');
      doc.setFontSize(FONT_SIZE);
      doc.setTextColor(...INK);
      doc.text(pdfText(role), x + w / 2, this.y + 24, { align: 'center' });
      doc.setFont('times', 'italic');
      doc.setFontSize(FONT_SIZE);
      doc.setTextColor(...INK);
      doc.text("Nom, date et visa d'approbation", x + w / 2, this.y + 29, { align: 'center' });
    });
    this.y += 34;
  }

  blocks(list, num) {
    let sub = 0;
    (list || []).forEach((b) => {
      if (b.type === 'p') this.paragraph(b.text);
      else if (b.type === 'list') this.list(b.items || []);
      else if (b.type === 'table') this.table(b);
      else if (b.type === 'signatures') this.signatures(b.roles || []);
      else if (b.type === 'photo') {
        const { width, height } = this.doc.getImageProperties(b.data);
        const ratio = Math.min(CONTENT_W / width, 100 / height);
        this.ensure(height * ratio + 5);
        this.doc.addImage(b.data, 'JPEG', M_LEFT, this.y, width * ratio, height * ratio);
        this.y += height * ratio + 5;
      }
      else if (b.type === 'sub') {
        sub += 1;
        this.heading(`${num}.${sub}`, b.title, 2);
        this.blocks(b.blocks, `${num}.${sub}`);
      }
    });
  }
}

function drawFooters(doc, docTitle) {
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.3);
    doc.line(M_LEFT, 14, PAGE_W - M_RIGHT, 14);
    doc.setFont('times', 'italic');
    doc.setFontSize(FONT_SIZE);
    doc.setTextColor(...INK);
    doc.text(pdfText(`MineTrack — ${docTitle}`), M_LEFT, 11.5);
    doc.setFont('times', 'normal');
    doc.setFontSize(FONT_SIZE);
    doc.setTextColor(...INK);
    doc.text(String(p), PAGE_W / 2 + (M_LEFT - M_RIGHT) / 2, PAGE_H - 12, { align: 'center' });
  }
}

/** Construit et télécharge le rapport PDF. */
export async function generateReport(opts) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const docTitle = (Array.isArray(opts.title) ? opts.title.join(' ') : opts.title) + (opts.kind ? ` ${opts.kind.toLowerCase()}` : '');

  doc.setProperties({ title: `MineTrack — ${docTitle}`, creator: 'MineTrack' });
  const w = new Writer(doc);
  writeHeader(w, opts);
  (opts.sections || []).forEach((s, i) => {
    w.heading(`${i + 1}.`, s.title, 1);
    w.blocks(s.blocks, `${i + 1}`);
  });

  drawFooters(doc, docTitle);
  if (opts.fileName !== false) doc.save(opts.fileName || 'rapport_minetrack.pdf');
  return doc;
}

/** Transforme les données enregistrées en lignes de lecture. */
export function payloadRows(raw, fields = []) {
  let data;
  try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return [['Contenu', String(raw)]]; }
  if (!data || typeof data !== 'object') return [['Contenu', String(data ?? '—')]];
  const label = (k) => k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  const val = (v) => {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
    if (Array.isArray(v)) return v.map(val).join('\n');
    if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${label(k)} : ${val(x)}`).join('\n');
    return String(v);
  };
  const labels = new Map(fields.map((field) => [field.key, field.label]));
  return Object.entries(data).map(([k, v]) => [labels.get(k) || label(k), val(v)]);
}
