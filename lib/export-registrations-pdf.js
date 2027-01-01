const PASS_RGB = {
  delegate: [90, 46, 142], // #5A2E8E
  premium: [238, 52, 62],  // #EE343E
  group: [81, 191, 158],   // #51BF9E
};

const STATUS_STYLE = {
  confirmed: { bg: [236, 253, 245], text: [4, 120, 87], border: [167, 243, 208], label: 'Confirmed' },
  pending: { bg: [255, 251, 235], text: [180, 83, 9], border: [253, 230, 138], label: 'Pending' },
  cancelled: { bg: [254, 242, 242], text: [185, 28, 28], border: [254, 202, 202], label: 'Cancelled' },
};

const BRAND_BLUE = [18, 61, 224];    // #123DE0
const BRAND_DARK = [15, 23, 42];     // #0F172A
const BRAND_MUTED = [100, 116, 139]; // #64748B
const BRAND_YELLOW = [255, 229, 42]; // #FFE52A

function loadImageAsPng(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatCurrency(amount) {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString('en-IN')}`;
}

function computeSummary(records) {
  const summary = {
    total: records.length,
    delegate: 0,
    premium: 0,
    group: 0,
    revenue: 0,
    arrived: 0,
    paid: 0,
    giftGiven: 0,
  };
  for (const r of records) {
    if (r.passId === 'delegate') summary.delegate += 1;
    else if (r.passId === 'premium') summary.premium += 1;
    else if (r.passId === 'group') summary.group += 1;
    if (r.status !== 'cancelled') {
      summary.revenue += Number(r.passPrice || 0);
    }
    if (r.arrived) summary.arrived += 1;
    if (r.paymentStatus === 'paid' || r.paymentStatus === 'verified') summary.paid += 1;
    if (r.giftGiven) summary.giftGiven += 1;
  }
  return summary;
}

export async function exportRegistrationsPdf({
  registrations,
  totalCount,
  filters = {},
  reportTitle = 'Mahdiyyah Festival — Registrations Report',
  filePrefix = 'mfl-registrations',
}) {
  const [{ jsPDF }, autoTableModule, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadImageAsPng('/logo.png'),
  ]);

  const autoTable = autoTableModule.default || autoTableModule;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;

  // Header Banner
  const headerY = 10;
  const headerH = 26;
  doc.setFillColor(...BRAND_BLUE);
  doc.roundedRect(marginX, headerY, contentWidth, headerH, 3.5, 3.5, 'F');

  // Yellow accent strip on the left edge of the banner
  doc.setFillColor(...BRAND_YELLOW);
  doc.roundedRect(marginX, headerY, 3, headerH, 1.5, 1.5, 'F');

  let textStartX = marginX + 8;
  if (logo && logo.width > 0 && logo.height > 0) {
    const logoH = 11;
    const logoW = (logo.width / logo.height) * logoH;
    doc.addImage(logo.dataUrl, 'PNG', marginX + 7, headerY + (headerH - logoH) / 2, logoW, logoH);
    textStartX = marginX + 7 + logoW + 6;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(reportTitle, textStartX, headerY + 11);

  const now = new Date();
  const generatedLabel = now.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const countLabel =
    totalCount != null && totalCount !== registrations.length
      ? `${registrations.length} filtered of ${totalCount} total`
      : `${registrations.length} registrations`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(219, 234, 254);
  doc.text(`Generated ${generatedLabel}  •  ${countLabel}`, textStartX, headerY + 18.5);

  // Filter badge on the right of the header
  const activeFilters = [];
  if (filters.attendance && filters.attendance !== 'all') activeFilters.push(`Check-in: ${filters.attendance}`);
  if (filters.pass && filters.pass !== 'all') activeFilters.push(`Pass: ${filters.pass}`);
  if (filters.occupation && filters.occupation !== 'all') activeFilters.push(`Occ: ${filters.occupation}`);
  if (filters.search && filters.search.trim()) activeFilters.push(`Search: "${filters.search.trim()}"`);
  const filterText = activeFilters.length > 0 ? activeFilters.join(' • ') : 'All Registrations';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const badgeW = Math.min(95, doc.getTextWidth(filterText) + 8);
  const badgeX = marginX + contentWidth - badgeW - 5;
  doc.setFillColor(12, 43, 166);
  doc.roundedRect(badgeX, headerY + 8.5, badgeW, 8.5, 4, 4, 'F');
  doc.setTextColor(255, 229, 42);
  doc.text(filterText, badgeX + badgeW / 2, headerY + 14, {
    align: 'center',
    maxWidth: badgeW - 4,
  });

  // KPI Summary Cards
  const summary = computeSummary(registrations);
  const cards = [
    { label: 'Total Shown', value: String(summary.total), sub: `Rev: ${formatCurrency(summary.revenue)}`, accent: BRAND_BLUE },
    { label: 'Arrived', value: String(summary.arrived), sub: 'Came to programme', accent: [16, 185, 129] },
    { label: 'Paid', value: String(summary.paid), sub: 'Payment confirmed', accent: [226, 169, 38] },
    { label: 'Gift Given', value: String(summary.giftGiven), sub: 'Gifts distributed', accent: PASS_RGB.delegate },
    { label: 'Passes (D / P / G)', value: `${summary.delegate} / ${summary.premium} / ${summary.group}`, sub: 'Delegate / Prem / Grp', accent: PASS_RGB.premium },
  ];

  const cardY = headerY + headerH + 5;
  const cardGap = 3.5;
  const cardW = (contentWidth - cardGap * (cards.length - 1)) / cards.length;
  const cardH = 19;

  cards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, cardY, cardW, cardH, 2.5, 2.5, 'FD');

    // Top color bar
    doc.setFillColor(...card.accent);
    doc.roundedRect(cx, cardY, cardW, 1.8, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...BRAND_MUTED);
    doc.text(card.label.toUpperCase(), cx + 4, cardY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...BRAND_DARK);
    doc.text(card.value, cx + 4, cardY + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(card.sub, cx + 4, cardY + 16.5);
  });

  // Table Rows
  const tableRows = registrations.map((r, index) => {
    const participantName = r.coordinatorName || r.name || '—';
    const participantSub =
      r.passId === 'group'
        ? 'Group Coordinator'
        : r.age
          ? `Age: ${r.age}`
          : 'Age: —';

    const contactLines = [r.number || '—'];
    if (r.email) contactLines.push(r.email);
    if (r.place) contactLines.push(r.place);

    const campusLines = [r.occupation || '—'];
    if (r.institution) campusLines.push(r.institution);
    if (r.course) campusLines.push(r.course);
    if (r.workshop) campusLines.push(`Workshop: ${r.workshop}`);

    const statusKey = String(r.status || 'pending').toLowerCase();
    const statusLabel = (STATUS_STYLE[statusKey] || STATUS_STYLE.pending).label;

    const payKey = String(r.paymentStatus || 'unpaid').toLowerCase();
    const payLabel =
      payKey === 'verified' ? 'Verified' : payKey === 'paid' ? 'Paid' : 'Unpaid';
    const paymentText = r.transactionId
      ? `${payLabel}\nUTR: ${r.transactionId}`
      : payLabel;

    const checkInLines = [
      `Arrived: ${r.arrived ? 'Yes' : 'No'}`,
      `Paid: ${payKey === 'paid' || payKey === 'verified' ? 'Yes' : 'No'}`,
      `Gift: ${r.giftGiven ? 'Yes' : 'No'}`,
    ];

    return {
      index: String(index + 1),
      idDate: `${r.id || '—'}\n${formatDate(r.createdAt)}`,
      pass: `${r.passName || r.passId || '—'}\n${formatCurrency(r.passPrice)}`,
      participant: `${participantName}\n${participantSub}`,
      contact: contactLines.join('\n'),
      campus: campusLines.join('\n'),
      payment: paymentText,
      checkIn: checkInLines.join('\n'),
      status: statusLabel,
      _passId: r.passId,
      _statusKey: statusKey,
    };
  });

  const tableStartY = cardY + cardH + 6;

  if (tableRows.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, tableStartY, contentWidth, 24, 3, 3, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...BRAND_MUTED);
    doc.text('No registrations match the current filters.', pageWidth / 2, tableStartY + 13.5, {
      align: 'center',
    });
  } else {
    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX, bottom: 16 },
      columns: [
        { header: '#', dataKey: 'index' },
        { header: 'ID & Date', dataKey: 'idDate' },
        { header: 'Pass', dataKey: 'pass' },
        { header: 'Participant', dataKey: 'participant' },
        { header: 'Contact & Place', dataKey: 'contact' },
        { header: 'Occupation & Campus', dataKey: 'campus' },
        { header: 'Payment & UTR', dataKey: 'payment' },
        { header: 'Check-In', dataKey: 'checkIn' },
        { header: 'Status', dataKey: 'status' },
      ],
      body: tableRows,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: { top: 3.2, right: 3.2, bottom: 3.2, left: 3.2 },
        textColor: BRAND_DARK,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: 'top',
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: BRAND_BLUE,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        cellPadding: { top: 3.8, right: 3.2, bottom: 3.8, left: 3.2 },
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        index: { cellWidth: 9, halign: 'center', textColor: BRAND_MUTED },
        idDate: { cellWidth: 30 },
        pass: { cellWidth: 28 },
        participant: { cellWidth: 36 },
        contact: { cellWidth: 44 },
        campus: { cellWidth: 'auto' },
        payment: { cellWidth: 32 },
        checkIn: { cellWidth: 24 },
        status: { cellWidth: 24, halign: 'center' },
      },
      didParseCell: (data) => {
        if (data.section !== 'body') return;
        const rowRaw = data.row.raw;
        if (data.column.dataKey === 'idDate') {
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.dataKey === 'pass' && rowRaw?._passId) {
          const rgb = PASS_RGB[rowRaw._passId];
          if (rgb) {
            data.cell.styles.textColor = rgb;
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (data.column.dataKey === 'status') {
          // Draw custom pill in didDrawCell; hide raw text so it doesn't double-render
          data.cell.text = [''];
        }
      },
      didDrawCell: (data) => {
        if (data.section !== 'body' || data.column.dataKey !== 'status') return;
        const rowRaw = data.row.raw;
        const style = STATUS_STYLE[rowRaw?._statusKey] || STATUS_STYLE.pending;
        const pillW = 20;
        const pillH = 5.5;
        const px = data.cell.x + (data.cell.width - pillW) / 2;
        const py = data.cell.y + 2.8;

        doc.setFillColor(...style.bg);
        doc.setDrawColor(...style.border);
        doc.setLineWidth(0.25);
        doc.roundedRect(px, py, pillW, pillH, 2.75, 2.75, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(...style.text);
        doc.text(style.label, px + pillW / 2, py + 3.8, { align: 'center' });
      },
    });
  }

  // Page Footers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const footerY = pageHeight - 9;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, footerY - 3.5, pageWidth - marginX, footerY - 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...BRAND_MUTED);
    doc.text('Mahdiyyah Festival CMS  •  Registrations Report', marginX, footerY);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, footerY, { align: 'right' });
  }

  const fileDate = now.toISOString().slice(0, 10);
  doc.save(`${filePrefix}-${fileDate}.pdf`);
}
