"use client";
import { getIntlLocale, translateText  } from "@/lib/i18n";
import { translateFollowUpTaskTitle } from "@/lib/leadNextAction";

import { toDisplayMessage } from "@/lib/apiError";
import { appConfirm } from "@/lib/dialogs";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import AuthGuard from "@/components/AuthGuard";
import { supabase } from "@/lib/supabase/client";
import { safeLog } from "@/lib/security/safeLog";

type DeletedLead = {
  id: string;
  name: string;
  company: string | null;
  status: string;
  deleted_at: string | null;
};

type DeletedTask = {
  id: string;
  lead_id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
  deleted_at: string | null;
};

type DeletedCustomer = {
  key: string;
  company: string;
  isPrivate: boolean;
  contacts: string[];
  deals: number;
  leadIds: string[];
  deleted_at: string | null;
};

type DeletedCalendarEvent = {
  id: string;
  lead_id: string | null;
  title: string;
  description: string | null;
  scheduled_at: string;
  deleted_at: string;
};

const DEFAULT_TIMEZONE = "Europe/Berlin";

const formatDateTime = (value: string, timeZone: string) => {
  return new Intl.DateTimeFormat(getIntlLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
};

const formatDate = (value: string, timeZone: string) => {
  return new Intl.DateTimeFormat(getIntlLocale(), {
    dateStyle: "medium",
    timeZone,
  }).format(new Date(value));
};

const isValidTimeZone = (value: string) => {
  try {
    Intl.DateTimeFormat(getIntlLocale(), {
      timeZone: value,
    });
    return true;
  } catch {
    return false;
  }
};

export default function TrashPage() {
  const [leads, setLeads] = useState<DeletedLead[]>([]);
  const [tasks, setTasks] = useState<DeletedTask[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<DeletedCalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoringCustomerKey, setRestoringCustomerKey] =
    useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);

  const loadTimezone = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const storedTimezone =
      typeof user?.user_metadata?.timezone === "string"
        ? user.user_metadata.timezone
        : DEFAULT_TIMEZONE;

    setTimezone(
      isValidTimeZone(storedTimezone)
        ? storedTimezone
        : DEFAULT_TIMEZONE
    );
  };

  const loadTrash = async () => {
    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLeads([]);
        setTasks([]);
        return;
      }

      const [
        { data: leadData, error: leadError },
        { data: taskData, error: taskError },
      ] = await Promise.all([
        supabase
          .from("leads")
          .select("id, name, company, status, deleted_at")
          .eq("user_id", user.id)
          .not("deleted_at", "is", null)
          .order("deleted_at", { ascending: false }),
        supabase
          .from("tasks")
          .select(
            "id, lead_id, title, due_date, completed, deleted_at"
          )
          .eq("user_id", user.id)
          .not("deleted_at", "is", null)
          .order("deleted_at", { ascending: false }),
      ]);

      if (leadError) {
        throw leadError;
      }

      if (taskError) {
        throw taskError;
      }

      const calendarResponse = await fetch("/api/calendar/events?trash=true", {
        credentials: "include",
      });
      const calendarResult = await calendarResponse.json().catch(() => null);
      if (!calendarResponse.ok) {
        throw new Error(calendarResult?.error || "Could not load deleted calendar events");
      }

      setLeads((leadData ?? []) as DeletedLead[]);
      setTasks((taskData ?? []) as DeletedTask[]);
      setCalendarEvents((calendarResult?.events ?? []) as DeletedCalendarEvent[]);
    } catch (error) {
      safeLog.error("Trash load error:", error);
      toast.error(translateText("Could not load trash"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTimezone();
    void loadTrash();
  }, []);

  const customerGroups = useMemo<DeletedCustomer[]>(() => {
    const groups = new Map<string, DeletedCustomer>();

    for (const lead of leads) {
      if (lead.status !== "won" && lead.status !== "lost") {
        continue;
      }

      const company = (lead.company || "").trim();
      const isPrivate = !company;
      const key = isPrivate
        ? `private:${lead.id}`
        : `company:${company.toLowerCase()}`;

      const existing = groups.get(key);

      if (!existing) {
        groups.set(key, {
          key,
          company: isPrivate
            ? lead.name || "Private customer"
            : company,
          isPrivate,
          contacts: lead.name ? [lead.name] : [],
          deals: 1,
          leadIds: [lead.id],
          deleted_at: lead.deleted_at,
        });
        continue;
      }

      existing.deals += 1;
      existing.leadIds.push(lead.id);

      if (
        lead.name &&
        !existing.contacts.includes(lead.name)
      ) {
        existing.contacts.push(lead.name);
      }

      if (
        lead.deleted_at &&
        (!existing.deleted_at ||
          new Date(lead.deleted_at).getTime() >
            new Date(existing.deleted_at).getTime())
      ) {
        existing.deleted_at = lead.deleted_at;
      }
    }

    return Array.from(groups.values());
  }, [leads]);

  const deletedLeadItems = useMemo(
    () =>
      leads.filter(
        (lead) =>
          lead.status !== "won" &&
          lead.status !== "lost"
      ),
    [leads]
  );

  const restoreLead = async (leadId: string) => {
    setRestoringId(leadId);

    try {
      const response = await fetch(
        `/api/leads?id=${leadId}`,
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || "Could not restore lead"
        );
      }

      setLeads((current) =>
        current.filter((lead) => lead.id !== leadId)
      );
      setTasks((current) => current.filter((task) => task.lead_id !== leadId));
      setCalendarEvents((current) => current.filter((event) => event.lead_id !== leadId));

      toast.success(translateText("Lead restored"));
    } catch (error) {
      safeLog.error("Restore lead error:", error);

      toast.error(toDisplayMessage(error, "Could not restore lead"));
    } finally {
      setRestoringId(null);
    }
  };

  const restoreCustomer = async (
    customer: DeletedCustomer
  ) => {
    setRestoringCustomerKey(customer.key);

    try {
      for (const leadId of customer.leadIds) {
        const response = await fetch(
          `/api/leads?id=${leadId}`,
          {
            method: "PATCH",
            credentials: "include",
          }
        );

        const result = await response
          .json()
          .catch(() => null);

        if (!response.ok) {
          throw new Error(
            result?.error ||
              `Could not restore customer ${customer.company}`
          );
        }
      }

      const restoredIds = new Set(customer.leadIds);

      setLeads((current) =>
        current.filter(
          (lead) => !restoredIds.has(lead.id)
        )
      );
      setTasks((current) => current.filter((task) => !restoredIds.has(task.lead_id)));
      setCalendarEvents((current) => current.filter((event) => !event.lead_id || !restoredIds.has(event.lead_id)));

      toast.success(translateText("Customer restored"));
    } catch (error) {
      safeLog.error("Restore customer error:", error);

      toast.error(toDisplayMessage(error, "Could not restore customer"));
    } finally {
      setRestoringCustomerKey(null);
    }
  };

  const restoreTask = async (taskId: string) => {
    setRestoringId(taskId);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error(translateText("Please sign in again."));
      }

      const {
        data: restoredTask,
        error,
      } = await supabase
        .from("tasks")
        .update({
          deleted_at: null,
          deleted_with_lead: false,
        })
        .eq("id", taskId)
        .eq("user_id", user.id)
        .not("deleted_at", "is", null)
        .select("id")
        .maybeSingle();

      if (error || !restoredTask) {
        throw (
          error || new Error(translateText("Could not restore task"))
        );
      }

      setTasks((current) =>
        current.filter((task) => task.id !== taskId)
      );

      toast.success(translateText("Task restored"));
    } catch (error) {
      safeLog.error("Restore task error:", error);

      toast.error(toDisplayMessage(error, "Could not restore task"));
    } finally {
      setRestoringId(null);
    }
  };

  const restoreCalendarEvent = async (eventId: string) => {
    setRestoringId(eventId);
    try {
      const response = await fetch(`/api/calendar/events/restore?id=${encodeURIComponent(eventId)}`, {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || "Could not restore calendar event");
      }
      setCalendarEvents((current) => current.filter((event) => event.id !== eventId));
      toast.success(translateText("Calendar event restored"));
    } catch (error) {
      toast.error(toDisplayMessage(error, "Could not restore calendar event"));
    } finally {
      setRestoringId(null);
    }
  };

  const emptyTrash = async () => {
    if (
      !await appConfirm(
        translateText("Permanently delete all items in the trash? This cannot be undone.")
      )
    ) {
      return;
    }

    setEmptying(true);

    try {
      const response = await fetch(
        "/api/leads/trash",
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const result = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || "Could not empty trash"
        );
      }

      setLeads([]);
      setTasks([]);
      setCalendarEvents([]);

      toast.success(
        `${(result?.deletedLeads ?? 0) + (result?.deletedTasks ?? 0) + (result?.deletedCalendarEvents ?? 0)} item(s) permanently deleted`
      );
    } catch (error) {
      safeLog.error("Empty trash error:", error);

      toast.error(toDisplayMessage(error, "Could not empty trash"));
    } finally {
      setEmptying(false);
    }
  };

  const totalItems =
    customerGroups.length +
    deletedLeadItems.length +
    tasks.length +
    calendarEvents.length;

  return (
    <AuthGuard>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-cyan-400">
              {translateText("Trash")}</p>

            <h1 className="mt-2 text-3xl font-bold text-foreground">
              {translateText("Recover deleted records")}</h1>

            <p className="mt-2 text-sm text-foreground/65">
              {translateText("Restore deleted customers, leads, tasks, and calendar events.")}</p>
          </div>

          {!loading && totalItems > 0 ? (
            <button
              type="button"
              onClick={() => void emptyTrash()}
              disabled={emptying}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 size={16} />
              {emptying ? translateText("Emptying...") : translateText("Empty trash")}
            </button>
          ) : null}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-6">
            <p className="text-sm text-foreground/60">
              {translateText("Loading trash...")}</p>
          </div>
        ) : totalItems === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-10 text-center">
            <Trash2
              size={32}
              className="mx-auto text-foreground/30"
            />

            <h2 className="mt-4 text-lg font-semibold text-foreground">
              {translateText("Trash is empty")}</h2>

            <p className="mt-2 text-sm text-foreground/55">
              {translateText("Deleted customers, leads, tasks, and calendar events appear here.")}</p>
          </div>
        ) : (
          <div className="space-y-8">
            {customerGroups.length > 0 ? (
              <section className="space-y-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {translateText("Customers (")}{customerGroups.length})
                  </h2>

                  <p className="mt-1 text-sm text-foreground/55">
                    {translateText("Deleted customers are grouped from their deleted deals.")}</p>
                </div>

                {customerGroups.map((customer) => (
                  <div
                    key={customer.key}
                    className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-1 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {customer.company}
                      </p>

                      <p className="mt-1 text-sm text-foreground/55">
                        {customer.contacts.length > 0
                          ? customer.contacts.join(", ")
                          : customer.isPrivate
                            ? translateText("Private customer")
                            : translateText("No contact")}
                      </p>

                      <p className="mt-2 text-xs text-foreground/40">
                        {customer.deals} {translateText(customer.deals === 1 ? "deal" : "deals")}
                        {customer.deleted_at
                          ? ` • ${translateText("Deleted on")} ${formatDateTime(
                              customer.deleted_at,
                              timezone
                            )}`
                          : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void restoreCustomer(customer)
                      }
                      disabled={
                        restoringCustomerKey === customer.key
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw size={16} />
                      {restoringCustomerKey === customer.key
                        ? translateText("Restoring...")
                        : translateText("Restore")}
                    </button>
                  </div>
                ))}
              </section>
            ) : null}

            {deletedLeadItems.length > 0 ? (
              <section className="space-y-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {translateText("Leads (")}{deletedLeadItems.length})
                  </h2>

                  <p className="mt-1 text-sm text-foreground/55">
                    {translateText("Deleted leads that are not customer records.")}</p>
                </div>

                {deletedLeadItems.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-1 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {lead.name || translateText("Untitled lead")}
                      </p>

                      <p className="mt-1 text-sm text-foreground/55">
                        {lead.company || translateText("No company")}
                      </p>

                      <p className="mt-2 text-xs text-foreground/40">
                        {lead.deleted_at
                          ? `${translateText("Deleted on")} ${formatDateTime(
                              lead.deleted_at,
                              timezone
                            )}`
                          : translateText("Deleted")}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void restoreLead(lead.id)}
                      disabled={restoringId === lead.id}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw size={16} />
                      {restoringId === lead.id
                        ? translateText("Restoring...")
                        : translateText("Restore")}
                    </button>
                  </div>
                ))}
              </section>
            ) : null}

            {tasks.length > 0 ? (
              <section className="space-y-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {translateText("Tasks (")}{tasks.length})
                  </h2>

                  <p className="mt-1 text-sm text-foreground/55">
                    {translateText("Deleted tasks can be restored here.")}</p>
                </div>

                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-1 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {translateFollowUpTaskTitle(task.title)}
                      </p>

                      <p className="mt-1 text-sm text-foreground/55">
                        {task.completed
                          ? translateText("Completed task")
                          : translateText("Open task")}
                      </p>

                      <p className="mt-2 text-xs text-foreground/40">
                        {task.due_date
                          ? `${translateText("Due")} ${formatDate(
                              task.due_date,
                              timezone
                            )}`
                          : translateText("No due date")}
                        {task.deleted_at
                          ? ` • ${translateText("Deleted on")} ${formatDateTime(
                              task.deleted_at,
                              timezone
                            )}`
                          : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void restoreTask(task.id)}
                      disabled={restoringId === task.id}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw size={16} />
                      {restoringId === task.id
                        ? translateText("Restoring...")
                        : translateText("Restore")}
                    </button>
                  </div>
                ))}
              </section>
            ) : null}

            {calendarEvents.length > 0 ? (
              <section className="space-y-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {translateText("Calendar events (")}{calendarEvents.length})
                  </h2>
                  <p className="mt-1 text-sm text-foreground/55">
                    {translateText("Deleted calendar events can be restored here.")}</p>
                </div>
                {calendarEvents.map((event) => (
                  <div key={event.id} className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-1 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold text-foreground">{translateText(event.title)}</p>
                      {event.description ? <p className="mt-1 text-sm text-foreground/55">{event.description}</p> : null}
                      <p className="mt-2 text-xs text-foreground/40">
                        {translateText("Scheduled")}{formatDateTime(event.scheduled_at, timezone)}
                        {` • ${translateText("Deleted on")} ${formatDateTime(event.deleted_at, timezone)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void restoreCalendarEvent(event.id)}
                      disabled={restoringId === event.id}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw size={16} />
                      {restoringId === event.id ? translateText("Restoring...") : translateText("Restore")}
                    </button>
                  </div>
                ))}
              </section>
            ) : null}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
