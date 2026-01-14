import PDFDocument from "pdfkit";

export default function buildReviewerAckPdf({ rew_name, field }) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 50 });
        const chunks = [];

        doc.on("data", (c) => chunks.push(c));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        doc.fontSize(18).text("Reviewer Registration Acknowledgement", {
            align: "center",
        });
        doc.moveDown();

        doc.fontSize(12).text(`Dear ${rew_name},`);
        doc.moveDown();

        doc.text(
            "We are pleased to inform you that you have been successfully registered as a Reviewer."
        );
        doc.moveDown();

        doc.text(`Qualification / Field: ${field}`);
        doc.moveDown();

        doc.text("Thank you for joining us.");
        doc.moveDown(2);

        doc.text("Sincerely,");
        doc.text("BOS Medicine");

        doc.end();
    });
}
