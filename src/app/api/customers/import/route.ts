import { NextResponse } from "next/server";
import { denyReadOnlyWrite, getRouteUser, loadWorkspaceForUser, } from "@/lib/supabase/route";
import { withWorkspaceImportLock } from "@/lib/import-lock";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { detectCsvDelimiter, parseCsvDocument } from "@/lib/csv";
import { readJsonObject } from "@/lib/requestValidation";
import { MAX_CSV_IMPORT_BYTES } from "@/lib/inputLimits";
import { safeLog } from "@/lib/security/safeLog";
type ImportIssue = {
    row: number;
    reason: string;
    company: string | null;
    contact: string;
};
type ImportRpcResult = {
    row_number: number;
    lead_id: string | null;
    error_message: string | null;
};
const MAX_ISSUES_RETURNED = 500;
export async function POST(request: Request) {
    const denied = await denyReadOnlyWrite(request);
    if (denied) return denied;
    return withWorkspaceImportLock(request, importCustomers);
}
async function importCustomers(request: Request) {
    const { supabase, user, error, } = await getRouteUser(request);
    if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await checkRateLimit(`customers:import:${user.id}`, { limit: 10, windowMs: 60 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);
    const { workspace } = await loadWorkspaceForUser(supabase, user.id);
    if (!workspace?.id) {
        return NextResponse.json({ error: "Workspace required" }, { status: 403 });
    }
    let requestBytes: number;
    try {
        requestBytes = Buffer.byteLength(await request.clone().text(), "utf8");
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    if (requestBytes > MAX_CSV_IMPORT_BYTES) {
        return NextResponse.json({ error: "CSV payload is too large." }, { status: 413 });
    }
    const body = await readJsonObject(request);
    const csvText = typeof body?.csv === "string" ? body.csv : "";
    if (!csvText.trim()) {
        return NextResponse.json({ error: "csv is required" }, { status: 400 });
    }
    if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_IMPORT_BYTES) {
        return NextResponse.json({ error: "CSV payload is too large." }, { status: 413 });
    }
    /*
     * Remove UTF-8 BOM if present.
     */
    const normalizedCsv = csvText.replace(/^\uFEFF/, "");
    const firstLineEnd = normalizedCsv.search(/[\r\n]/);
    const headerLine = firstLineEnd < 0 ? normalizedCsv : normalizedCsv.slice(0, firstLineEnd);
    const delimiter = detectCsvDelimiter(headerLine);
    let rows: string[][];
    try {
        rows = parseCsvDocument(normalizedCsv, delimiter);
    }
    catch {
        return NextResponse.json({ error: "Invalid CSV: unterminated quoted field" }, { status: 400 });
    }
    if (rows.length < 2) {
        return NextResponse.json({
            inserted: 0,
            skipped: 0,
            message: "No rows found",
            issues: [],
        });
    }
    /*
     * Support both:
     *
     * contact;company;revenue
     *
     * and:
     *
     * contact,company,revenue
     */
    const headers = rows[0].map((header) => header.toLowerCase());
    const headerIndex = (name: string) => headers.indexOf(name);
    /*
     * Customer records are canonical, while
     * completed leads provide the deal history
     * used by the Customers workspace.
     */
    const { data: existingCustomers, error: existingCustomersError } = await supabase
        .from("customers")
        .select("contact, company")
        .eq("workspace_id", workspace.id);
    if (existingCustomersError) {
        safeLog.error("CUSTOMER IMPORT EXISTING CUSTOMERS LOAD ERROR:", existingCustomersError.message);
        return NextResponse.json({ error: "Could not prepare customer import." }, { status: 500 });
    }
    const { data: existingLeads, error: existingLeadsError, } = await supabase
        .from("leads")
        .select("name, company")
        .eq("workspace_id", workspace.id)
        .is("deleted_at", null);
    if (existingLeadsError) {
        safeLog.error("CUSTOMER IMPORT EXISTING LEADS LOAD ERROR:", existingLeadsError.message);
        return NextResponse.json({
            error: "Could not prepare customer import.",
        }, {
            status: 500,
        });
    }
    const knownKeys = new Set([
        ...(existingCustomers || []).map((customer) => `${(customer.contact || "")
            .trim()
            .toLowerCase()}::${(customer.company || "")
            .trim()
            .toLowerCase()}`),
        ...(existingLeads || []).map((lead) => `${(lead.name || "")
        .trim()
        .toLowerCase()}::${(lead.company || "")
        .trim()
        .toLowerCase()}`),
    ]);
    let inserted = 0;
    let skipped = 0;
    const issues: ImportIssue[] = [];
    const addIssue = (issue: ImportIssue) => {
        if (issues.length < MAX_ISSUES_RETURNED) {
            issues.push(issue);
        }
    };
    const candidates: Array<{
        rowNumber: number;
        contact: string;
        company: string;
        revenue: number;
    }> = [];
    for (const [rowIndex, values] of rows.slice(1).entries()) {
        const rowNumber = rowIndex + 2;
        const get = (column: string) => {
            const index = headerIndex(column);
            return index >= 0
                ? values[index] || ""
                : "";
        };
        const company = get("company");
        const contact = get("contact");
        const revenueText = get("revenue");
        const revenue = Number(revenueText || "0");
        if (!contact.trim()) {
            skipped += 1;
            addIssue({
                row: rowNumber,
                reason: "Missing required field: contact",
                company: company.trim(),
                contact: contact.trim(),
            });
            continue;
        }
        if (!Number.isFinite(revenue)) {
            skipped += 1;
            addIssue({
                row: rowNumber,
                reason: "Invalid numeric value: revenue",
                company: company.trim(),
                contact: contact.trim(),
            });
            continue;
        }
        const key = `${contact
            .trim()
            .toLowerCase()}::${company
            .trim()
            .toLowerCase()}`;
        if (knownKeys.has(key)) {
            skipped += 1;
            addIssue({
                row: rowNumber,
                reason: "Duplicate customer (contact + company already exists)",
                company: company.trim(),
                contact: contact.trim(),
            });
            continue;
        }
        candidates.push({
            rowNumber,
            contact: contact.trim(),
            company: company.trim(),
            revenue,
        });
    }

    // Each imported customer creates a lead, customer, and activity row, with
    // workspace RLS and trigger checks on every write. Keep each authenticated
    // PostgREST RPC comfortably below Supabase's 8-second statement timeout.
    const IMPORT_BATCH_SIZE = 20;
    for (let offset = 0; offset < candidates.length; offset += IMPORT_BATCH_SIZE) {
        const batch = candidates.slice(offset, offset + IMPORT_BATCH_SIZE);
        const { data, error: importError } = await supabase.rpc("import_customer_with_activity", {
            p_workspace_id: workspace.id,
            p_user_id: user.id,
            p_rows: batch,
        });
        const rpcResults: ImportRpcResult[] = Array.isArray(data) ? data : [];
        const results = new Map(rpcResults.map((result) => [result.row_number, result]));
        for (const candidate of batch) {
            const result = results.get(candidate.rowNumber);
            if (!importError && result?.lead_id && !result.error_message) {
                inserted += 1;
                knownKeys.add(`${candidate.contact.toLowerCase()}::${candidate.company.toLowerCase()}`);
                continue;
            }
            skipped += 1;
            addIssue({
                row: candidate.rowNumber,
                reason: result?.error_message || importError?.message || "Import returned no result for row.",
                company: candidate.company,
                contact: candidate.contact,
            });
        }
    }
    return NextResponse.json({
        inserted,
        skipped,
        issues,
    });
}
