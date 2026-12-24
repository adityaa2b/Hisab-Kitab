import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatMoney } from '../../domain/ledgerMath';
import { Book, CurrencyCode, Party, Transaction } from '../../domain/types';

export function exportPartyStatementPDF(
  book: Book,
  party: Party,
  transactions: Transaction[],
  currency: CurrencyCode
): void {
  const doc = new jsPDF();
  const active = transactions
    .filter((t) => !t.isDeleted && t.partyId === party.id)
    .sort((a, b) => a.date.localeCompare(b.date));

  let gave = 0;
  let got = 0;
  const rows = active.map((tx) => {
    if (tx.type === 'gave') gave += tx.amount;
    if (tx.type === 'got') got += tx.amount;
    return [
      tx.date,
      tx.type === 'gave' ? 'You Gave (Udhar)' : 'You Got (Received)',
      formatMoney(tx.amount, currency),
      tx.paymentMode.toUpperCase(),
      tx.dueDate ?? '-',
      tx.note ?? '-',
    ];
  });

  const net = gave - got;

  doc.setFontSize(18);
  doc.text('HisabKitab — Party Statement', 14, 18);
  doc.setFontSize(11);
  doc.text(`Book: ${book.name}`, 14, 26);
  doc.text(`Party: ${party.name}${party.phone ? ` (${party.phone})` : ''}`, 14, 32);
  doc.text(
    `Summary: Gave ${formatMoney(gave, currency)} | Got ${formatMoney(got, currency)} | Net: ${
      net >= 0 ? `To Receive ${formatMoney(net, currency)}` : `To Pay ${formatMoney(Math.abs(net), currency)}`
    }`,
    14,
    38
  );

  autoTable(doc, {
    startY: 44,
    head: [['Date', 'Type', 'Amount', 'Mode', 'Due Date', 'Note']],
    body: rows,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [15, 118, 110] },
  });

  doc.save(`HisabKitab-${party.name.replace(/\s+/g, '_')}-Statement.pdf`);
}

export function exportExpensesExcel(
  book: Book,
  transactions: Transaction[],
  parties: Party[]
): void {
  const partyMap = new Map(parties.map((p) => [p.id, p.name]));
  const rows = transactions
    .filter((t) => !t.isDeleted)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) => ({
      Date: tx.date,
      Type: tx.type.toUpperCase(),
      Party: tx.partyId ? partyMap.get(tx.partyId) ?? '' : '',
      Category: tx.category ?? '',
      Amount: tx.amount,
      Currency: book.currency,
      PaymentMode: tx.paymentMode.toUpperCase(),
      DueDate: tx.dueDate ?? '',
      Note: tx.note ?? '',
    }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Ledger & Expenses');
  XLSX.writeFile(wb, `HisabKitab-${book.name.replace(/\s+/g, '_')}.xlsx`);
}
