import { createTransactionService } from "../services/transactionService.js";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Builds the HTTP handlers for income or expenses.
// Response shapes match the original API so the existing frontend keeps working.
export function createTransactionController(Model, { label, totalKey, averageKey, recentLimit, fileName }) {
    const service = createTransactionService(Model);

    return {
        async add(req, res) {
            const doc = await service.create(req.user._id, req.valid.body);
            res.status(201).json({ success: true, message: `${label} added successfully!`, data: doc });
        },

        async getAll(req, res) {
            res.json(await service.list(req.user._id));
        },

        async update(req, res) {
            const doc = await service.update(req.user._id, req.valid.params.id, req.valid.body);
            res.json({ success: true, message: `${label} updated successfully.`, data: doc });
        },

        async remove(req, res) {
            await service.remove(req.user._id, req.valid.params.id);
            res.json({ success: true, message: `${label} deleted successfully!` });
        },

        async overview(req, res) {
            const { range } = req.valid.query;
            const o = await service.overview(req.user._id, range, recentLimit);
            res.json({
                success: true,
                data: {
                    [totalKey]: o.total,
                    [averageKey]: o.average,
                    numberOfTransactions: o.count,
                    recentTransactions: o.recent,
                    range,
                },
            });
        },

        async download(req, res) {
            const buffer = await service.exportXlsx(req.user._id, label);
            res.setHeader("Content-Type", XLSX_MIME);
            res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
            res.setHeader("Cache-Control", "no-store");
            res.send(buffer);
        },
    };
}
