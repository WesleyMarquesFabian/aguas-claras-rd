// Exportación de reportes sin dependencias externas: CSV, Excel (.xlsx mínimo válido) y PDF (A4 horizontal, Helvetica).
// Entrada común: { titulo, fecha_generacion, fecha_corte, filtros, columnas:[...], filas:[[...]], resumen:[[etiqueta, valor]] }

const csvCelda = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function csv(r) {
  const L = [r.titulo, `Fecha de generación,${csvCelda(r.fecha_generacion)}`, `Fecha de corte,${csvCelda(r.fecha_corte)}`, `Filtros,${csvCelda(r.filtros)}`, '', r.columnas.map(csvCelda).join(',')];
  r.filas.forEach((f) => L.push(f.map(csvCelda).join(',')));
  L.push('', 'Resumen'); r.resumen.forEach(([a, b]) => L.push(`${csvCelda(a)},${csvCelda(b)}`));
  return '﻿' + L.join('\r\n');
}

/* ---------- ZIP (sin compresión) ---------- */
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(archivos) {
  const partes = [], central = []; let desp = 0;
  const hoy = new Date(), dosT = (hoy.getHours() << 11) | (hoy.getMinutes() << 5) | (hoy.getSeconds() >> 1), dosD = ((hoy.getFullYear() - 1980) << 9) | ((hoy.getMonth() + 1) << 5) | hoy.getDate();
  for (const [nombre, contenido] of archivos) {
    const n = Buffer.from(nombre), d = Buffer.from(contenido), c = crc32(d);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8); h.writeUInt16LE(dosT, 10); h.writeUInt16LE(dosD, 12);
    h.writeUInt32LE(c, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26); h.writeUInt16LE(0, 28);
    partes.push(h, n, d);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt16LE(0x0800, 8); e.writeUInt16LE(0, 10); e.writeUInt16LE(dosT, 12); e.writeUInt16LE(dosD, 14);
    e.writeUInt32LE(c, 16); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(n.length, 28); e.writeUInt32LE(desp, 42);
    central.push(e, n); desp += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(central), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(desp, 16);
  return Buffer.concat([...partes, cd, fin]);
}

/* ---------- XLSX ---------- */
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i) => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
function xlsx(r) {
  const filas = [];
  const celda = (v, c, f, estilo) => `<c r="${col(c)}${f}"${estilo ? ` s="${estilo}"` : ''}${typeof v === 'number' && isFinite(v) ? `><v>${v}</v></c>` : ` t="inlineStr"><is><t xml:space="preserve">${xml(v == null ? '' : v)}</t></is></c>`}`;
  const add = (vals, estilo) => { const n = filas.length + 1; filas.push(`<row r="${n}">${vals.map((v, i) => celda(v, i, n, estilo)).join('')}</row>`); };
  add([r.titulo], 1); add(['Fecha de generación', r.fecha_generacion]); add(['Fecha de corte', r.fecha_corte]); add(['Filtros', r.filtros]); add([]);
  add(r.columnas, 2); r.filas.forEach((f) => add(f)); add([]); add(['Resumen'], 1); r.resumen.forEach((x) => add(x));
  const anchos = r.columnas.map((c, i) => Math.min(48, Math.max(12, String(c).length + 2, ...r.filas.slice(0, 200).map((f) => String(f[i] == null ? '' : f[i]).length + 2))));
  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${filas.join('')}</sheetData></worksheet>`;
  const nombre = xml(String(r.hoja || r.titulo).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31) || 'Reporte');
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nombre}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="13"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B3C5D"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', hoja],
  ]);
}

/* ---------- PDF ---------- */
const lat = (s) => String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E¡-ÿ]/g, '?');
const esc = (s) => lat(s).replace(/[\\()]/g, '\\$&');
function pdf(r) {
  const W = 842, H = 595, M = 36, FS = 8, ALT = 15, anchoUtil = W - 2 * M;
  const aprox = (s) => lat(s).length * FS * 0.5;
  // anchos de columna proporcionales al contenido
  const med = r.columnas.map((c, i) => Math.max(aprox(c) + 8, ...r.filas.slice(0, 120).map((f) => Math.min(aprox(f[i]), 170) + 8)));
  const esc_ = anchoUtil / med.reduce((a, b) => a + b, 0), cw = med.map((m) => m * esc_);
  const corta = (s, w) => { s = lat(s); const max = Math.max(1, Math.floor((w - 6) / (FS * 0.5))); return s.length > max ? s.slice(0, Math.max(1, max - 3)) + '...' : s; };
  const paginas = []; let ops = [], y = 0;
  const nueva = () => { ops = []; paginas.push(ops); ops.push(`BT /F2 15 Tf ${M} ${H - 40} Td (${esc(r.titulo)}) Tj ET`);
    ops.push(`BT /F1 8 Tf ${M} ${H - 56} Td (${esc('Generado: ' + r.fecha_generacion + '   |   Fecha de corte: ' + r.fecha_corte)}) Tj ET`);
    ops.push(`BT /F1 8 Tf ${M} ${H - 68} Td (${esc(corta('Filtros: ' + r.filtros, anchoUtil))}) Tj ET`); y = H - 90; cabecera(); };
  const cabecera = () => { ops.push(`0.04 0.24 0.36 rg ${M} ${y - 4} ${anchoUtil} ${ALT} re f 1 1 1 rg`); let x = M;
    r.columnas.forEach((c, i) => { ops.push(`BT /F2 ${FS} Tf ${x + 3} ${y} Td (${esc(corta(c, cw[i]))}) Tj ET`); x += cw[i]; }); ops.push('0 0 0 rg'); y -= ALT; };
  nueva();
  r.filas.forEach((f, n) => {
    if (y < M + 40) nueva();
    if (n % 2) ops.push(`0.94 0.96 0.98 rg ${M} ${y - 4} ${anchoUtil} ${ALT} re f 0 0 0 rg`);
    let x = M; f.forEach((v, i) => { ops.push(`BT /F1 ${FS} Tf ${x + 3} ${y} Td (${esc(corta(v, cw[i]))}) Tj ET`); x += cw[i]; }); y -= ALT;
  });
  if (!r.filas.length) { ops.push(`BT /F1 9 Tf ${M + 3} ${y} Td (${esc('Sin registros para los filtros aplicados.')}) Tj ET`); y -= ALT; }
  if (y < M + 30 + r.resumen.length * 12) nueva();
  y -= 10; ops.push(`BT /F2 10 Tf ${M} ${y} Td (Resumen) Tj ET`); y -= 14;
  r.resumen.forEach(([a, b]) => { ops.push(`BT /F1 9 Tf ${M} ${y} Td (${esc(a + ': ' + b)}) Tj ET`); y -= 12; });
  paginas.forEach((p, i) => p.push(`BT /F1 8 Tf ${M} 20 Td (${esc('Agua Clara RD - Pagina ' + (i + 1) + ' de ' + paginas.length)}) Tj ET`));
  // objetos: 1 catálogo, 2 páginas, 3-4 fuentes, luego (página, contenido) por página
  const obj = []; const n = paginas.length;
  obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  obj[2] = `<< /Type /Pages /Kids [${paginas.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`;
  obj[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  obj[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  paginas.forEach((p, i) => {
    obj[5 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`;
    const c = Buffer.from(p.join('\n'), 'latin1'); obj[6 + 2 * i] = { stream: c };
  });
  const out = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')], pos = []; let off = out[0].length;
  for (let i = 1; i < obj.length; i++) {
    pos[i] = off; const o = obj[i];
    const b = typeof o === 'string' ? Buffer.from(`${i} 0 obj\n${o}\nendobj\n`, 'latin1') : Buffer.concat([Buffer.from(`${i} 0 obj\n<< /Length ${o.stream.length} >>\nstream\n`, 'latin1'), o.stream, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
    out.push(b); off += b.length;
  }
  let xr = `xref\n0 ${obj.length}\n0000000000 65535 f \n`; for (let i = 1; i < obj.length; i++) xr += String(pos[i]).padStart(10, '0') + ' 00000 n \n';
  out.push(Buffer.from(xr + `trailer\n<< /Size ${obj.length} /Root 1 0 R >>\nstartxref\n${off}\n%%EOF`, 'latin1'));
  return Buffer.concat(out);
}

module.exports = { csv, xlsx, pdf, zip, crc32 };
