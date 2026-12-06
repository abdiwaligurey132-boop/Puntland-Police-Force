import {jsPDF} from 'jspdf';
import type {PublicBranding} from '../types.ts';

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

export async function exportOfficialTablePdf(params: {
  branding: PublicBranding;
  title: string;
  subtitle: string;
  generatedBy: string;
  columns: string[];
  rows: string[][];
  filename: string;
}): Promise<void> {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Official Navy Header Band
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(197, 155, 39);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  const logo = await loadLogoDataUrl(params.branding.activeLogo?.file_path);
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
  doc.setFontSize(13);
  doc.text(params.branding.organizationName.toUpperCase(), textStartX, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(212, 175, 55);
  doc.text(params.branding.systemName, textStartX, 20.5);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.5);
  doc.text(`${params.branding.contactAddress}  ·  ${params.branding.contactPhone}`, textStartX, 26.5);

  // Document Title
  let y = 46;
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(params.title, 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(params.subtitle, 14, y);
  y += 5;
  doc.setFontSize(8.5);
  doc.text(
    `Diyaariyay: ${params.generatedBy}   ·   Taariikhda: ${new Date().toLocaleString()}`,
    14,
    y
  );
  y += 7;

  // Table header
  const usableWidth = pageWidth - 28;
  const colWidth = usableWidth / Math.max(1, params.columns.length);
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, usableWidth, 8, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y + 8, pageWidth - 14, y + 8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  params.columns.forEach((col, idx) => {
    doc.text(col.slice(0, 22), 16 + idx * colWidth, y + 5.5);
  });
  y += 10;

  // Table rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const row of params.rows) {
    if (y > pageHeight - 22) {
      doc.addPage();
      y = 20;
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

  // Footer
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dukumeenti Rasmi ah — ${params.branding.organizationName} (${params.branding.systemShortName})`,
    14,
    pageHeight - 10
  );

  doc.save(params.filename);
}

export async function exportOfficialDossierPdf(params: {
  branding: PublicBranding;
  title: string;
  generatedBy: string;
  fields: Array<{label: string; value: string}>;
  notes?: string;
  filename: string;
}): Promise<void> {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(197, 155, 39);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  const logo = await loadLogoDataUrl(params.branding.activeLogo?.file_path);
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
  doc.setFontSize(13);
  doc.text(params.branding.organizationName.toUpperCase(), textStartX, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(212, 175, 55);
  doc.text(params.branding.systemName, textStartX, 20.5);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.5);
  doc.text(`Diyaariyay: ${params.generatedBy} · ${new Date().toLocaleDateString()}`, textStartX, 26.5);

  let y = 48;
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(params.title, 14, y);
  y += 10;

  for (const field of params.fields) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(field.label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(String(field.value || '—').slice(0, 80), 68, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 3, pageWidth - 14, y + 3);
    y += 9;
  }

  if (params.notes) {
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(11, 31, 58);
    doc.text('Faahfaahin & Qoraal:', 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(params.notes, pageWidth - 28);
    doc.text(wrapped, 14, y);
  }

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Diiwaan Rasmi ah — ${params.branding.organizationName} (${params.branding.systemShortName})`,
    14,
    pageHeight - 10
  );

  doc.save(params.filename);
}
