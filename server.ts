import express from "express";
import { createServer as createViteServer } from "vite";
import PDFDocument from "pdfkit";
import path from "path";
import QRCode from "qrcode";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for PDF Generation
  app.post("/api/generate-receipt", async (req, res) => {
    const { transaction, company, relatedCompany } = req.body;

    const doc = new PDFDocument({ margin: 50 });
    let filename = `receipt-${transaction.receiptNumber || transaction.id}.pdf`;
    
    res.setHeader('Content-disposition', 'attachment; filename="' + filename + '"');
    res.setHeader('Content-type', 'application/pdf');

    // Helper for currency
    const formatCurrency = (num: number) => `${num.toLocaleString()} SSP`;

    // Title based on type
    const titles: Record<string, string> = {
      income: 'INCOME RECEIPT',
      expense: 'EXPENSE RECEIPT',
      transfer_out: 'TRANSFER RECEIPT',
      transfer_in: 'TRANSFER RECEIPT',
      loan_out: 'LOAN RECEIPT',
      loan_in: 'LOAN RECEIPT',
      repayment_out: 'REPAYMENT RECEIPT',
      repayment_in: 'REPAYMENT RECEIPT'
    };

    const title = titles[transaction.type] || 'TRANSACTION RECEIPT';

    // --- Header ---
    doc.fontSize(24).font('Helvetica-Bold').text(company.name, { align: 'left' });
    doc.fontSize(10).font('Helvetica').text('Official Financial Document', { align: 'left' });
    doc.moveUp();
    doc.fontSize(16).font('Helvetica-Bold').text(title, { align: 'right' });
    doc.fontSize(10).font('Helvetica').text(`Receipt No: ${transaction.receiptNumber || 'N/A'}`, { align: 'right' });
    doc.moveDown();

    // Company Info
    doc.fontSize(10).font('Helvetica-Bold').text('Company Information:');
    doc.font('Helvetica').text(`Address: Juba, South Sudan`);
    doc.text(`Phone: +211 920 000 000`);
    doc.text(`Email: contact@${company.name.toLowerCase().replace(/\s+/g, '')}.com`);
    doc.moveDown();

    // Horizontal Line
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown();

    // --- Transaction Parties ---
    const startY = doc.y;
    doc.fontSize(10).font('Helvetica-Bold').text('FROM:', 50, startY);
    doc.font('Helvetica').text(transaction.type.includes('in') ? (relatedCompany?.name || 'External') : company.name, 50, doc.y);
    
    doc.fontSize(10).font('Helvetica-Bold').text('TO:', 300, startY);
    doc.font('Helvetica').text(transaction.type.includes('out') ? (relatedCompany?.name || 'External') : company.name, 300, doc.y);
    doc.moveDown(2);

    // --- Transaction Details ---
    doc.fontSize(12).font('Helvetica-Bold').text('Transaction Details', 50);
    doc.moveDown(0.5);
    
    const tableTop = doc.y;
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Description', 50, tableTop);
    doc.text('Category', 250, tableTop);
    doc.text('Date', 400, tableTop);
    doc.text('Amount', 500, tableTop, { align: 'right' });
    
    doc.moveTo(50, doc.y + 2).lineTo(550, doc.y + 2).stroke();
    doc.moveDown();

    doc.font('Helvetica');
    const rowY = doc.y;
    doc.text(transaction.description, 50, rowY, { width: 180 });
    doc.text(transaction.categoryName || 'General', 250, rowY);
    doc.text(new Date(transaction.date).toLocaleDateString(), 400, rowY);
    doc.font('Helvetica-Bold').text(formatCurrency(transaction.amount), 500, rowY, { align: 'right' });
    
    doc.moveDown(2);

    // --- Balance Summary ---
    const summaryX = 350;
    doc.fontSize(10).font('Helvetica');
    doc.text('Previous Balance:', summaryX);
    doc.moveUp();
    doc.text(transaction.previousBalance !== undefined ? formatCurrency(transaction.previousBalance) : 'N/A', 500, doc.y, { align: 'right' });
    
    doc.text('Transaction Amount:', summaryX);
    doc.moveUp();
    doc.text(formatCurrency(transaction.amount), 500, doc.y, { align: 'right' });
    
    doc.moveTo(summaryX, doc.y + 2).lineTo(550, doc.y + 2).stroke();
    doc.moveDown(0.5);
    
    doc.fontSize(12).font('Helvetica-Bold').text('New Balance:', summaryX);
    doc.moveUp();
    doc.text(transaction.newBalance !== undefined ? formatCurrency(transaction.newBalance) : 'N/A', 500, doc.y, { align: 'right' });
    
    doc.moveDown(3);

    // --- Signatures ---
    const sigY = doc.y;
    doc.fontSize(10).font('Helvetica');
    
    doc.moveTo(50, sigY).lineTo(200, sigY).stroke();
    doc.text('Recorded By', 50, sigY + 5);
    doc.text(transaction.userName || 'System', 50, sigY + 20);

    doc.moveTo(350, sigY).lineTo(500, sigY).stroke();
    doc.text('Approved By / Signature', 350, sigY + 5);
    
    // --- QR Code ---
    try {
      const appUrl = process.env.APP_URL || 'https://cashflow-pro.run.app';
      const qrData = `${appUrl}/verify/${transaction.id}`;
      const qrImage = await QRCode.toDataURL(qrData);
      doc.image(qrImage, 480, 50, { width: 70 });
      doc.fontSize(8).text('Scan to Verify', 480, 125, { align: 'center', width: 70 });
    } catch (err) {
      console.error('QR Code generation failed', err);
    }

    // --- Footer ---
    const footerY = 750;
    doc.fontSize(8).font('Helvetica').fillColor('grey')
      .text('CASHFLOW PRO - Financial Management System', 50, footerY, { align: 'center' })
      .text(`Generated on: ${new Date().toLocaleString()} | Transaction ID: ${transaction.id}`, 50, footerY + 12, { align: 'center' });

    doc.pipe(res);
    doc.end();
  });

  // API Route for Full Report Generation
  app.post("/api/generate-report", (req, res) => {
    const { companies, transactions, loans, title } = req.body;

    const doc = new PDFDocument({ margin: 50 });
    let filename = `report-${Date.now()}.pdf`;
    
    res.setHeader('Content-disposition', 'attachment; filename="' + filename + '"');
    res.setHeader('Content-type', 'application/pdf');

    // Header
    doc.fontSize(24).font('Helvetica-Bold').text('CASHFLOW PRO - GROUP REPORT', { align: 'center' });
    doc.fontSize(12).font('Helvetica').text(title || 'Consolidated Financial Statement', { align: 'center' });
    doc.text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(2);

    // Group Summary
    doc.fontSize(16).font('Helvetica-Bold').text('GROUP SUMMARY');
    doc.fontSize(12).font('Helvetica').text(`Total Group Liquidity: ${companies.reduce((s: any, c: any) => s + c.balance, 0).toLocaleString()} SSP`);
    doc.text(`Total Outstanding Loans: ${loans.reduce((s: any, l: any) => s + l.outstandingAmount, 0).toLocaleString()} SSP`);
    doc.text(`Total Transaction Volume: ${transactions.length} records`);
    doc.moveDown();

    // Company Balances
    doc.fontSize(16).font('Helvetica-Bold').text('COMPANY BALANCES');
    companies.forEach((c: any) => {
      doc.fontSize(12).font('Helvetica').text(`${c.name}: ${c.balance.toLocaleString()} SSP`);
    });
    doc.moveDown();

    // Inter-Company Loans
    doc.fontSize(16).font('Helvetica-Bold').text('INTER-COMPANY LOANS');
    loans.filter((l: any) => l.outstandingAmount > 0).forEach((l: any) => {
      const lender = companies.find((c: any) => c.id === l.lenderId)?.name || 'Unknown';
      const borrower = companies.find((c: any) => c.id === l.borrowerId)?.name || 'Unknown';
      doc.fontSize(12).font('Helvetica').text(`${lender} -> ${borrower}: ${l.outstandingAmount.toLocaleString()} SSP`);
    });
    doc.moveDown();

    // Footer
    doc.fontSize(10).text('------------------------------------------', { align: 'center' });
    doc.text('End of Report', { align: 'center' });

    doc.pipe(res);
    doc.end();
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
