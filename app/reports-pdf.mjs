// Render report text with the device's fonts so customer and product names in
// non-Latin scripts remain legible without relying on an external PDF service.
export async function downloadReportPdf({ title, period, sections, filename }) {
  const width = 1240, height = 1754, margin = 72, lineWidth = width - margin * 2;
  const pages = [];
  let canvas, context, y;
  const font = (size, weight = 400) => `${weight} ${size}px "Inter", "Noto Sans", sans-serif`;
  const newPage = () => {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    context = canvas.getContext('2d');
    if (!context) throw new Error('PDF rendering is unavailable on this device.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.textBaseline = 'top';
    context.font = font(34, 700);
    context.fillStyle = '#193a6a';
    context.fillText('Eromart Quickbill', margin, margin);
    context.font = font(27, 700);
    context.fillStyle = '#18263b';
    context.fillText(title, margin, margin + 56);
    context.font = font(18);
    context.fillStyle = '#657184';
    context.fillText(period, margin, margin + 99);
    context.fillStyle = '#dfe5ed';
    context.fillRect(margin, margin + 137, lineWidth, 2);
    y = margin + 166;
    pages.push(canvas);
  };
  const makeRoom = (needed) => { if (y + needed > height - margin - 50) newPage(); };
  const wrap = (value, maxWidth, size, weight = 400) => {
    context.font = font(size, weight);
    const words = String(value ?? '').split(/\s+/);
    const lines = [];
    let line = '';
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (context.measureText(trial).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = trial;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  };
  newPage();
  for (const section of sections) {
    makeRoom(58);
    context.font = font(22, 700);
    context.fillStyle = '#193a6a';
    context.fillText(section.title, margin, y);
    y += 42;
    for (const row of section.rows) {
      const main = wrap(row.label, lineWidth - 320, 21, 600);
      const detail = row.detail ? wrap(row.detail, lineWidth - 320, 16) : [];
      const rowHeight = Math.max(56, main.length * 27 + detail.length * 22 + 14);
      makeRoom(rowHeight);
      context.fillStyle = '#18263b';
      context.font = font(21, 600);
      main.forEach((line, i) => context.fillText(line, margin, y + i * 27));
      context.fillStyle = '#657184';
      context.font = font(16);
      detail.forEach((line, i) => context.fillText(line, margin, y + main.length * 27 + i * 22));
      if (row.value) {
        context.fillStyle = '#18263b';
        context.font = font(21, 600);
        context.textAlign = 'right';
        context.fillText(row.value, width - margin, y);
        context.textAlign = 'left';
      }
      y += rowHeight;
      context.fillStyle = '#edf0f4';
      context.fillRect(margin, y - 5, lineWidth, 1);
    }
    y += 24;
  }
  const images = [];
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i], ctx = page.getContext('2d');
    ctx.font = font(16);
    ctx.fillStyle = '#657184';
    ctx.fillText(`Page ${i + 1} of ${pages.length}`, margin, height - margin);
    const blob = await new Promise((resolve) => page.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Could not create the PDF.');
    images.push(new Uint8Array(await blob.arrayBuffer()));
  }
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  const append = value => {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (number, body) => {
    offsets[number] = length;
    append(`${number} 0 obj\n`);
    for (const part of body) append(part);
    append('\nendobj\n');
  };
  append('%PDF-1.4\n');
  object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  object(2, [`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${5 + i * 3} 0 R`).join(' ')}] >>`]);
  images.forEach((image, i) => {
    const imageId = 3 + i * 3, streamId = imageId + 1, pageId = imageId + 2;
    object(imageId, [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, '\nendstream']);
    const commands = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
    object(streamId, [`<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`]);
    object(pageId, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${streamId} 0 R >>`]);
  });
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) append(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const url = URL.createObjectURL(new Blob(chunks, { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
