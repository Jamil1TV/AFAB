package com.afab.ai.studio.service;

import com.afab.ai.dto.AiDecisionLabDTOs.MonthlyProjectionRowDTO;
import com.afab.ai.dto.AiDecisionLabDTOs.SensitivityDriverDTO;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Generates auditable CSV (RFC 4180 + formula sanitization), OOXML XLSX multi-sheet workbooks,
 * and OpenPDF executive reports for completed Decision Flow Studio runs.
 */
@Service
public class DecisionStudioExportService {

    public record ExportedFile(byte[] bytes, String filename, String contentType) {}

    private final DecisionStudioService studioService;
    private final DecisionStudioRunService runService;

    public DecisionStudioExportService(DecisionStudioService studioService, DecisionStudioRunService runService) {
        this.studioService = studioService;
        this.runService = runService;
    }

    public ExportedFile exportRun(String userEmail, UUID studioId, ExportStudioRequest req) {
        StudioDetailDTO studio = studioService.getStudio(userEmail, studioId);
        StudioRunDTO run = req != null && req.runId() != null
                ? runService.getRun(userEmail, studioId, req.runId())
                : studio.latestRun();

        if (run == null || run.result() == null) {
            throw new IllegalStateException("No completed studio simulation run available to export.");
        }
        List<StudioNodeTraceDTO> trace = runService.getRunTrace(userEmail, studioId, run.id());
        String fmt = req != null && req.format() != null ? req.format().trim().toUpperCase(Locale.ROOT) : "CSV";
        String safeSlug = sanitizeFilename(studio.name());

        return switch (fmt) {
            case "XLSX" -> new ExportedFile(
                    buildXlsx(studio, run, trace),
                    safeSlug + "-decision-studio.xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            );
            case "PDF" -> new ExportedFile(
                    buildPdf(studio, run, trace),
                    safeSlug + "-decision-studio.pdf",
                    "application/pdf"
            );
            default -> new ExportedFile(
                    buildCsv(studio, run),
                    safeSlug + "-decision-studio.csv",
                    "text/csv; charset=utf-8"
            );
        };
    }

    private byte[] buildCsv(StudioDetailDTO studio, StudioRunDTO run) {
        StringBuilder sb = new StringBuilder();
        sb.append('\uFEFF'); // UTF-8 BOM for Excel AR/EN compatibility
        sb.append("Studio,Variant,BaseCurrency,Verdict,Seed,Paths,Month,BaselineInflow,BaselineOutflow,BaselineNet,CumulativeBaseline,ScenarioInflow,ScenarioOutflow,ScenarioNet,CumulativeScenario,Conservative,Optimistic,MC_P10,MC_P50,MC_P90\r\n");

        StudioRunResultPayloadDTO res = run.result();
        for (MonthlyProjectionRowDTO row : res.monthlyProjections()) {
            sb.append(csvCell(studio.name())).append(',')
              .append(csvCell(run.variantName())).append(',')
              .append(csvCell(run.baseCurrency())).append(',')
              .append(csvCell(res.verdict())).append(',')
              .append(run.monteCarloSeed()).append(',')
              .append(run.monteCarloPaths()).append(',')
              .append(csvCell(row.month())).append(',')
              .append(row.baselineInflow()).append(',')
              .append(row.baselineOutflow()).append(',')
              .append(row.baselineNet()).append(',')
              .append(row.cumulativeBaseline()).append(',')
              .append(row.scenarioInflow()).append(',')
              .append(row.scenarioOutflow()).append(',')
              .append(row.scenarioNet()).append(',')
              .append(row.cumulativeScenario()).append(',')
              .append(row.conservativeCumulative()).append(',')
              .append(row.optimisticCumulative()).append(',')
              .append(row.mcP10Cumulative()).append(',')
              .append(row.mcP50Cumulative()).append(',')
              .append(row.mcP90Cumulative()).append("\r\n");
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private byte[] buildPdf(StudioDetailDTO studio, StudioRunDTO run, List<StudioNodeTraceDTO> trace) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4.rotate(), 32, 32, 32, 32);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16, new Color(30, 27, 75));
            Font hFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, new Color(55, 48, 163));
            Font bodyFont = FontFactory.getFont(FontFactory.HELVETICA, 9, Color.DARK_GRAY);
            Font smallFont = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 8, Color.GRAY);

            doc.add(new Paragraph("AFAB Decision Flow Studio — Executive Report", titleFont));
            doc.add(new Paragraph("Model: " + studio.name()
                    + "   |   Variant: " + run.variantName()
                    + "   |   Currency: " + run.baseCurrency()
                    + "   |   Seed: " + run.monteCarloSeed() + " (" + run.monteCarloPaths() + " paths)", bodyFont));
            doc.add(new Paragraph("Snapshot Timestamp: " + (run.snapshotMetadata() != null ? run.snapshotMetadata().snapshotTimestamp() : run.createdAt()), smallFont));
            doc.add(Chunk.NEWLINE);

            StudioRunResultPayloadDTO res = run.result();
            PdfPTable kpiTbl = new PdfPTable(4);
            kpiTbl.setWidthPercentage(100);
            addHeaderCell(kpiTbl, "Verdict");
            addHeaderCell(kpiTbl, "Ending Scenario");
            addHeaderCell(kpiTbl, "Net Impact vs Baseline");
            addHeaderCell(kpiTbl, "Lowest Cash / Deficit Risk");
            kpiTbl.addCell(new Phrase(res.verdict(), bodyFont));
            kpiTbl.addCell(new Phrase(res.endingScenario() + " " + run.baseCurrency(), bodyFont));
            kpiTbl.addCell(new Phrase(res.netScenarioImpact() + " " + run.baseCurrency(), bodyFont));
            kpiTbl.addCell(new Phrase(res.lowestCashPoint() + " (" + res.lowestCashMonth() + ") / " + res.deficitProbabilityPct() + "%", bodyFont));
            doc.add(kpiTbl);
            doc.add(Chunk.NEWLINE);

            doc.add(new Paragraph("Monthly Cashflow & Monte Carlo Bands", hFont));
            PdfPTable table = new PdfPTable(8);
            table.setWidthPercentage(100);
            for (String col : List.of("Month", "Base Net", "Scen In", "Scen Out", "Scen Net", "Cumul Scen", "MC P10", "MC P90")) {
                addHeaderCell(table, col);
            }
            for (MonthlyProjectionRowDTO r : res.monthlyProjections()) {
                table.addCell(new Phrase(r.month(), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.baselineNet()), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.scenarioInflow()), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.scenarioOutflow()), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.scenarioNet()), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.cumulativeScenario()), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.mcP10Cumulative()), bodyFont));
                table.addCell(new Phrase(String.valueOf(r.mcP90Cumulative()), bodyFont));
            }
            doc.add(table);
            doc.add(Chunk.NEWLINE);

            if (res.sensitivityDrivers() != null && !res.sensitivityDrivers().isEmpty()) {
                doc.add(new Paragraph("Top Sensitivity Drivers", hFont));
                for (SensitivityDriverDTO d : res.sensitivityDrivers()) {
                    doc.add(new Paragraph("• " + d.label() + ": downside " + d.downsideImpactEndingCash()
                            + ", upside " + d.upsideImpactEndingCash() + " " + run.baseCurrency(), bodyFont));
                }
                doc.add(Chunk.NEWLINE);
            }

            if (res.aiExecutiveBrief() != null && !res.aiExecutiveBrief().isBlank()) {
                doc.add(new Paragraph("AI Narrative Summary", hFont));
                doc.add(new Paragraph(res.aiExecutiveBrief(), bodyFont));
                doc.add(Chunk.NEWLINE);
            }

            if (run.snapshotMetadata() != null) {
                doc.add(new Paragraph("Coverage: " + run.snapshotMetadata().dataCoverageNote(), smallFont));
                doc.add(new Paragraph("Disclaimer: " + run.snapshotMetadata().disclaimer(), smallFont));
            }
            doc.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Failed to generate Studio PDF export", e);
        }
    }

    private byte[] buildXlsx(StudioDetailDTO studio, StudioRunDTO run, List<StudioNodeTraceDTO> trace) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
             ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {

            writeZipEntry(zos, "[Content_Types].xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                            + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                            + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                            + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                            + "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
                            + "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                            + "<Override PartName=\"/xl/worksheets/sheet2.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                            + "</Types>");

            writeZipEntry(zos, "_rels/.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                            + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                            + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/>"
                            + "</Relationships>");

            writeZipEntry(zos, "xl/workbook.xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                            + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" "
                            + "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                            + "<sheets>"
                            + "<sheet name=\"Projections\" sheetId=\"1\" r:id=\"rId1\"/>"
                            + "<sheet name=\"ExecutionTrace\" sheetId=\"2\" r:id=\"rId2\"/>"
                            + "</sheets></workbook>");

            writeZipEntry(zos, "xl/_rels/workbook.xml.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                            + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                            + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/>"
                            + "<Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet2.xml\"/>"
                            + "</Relationships>");

            // Sheet 1: Summary + Projections
            StringBuilder s1 = new StringBuilder();
            s1.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>")
              .append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>");
            s1.append(xmlRow(1, List.of("Studio", studio.name(), "Currency", run.baseCurrency(), "Verdict", run.result().verdict(), "Seed", String.valueOf(run.monteCarloSeed()))));
            s1.append(xmlRow(2, List.of("Month", "BaseInflow", "BaseOutflow", "ScenInflow", "ScenOutflow", "CumulScenario", "MC_P10", "MC_P50", "MC_P90")));
            int rowIdx = 3;
            for (MonthlyProjectionRowDTO r : run.result().monthlyProjections()) {
                s1.append(xmlRow(rowIdx++, List.of(
                        r.month(), r.baselineInflow().toPlainString(), r.baselineOutflow().toPlainString(),
                        r.scenarioInflow().toPlainString(), r.scenarioOutflow().toPlainString(),
                        r.cumulativeScenario().toPlainString(), r.mcP10Cumulative().toPlainString(),
                        r.mcP50Cumulative().toPlainString(), r.mcP90Cumulative().toPlainString()
                )));
            }
            s1.append("</sheetData></worksheet>");
            writeZipEntry(zos, "xl/worksheets/sheet1.xml", s1.toString());

            // Sheet 2: Audit Node Trace
            StringBuilder s2 = new StringBuilder();
            s2.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>")
              .append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>");
            s2.append(xmlRow(1, List.of("Order", "NodeId", "Type", "Label", "Status", "Formula", "DurationMs")));
            int trIdx = 2;
            for (StudioNodeTraceDTO t : trace) {
                s2.append(xmlRow(trIdx++, List.of(
                        String.valueOf(t.executionOrder()), t.nodeId(), t.nodeType(),
                        t.nodeLabel() != null ? t.nodeLabel() : "", t.status(),
                        t.formulaDescription() != null ? t.formulaDescription() : "",
                        String.valueOf(t.durationMs())
                )));
            }
            s2.append("</sheetData></worksheet>");
            writeZipEntry(zos, "xl/worksheets/sheet2.xml", s2.toString());

            zos.finish();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Failed to build Studio XLSX workbook", e);
        }
    }

    private String xmlRow(int rowNum, List<String> cells) {
        StringBuilder sb = new StringBuilder("<row r=\"").append(rowNum).append("\">");
        for (int i = 0; i < cells.size(); i++) {
            String colRef = colName(i) + rowNum;
            String raw = neutralizeSpreadsheetFormula(cells.get(i));
            sb.append("<c r=\"").append(colRef).append("\" t=\"inlineStr\"><is><t>")
              .append(escapeXml(raw)).append("</t></is></c>");
        }
        sb.append("</row>");
        return sb.toString();
    }

    private String colName(int idx) {
        return String.valueOf((char) ('A' + (idx % 26)));
    }

    private String escapeXml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&apos;");
    }

    private void writeZipEntry(ZipOutputStream zos, String path, String content) throws Exception {
        zos.putNextEntry(new ZipEntry(path));
        zos.write(content.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }

    private void addHeaderCell(PdfPTable t, String text) {
        PdfPCell c = new PdfPCell(new Phrase(text, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.WHITE)));
        c.setBackgroundColor(new Color(49, 46, 129));
        c.setPadding(5);
        t.addCell(c);
    }

    private String csvCell(String val) {
        if (val == null) return "";
        String safe = neutralizeSpreadsheetFormula(val);
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    private String neutralizeSpreadsheetFormula(String val) {
        if (val == null || val.isEmpty()) return "";
        char c = val.charAt(0);
        if (c == '=' || c == '+' || c == '-' || c == '@') {
            // Keep clean negative numbers readable while neutralizing text formula payloads
            if (c == '-' && val.matches("^-?\\d+(\\.\\d+)?$")) return val;
            return "'" + val;
        }
        return val;
    }

    private String sanitizeFilename(String name) {
        String base = name != null ? name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-") : "afab-studio";
        base = base.replaceAll("^-+|-+$", "");
        return base.isEmpty() ? "afab-studio" : base.substring(0, Math.min(48, base.length()));
    }
}
