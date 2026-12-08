import {jsPDF} from 'jspdf';
import * as XLSX from 'xlsx';
import {apiFetch, type InterStationRequest, type PublicBranding} from '../types.ts';

async function loadLogoDataUrl(
  logoPath?: string | null
): Promise<{dataUrl: string; aspect: number} | null> {
  if (!logoPath) return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = logoPath;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 200;
    canvas.height = img.naturalHeight || 200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspect: canvas.width / Math.max(1, canvas.height),
    };
  } catch {
    return null;
  }
}

function stampHeader(
  doc: jsPDF,
  branding: PublicBranding,
  logo: {dataUrl: string; aspect: number} | null,
  refNumber?: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(197, 155, 39);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  if (logo) {
    const maxH = 22;
    const w = Math.min(24, maxH * logo.aspect);
    const h = w / logo.aspect;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(12, 6, w + 2, h + 2, 1.5, 1.5, 'F');
    doc.addImage(logo.dataUrl, 'PNG', 13, 7, w, h);
  }

  const textStartX = logo ? 42 : 14;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(branding.organizationName.toUpperCase(), textStartX, 13.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(212, 175, 55);
  doc.text(branding.systemName, textStartX, 20);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  doc.text(
    `${branding.contactAddress}  ·  ${branding.contactPhone}${refNumber ? `  ·  Ref: ${refNumber}` : ''}`,
    textStartX,
    26.5
  );
}

function stampFootersWithPageNumbers(doc: jsPDF, branding: PublicBranding): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Dukumeenti Rasmi ah — ${branding.organizationName} (${branding.systemShortName})`,
      14,
      pageHeight - 9
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 14, pageHeight - 9, {align: 'right'});
  }
}

function logPdfOrExcelAudit(
  token: string | undefined,
  module: string,
  format: 'PDF' | 'EXCEL',
  title: string,
  targetId?: string
): void {
  if (!token) return;
  apiFetch('/api/audit/export', {
    method: 'POST',
    body: JSON.stringify({module, format, title, targetId}),
  }, token).catch(() => {});
}

export async function exportOfficialTablePdf(params: {
  branding: PublicBranding;
  title: string;
  subtitle: string;
  generatedBy: string;
  columns: string[];
  rows: string[][];
  filename: string;
  token?: string;
  module?: string;
  referenceNumber?: string;
}): Promise<void> {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const refNumber = params.referenceNumber || `PPCMS-DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const logo = await loadLogoDataUrl(params.branding.activeLogo?.file_path);
  stampHeader(doc, params.branding, logo, refNumber);

  let y = 45;
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(params.title, 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(params.subtitle, 14, y);
  y += 5;
  doc.setFontSize(8.5);
  doc.text(
    `Diyaariyay: ${params.generatedBy}   ·   Taariikhda: ${new Date().toLocaleString()}   ·   Tixraac: ${refNumber}`,
    14,
    y
  );
  y += 7;

  const usableWidth = pageWidth - 28;
  const colWidth = usableWidth / Math.max(1, params.columns.length);

  const drawTableHeader = (currY: number) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, currY, usableWidth, 8, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(14, currY + 8, pageWidth - 14, currY + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    params.columns.forEach((col, idx) => {
      doc.text(col.slice(0, 22), 16 + idx * colWidth, currY + 5.5);
    });
    return currY + 10;
  };

  y = drawTableHeader(y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const row of params.rows) {
    if (y > pageHeight - 24) {
      doc.addPage();
      stampHeader(doc, params.branding, logo, refNumber);
      y = drawTableHeader(43);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }
    row.forEach((cell, idx) => {
      const safe = String(cell || '—').slice(0, 28);
      doc.setTextColor(30, 41, 59);
      doc.text(safe, 16 + idx * colWidth, y + 4);
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 6.5, pageWidth - 14, y + 6.5);
    y += 8;
  }

  stampFootersWithPageNumbers(doc, params.branding);
  logPdfOrExcelAudit(params.token, params.module || 'reports', 'PDF', params.title, refNumber);
  doc.save(params.filename);
}

export async function exportOfficialDossierPdf(params: {
  branding: PublicBranding;
  title: string;
  generatedBy: string;
  fields: Array<{label: string; value: string}>;
  notes?: string;
  filename: string;
  token?: string;
  module?: string;
  targetId?: string;
}): Promise<void> {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const refNumber = `PPCMS-DOS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const logo = await loadLogoDataUrl(params.branding.activeLogo?.file_path);
  stampHeader(doc, params.branding, logo, refNumber);

  let y = 46;
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(params.title, 14, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Diyaariyay: ${params.generatedBy}  ·  Taariikhda: ${new Date().toLocaleString()}`, 14, y);
  y += 9;

  for (const field of params.fields) {
    if (y > pageHeight - 28) {
      doc.addPage();
      stampHeader(doc, params.branding, logo, refNumber);
      y = 45;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(field.label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const valLines = doc.splitTextToSize(String(field.value || '—'), pageWidth - 82);
    doc.text(valLines, 68, y);
    const blockH = Math.max(7, valLines.length * 4.5 + 2);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + blockH - 2, pageWidth - 14, y + blockH - 2);
    y += blockH + 2;
  }

  if (params.notes) {
    if (y > pageHeight - 40) {
      doc.addPage();
      stampHeader(doc, params.branding, logo, refNumber);
      y = 45;
    }
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(11, 31, 58);
    doc.text('Faahfaahin & Qoraal Rasmi ah:', 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(params.notes, pageWidth - 28);
    for (const line of wrapped) {
      if (y > pageHeight - 24) {
        doc.addPage();
        stampHeader(doc, params.branding, logo, refNumber);
        y = 45;
      }
      doc.text(line, 14, y);
      y += 5;
    }
  }

  stampFootersWithPageNumbers(doc, params.branding);
  logPdfOrExcelAudit(params.token, params.module || 'criminals', 'PDF', params.title, params.targetId || refNumber);
  doc.save(params.filename);
}

export async function exportInterStationCommunicationPdf(params: {
  branding: PublicBranding;
  request: InterStationRequest;
  generatedBy: string;
  token?: string;
}): Promise<void> {
  const {branding, request, generatedBy} = params;
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logo = await loadLogoDataUrl(branding.activeLogo?.file_path);

  stampHeader(doc, branding, logo, request.reference_number);

  let y = 45;
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('WARQADDA RASMIGA AH EE XIRIIRKA SALDHIGYADA BOOLISKA', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Reference: ${request.reference_number}   ·   Case #: ${request.related_case_number || 'N/A'}   ·   Status: ${request.status}`,
    14,
    y
  );
  y += 8;

  // Request Metadata Block
  const metaRows: Array<[string, string]> = [
    ['Sending Station', request.sending_station],
    ['Receiving Station', request.receiving_station],
    ['Requesting Officer', request.requesting_officer_name],
    ['Request Date', request.request_date],
    ['Subject', request.subject],
    ['Priority / Sharing Approved', `${request.priority} · ${request.approved_for_sharing ? 'Approved' : 'Pending Approval'}`],
  ];

  for (const [k, v] of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(v || '—').slice(0, 75), 68, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 2.5, pageWidth - 14, y + 2.5);
    y += 7;
  }

  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 31, 58);
  doc.text('1. CODSIGA RASMIGA AH (OFFICIAL REQUEST MESSAGE):', 14, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const reqLines = doc.splitTextToSize(request.message, pageWidth - 28);
  for (const line of reqLines) {
    if (y > pageHeight - 28) {
      doc.addPage();
      stampHeader(doc, branding, logo, request.reference_number);
      y = 45;
    }
    doc.text(line, 14, y);
    y += 4.8;
  }

  // Responses Section
  y += 6;
  if (y > pageHeight - 40) {
    doc.addPage();
    stampHeader(doc, branding, logo, request.reference_number);
    y = 45;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 31, 58);
  doc.text('2. JAWAABTA RASMIGA AH (OFFICIAL STATION RESPONSE):', 14, y);
  y += 6;

  if (!request.responses || request.responses.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Weli jawaab rasmi ah lagama helin saldhigga qaabilay.', 14, y);
    y += 8;
  } else {
    for (const resp of request.responses) {
      if (y > pageHeight - 50) {
        doc.addPage();
        stampHeader(doc, branding, logo, request.reference_number);
        y = 45;
      }
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 4, pageWidth - 28, 16, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(11, 31, 58);
      doc.text(`${resp.reference_number} · ${resp.responding_station}`, 16, y + 1);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Officer: ${resp.responding_officer_name}  ·  Date: ${resp.response_date}  ·  Case Status: ${resp.case_status || '—'}`,
        16,
        y + 7
      );
      y += 16;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      const rLines = doc.splitTextToSize(resp.message, pageWidth - 28);
      for (const line of rLines) {
        if (y > pageHeight - 30) {
          doc.addPage();
          stampHeader(doc, branding, logo, request.reference_number);
          y = 45;
        }
        doc.text(line, 14, y);
        y += 4.8;
      }

      y += 5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(11, 31, 58);
      doc.text(`Authorized Signature / Stamp: ${resp.authorized_signature}`, 14, y);
      y += 10;
    }
  }

  // Final verification signature block
  if (y > pageHeight - 34) {
    doc.addPage();
    stampHeader(doc, branding, logo, request.reference_number);
    y = 45;
  }
  y += 4;
  doc.setDrawColor(11, 31, 58);
  doc.line(14, y + 10, 88, y + 10);
  doc.line(pageWidth - 88, y + 10, pageWidth - 14, y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Printed By: ${generatedBy}`, 14, y + 15);
  doc.text(`Official Police Stamp (${branding.systemShortName})`, pageWidth - 88, y + 15);

  stampFootersWithPageNumbers(doc, branding);
  logPdfOrExcelAudit(
    params.token,
    'communications',
    'PDF',
    `Inter-Station Dossier ${request.reference_number}`,
    request.id
  );
  doc.save(`${request.reference_number}-Official-Dossier.pdf`);
}

export function exportExcelReport(params: {
  sheets: Array<{name: string; columns: string[]; rows: Array<Array<string | number | null | undefined>>}>;
  filename: string;
  token?: string;
  module?: string;
  title?: string;
}): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of params.sheets) {
    const aoa = [sheet.columns, ...sheet.rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : c)))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, params.filename.endsWith('.xlsx') ? params.filename : `${params.filename}.xlsx`);
  logPdfOrExcelAudit(params.token, params.module || 'reports', 'EXCEL', params.title || params.filename);
}
