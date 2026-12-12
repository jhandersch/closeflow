"use client";
import { translateText } from "@/lib/i18n";
import { translateFollowUpTaskTitle } from "@/lib/leadNextAction";
import { toDisplayMessage } from "@/lib/apiError";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import PaginationControls from "@/components/PaginationControls";
import { safeLog } from "@/lib/security/safeLog";
type SearchResult = {
    id: string;
    title: string;
    subtitle: string;
    href: string;
};
const PAGE_SIZE = 50;

export default function SearchPage() {
    const searchParams = useSearchParams();
    const [query, setQuery] = useState(searchParams.get("q") || "");
    const [leads, setLeads] = useState<SearchResult[]>([]);
    const [customers, setCustomers] = useState<SearchResult[]>([]);
    const [tasks, setTasks] = useState<SearchResult[]>([]);
    const [pageResults, setPageResults] = useState<SearchResult[]>([]);
    const [leadsPage, setLeadsPage] = useState(1);
    const [customersPage, setCustomersPage] = useState(1);
    const [tasksPage, setTasksPage] = useState(1);
    const [pagesPage, setPagesPage] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const q = query.trim();
        if (q.length < 2) {
            setLeads([]);
            setCustomers([]);
            setTasks([]);
            setPageResults([]);
            setError(null);
            return;
        }
        const controller = new AbortController();
        const run = async () => {
            try {
                setLoading(true);
                setError(null);
                const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
                    signal: controller.signal,
                    credentials: "include",
                });
                if (controller.signal.aborted) {
                    return;
                }
                const data = await response.json() as {
                    error?: string;
                    leads?: SearchResult[];
                    customers?: SearchResult[];
                    tasks?: SearchResult[];
                    pages?: SearchResult[];
                };
                if (!response.ok) {
                    throw new Error(data.error || "Could not complete search");
                }
                setLeads(data.leads ?? []);
                setCustomers(data.customers ?? []);
                setTasks(data.tasks ?? []);
                setPageResults(data.pages ?? []);
            }
            catch (error: any) {
                if (error.name === "AbortError") {
                    return;
                }
                safeLog.error("Search failed:", error);
                setError(toDisplayMessage(error, "Could not complete search"));
            }
            finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };
        void run();
        return () => controller.abort();
    }, [query]);
    const total = leads.length + customers.length + tasks.length + pageResults.length;
    const visibleResults = (results: SearchResult[], page: number) =>
        results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return (<AuthGuard>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-cyan-400">{translateText("Search")}</p>
          <h1 className="mt-2 text-3xl font-bold text-foreground">{translateText("Find records across CloseFlow")}</h1>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-surface-1 px-5 py-3 focus-within:border-foreground/35">
          <span className="text-xs uppercase tracking-[0.3em] text-foreground/40">{translateText("Search")}</span>
          <input autoFocus value={query} onChange={(e) => {
              setQuery(e.target.value);
              setLeadsPage(1);
              setCustomersPage(1);
              setTasksPage(1);
              setPagesPage(1);
          }} placeholder={translateText("Search leads, customers, tasks, and pages...")} className="w-full bg-transparent text-foreground outline-none focus-visible:outline-none placeholder:text-foreground/40"/>
          {loading ? <span className="text-xs text-foreground/45">{translateText("Search...")}</span> : null}
        </div>

        {error ? <p className="text-sm text-rose-300">{translateText(error)}</p> : null}

        {query.trim().length >= 2 && !loading && !error && total === 0 ? (<p className="text-sm text-foreground/55">{translateText('No results found for "{query}".').replace("{query}", query.trim())}</p>) : null}

        {leads.length > 0 ? (<section>
            <p className="mb-3 text-xs uppercase tracking-[0.3em] text-foreground/50">{translateText("Active Leads")} ({leads.length})</p>
            <div className="grid gap-2 sm:grid-cols-2">
                            {visibleResults(leads, leadsPage).map((lead) => (<Link key={lead.id} href={lead.href} className="rounded-2xl border border-border-subtle bg-surface-1 p-4 transition hover:bg-foreground/5">
                                    <p className="font-semibold text-foreground">{lead.title}</p>
                                    <p className="mt-0.5 text-sm text-foreground/55">{lead.subtitle}</p>
                </Link>))}
            </div>
            <PaginationControls page={leadsPage} pageSize={PAGE_SIZE} totalItems={leads.length} label="leads" onPageChange={setLeadsPage}/>
          </section>) : null}

                {customers.length > 0 ? (<section>
                        <p className="mb-3 text-xs uppercase tracking-[0.3em] text-foreground/50">{translateText("Customers")} ({customers.length})</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {visibleResults(customers, customersPage).map((customer) => (<Link key={customer.id} href={customer.href} className="rounded-2xl border border-border-subtle bg-surface-1 p-4 transition hover:bg-foreground/5">
                                    <p className="font-semibold text-foreground">{customer.title}</p>
                                    <p className="mt-0.5 text-sm text-foreground/55">{customer.subtitle}</p>
                                </Link>))}
                        </div>
                        <PaginationControls page={customersPage} pageSize={PAGE_SIZE} totalItems={customers.length} label="customers" onPageChange={setCustomersPage}/>
                    </section>) : null}

        {tasks.length > 0 ? (<section>
            <p className="mb-3 text-xs uppercase tracking-[0.3em] text-foreground/50">{translateText("Tasks")} ({tasks.length})</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {visibleResults(tasks, tasksPage).map((task) => (<Link key={task.id} href={task.href} className="rounded-2xl border border-border-subtle bg-surface-1 p-4 transition hover:bg-foreground/5">
                  <p className="font-semibold text-foreground">{translateFollowUpTaskTitle(task.title)}</p>
                  <p className="mt-0.5 text-xs text-foreground/50">{task.subtitle}</p>
                </Link>))}
            </div>
            <PaginationControls page={tasksPage} pageSize={PAGE_SIZE} totalItems={tasks.length} label="tasks" onPageChange={setTasksPage}/>
          </section>) : null}

        {pageResults.length > 0 ? (<section>
            <p className="mb-3 text-xs uppercase tracking-[0.3em] text-foreground/50">{translateText("Pages")} ({pageResults.length})</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {visibleResults(pageResults, pagesPage).map((page) => (<Link key={page.href} href={page.href} className="rounded-2xl border border-border-subtle bg-surface-1 p-4 transition hover:bg-foreground/5">
                  <p className="font-semibold text-foreground">{page.title}</p>
                  <p className="mt-0.5 text-xs text-foreground/50">{page.subtitle}</p>
                </Link>))}
            </div>
            <PaginationControls page={pagesPage} pageSize={PAGE_SIZE} totalItems={pageResults.length} label="pages" onPageChange={setPagesPage}/>
          </section>) : null}

        {query.trim().length < 2 ? (<div className="rounded-2xl border border-border-subtle bg-surface-1 p-8 text-center text-sm text-foreground/50">
            {translateText("Type at least 2 characters to search.")}
          </div>) : null}
      </div>
    </AuthGuard>);
}
