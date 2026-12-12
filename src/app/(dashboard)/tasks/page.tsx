"use client";
import { translateText } from "@/lib/i18n";


import { getIntlLocale } from "@/lib/i18n";
import { toDisplayMessage } from "@/lib/apiError";
import { appConfirm } from "@/lib/dialogs";
import toast from "react-hot-toast";
import { useEffect, useMemo, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import PaginationControls from "@/components/PaginationControls";
import { supabase } from "@/lib/supabase/client";
import TaskBoard from "@/components/tasks/TaskBoard";
import TaskCalendar from "@/components/tasks/TaskCalendar";
import TaskFilters from "@/components/tasks/TaskFilters";
import type { Task, TaskPriority } from "@/types";
import { safeLog } from "@/lib/security/safeLog";
type LeadOption = {
    id: string;
    name: string | null;
    company: string | null;
};
const PAGE_SIZE = 50;

const normalizePriority = (value: unknown): TaskPriority => {
    if (value === "low" ||
        value === "medium" ||
        value === "high" ||
        value === "urgent") {
        return value;
    }
    return "medium";
};

const getTodayKey = (timezone: string) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts
            .filter((part) => part.type !== "literal")
            .map((part) => [part.type, part.value]),
    );

    return `${values.year}-${values.month}-${values.day}`;
};

export default function TasksPage() {
    const locale = getIntlLocale();
    const [timezone, setTimezone] = useState("Europe/Berlin");
    const [tasks, setTasks] = useState<Task[]>([]);
    const [leads, setLeads] = useState<LeadOption[]>([]);
    const [filter, setFilter] = useState("all");
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [taskTitle, setTaskTitle] = useState("");
    const [taskLeadId, setTaskLeadId] = useState("");
    const [taskDueDate, setTaskDueDate] = useState("");
    const [taskPriority, setTaskPriority] = useState<TaskPriority>("medium");
    const [creatingTask, setCreatingTask] = useState(false);
    const [taskError, setTaskError] = useState<string | null>(null);
    const getCurrentUserId = async () => {
        const { data: { user }, } = await supabase.auth.getUser();
        return user?.id || null;
    };
    const logTaskActivity = async ({ leadId, workspaceId, userId, title, event, type, taskId, }: {
        leadId: string;
        workspaceId: string | null;
        userId: string;
        title: string;
        event: "task_created" | "task_updated" | "task_completed" | "task_reopened" | "task_deleted";
        type: "task_created" | "task_updated" | "task_completed" | "task_reopened" | "task_deleted";
        taskId: string;
    }) => {
        const { error } = await supabase
            .from("activities")
            .insert({
            workspace_id: workspaceId,
            lead_id: leadId,
            user_id: userId,
            type,
            title,
            description: title,
            action: title,
            metadata: {
                event,
                task_id: taskId,
            },
        });
        if (error) {
            safeLog.error("Task activity log failed:", error);
        }
    };
    /*
     * =========================
     * WORKSPACE
     * =========================
     */
    const getWorkspaceId = async (userId: string) => {
    const activeWorkspaceId =
        window.localStorage.getItem(
            "closeflow_active_workspace",
        );

    let query = supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userId);

    if (activeWorkspaceId) {
        query = query.eq(
            "workspace_id",
            activeWorkspaceId,
        );
    }

    const { data: membership } = await query
        .limit(1)
        .maybeSingle();

    if (membership?.workspace_id || !activeWorkspaceId) {
        return membership?.workspace_id || null;
    }

    // The stored workspace may be stale (membership removed); fall back to any membership.
    const { data: fallback } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

    return fallback?.workspace_id || null;
};
    /*
     * =========================
     * LOAD DATA
     * =========================
     */
    useEffect(() => {
        const load = async () => {
            const { data: { user }, } = await supabase.auth.getUser();
            if (!user) {
                setTasks([]);
                setLeads([]);
                setLoading(false);
                return;
            }

            const savedTimezone =
                typeof user.user_metadata?.timezone === "string" &&
                user.user_metadata.timezone.trim()
                    ? user.user_metadata.timezone
                    : "Europe/Berlin";

            setTimezone(savedTimezone);

            const taskQuery = supabase
                .from("tasks")
                  .select("*")
                  .eq("user_id", user.id)
                  .is("deleted_at", null)
                  .order("created_at", {
                  ascending: false,
              });
            const leadQuery = supabase
                .from("leads")
                .select("id,name,company")
                .eq("user_id", user.id)
                .is("deleted_at", null)
                .order("created_at", {
                ascending: false,
            })
                .limit(100);
            const [{ data: taskData, error: taskError }, { data: leadData, error: leadError },] = await Promise.all([
                taskQuery,
                leadQuery,
            ]);
            if (taskError) {
                safeLog.error("Failed to load tasks:", taskError);
                setTaskError(toDisplayMessage(taskError, "Could not save task"));
            }
            if (leadError) {
                safeLog.error("Failed to load leads:", leadError);
            }
            const normalizedTasks = ((taskData || []) as Task[]).map((task) => ({
                ...task,
                priority: normalizePriority(task.priority),
            }));
            setTasks(normalizedTasks);
            const nextLeads = (leadData || []) as LeadOption[];
            setLeads(nextLeads);
            if (nextLeads.length > 0) {
                setTaskLeadId(nextLeads[0].id);
            }
            setLoading(false);
        };
        void load();
    }, []);
    /*
     * =========================
     * CREATE TASK
     * =========================
     */
    const createTask = async () => {
        setTaskError(null);
        if (!taskTitle.trim()) {
            setTaskError("Title is required.");
            return;
        }
        if (!taskLeadId) {
            setTaskError("Please select a lead.");
            return;
        }
        setCreatingTask(true);
        const { data: { user, }, } = await supabase.auth.getUser();
        if (!user) {
            setTaskError("Session expired. Please sign in again.");
            setCreatingTask(false);
            return;
        }
        const workspaceId = await getWorkspaceId(user.id);
        if (!workspaceId) {
            setTaskError("No workspace found.");
            setCreatingTask(false);
            return;
        }
        /*
         * IMPORTANT:
         *
         * Kein "description"-Feld,
         * weil die tasks-Tabelle
         * currently has no description column.
         */
        const { data, error, } = await supabase
            .from("tasks")
            .insert({
            workspace_id: workspaceId,
            user_id: user.id,
            lead_id: taskLeadId,
            title: taskTitle.trim(),
            due_date: taskDueDate || null,
            priority: taskPriority,
            completed: false,
        })
            .select()
            .single();
        if (error) {
            setTaskError(toDisplayMessage(error, "Could not save task"));
            setCreatingTask(false);
            return;
        }
        const normalizedTask = {
            ...(data as Task),
            priority: normalizePriority((data as Task).priority),
        };
        await logTaskActivity({
            leadId: normalizedTask.lead_id,
            workspaceId: normalizedTask.workspace_id || workspaceId,
            userId: user.id,
            title: `Task created: ${normalizedTask.title}`,
            event: "task_created",
            type: "task_created",
            taskId: normalizedTask.id,
        });
        setTasks((current) => [
            normalizedTask,
            ...current,
        ]);
        setTaskTitle("");
        setTaskDueDate("");
        setTaskPriority("medium");
        setCreatingTask(false);
    };
    /*
     * =========================
     * COMPLETE / REOPEN
     * =========================
     */
    const toggleTask = async (task: Task) => {
        const userId = await getCurrentUserId();
        if (!userId) {
            return;
        }
        const nextCompleted = !task.completed;
        const completedAt = nextCompleted
            ? new Date().toISOString()
            : null;
        setTasks((current) => current.map((item) => item.id === task.id
            ? {
                ...item,
                completed: nextCompleted,
                completed_at: completedAt,
            }
            : item));
        const { error, } = await supabase
            .from("tasks")
            .update({
            completed: nextCompleted,
            completed_at: completedAt,
        })
            .eq("id", task.id);
        if (error) {
            setTasks((current) => current.map((item) => item.id === task.id
                ? task
                : item));
            return;
        }
        await logTaskActivity({
            leadId: task.lead_id,
            workspaceId: task.workspace_id || null,
            userId,
            title: nextCompleted
                ? "Task completed"
                : "Task reopened",
            event: nextCompleted
                ? "task_completed"
                : "task_reopened",
            type: nextCompleted
                ? "task_completed"
                : "task_reopened",
            taskId: task.id,
        });
    };
    const editTask = async (taskId: string, updates: {
        title: string;
        priority: TaskPriority;
        due_date: string | null;
    }) => {
        const userId = await getCurrentUserId();
        if (!userId) {
            setTaskError("Session expired. Please sign in again.");
            return;
        }
        const { data, error } = await supabase
            .from("tasks")
            .update({
            title: updates.title,
            priority: updates.priority,
            due_date: updates.due_date,
        })
            .eq("id", taskId)
            .select()
            .single();
        if (error) {
            setTaskError(toDisplayMessage(error, "Could not update task"));
            return;
        }
        const updatedTask = {
            ...(data as Task),
            priority: normalizePriority((data as Task).priority),
        };
        setTasks((current) => current.map((task) => task.id === taskId
            ? updatedTask
            : task));
        await logTaskActivity({
            leadId: updatedTask.lead_id,
            workspaceId: updatedTask.workspace_id || null,
            userId,
            title: `Task updated: ${updates.title.trim()}`,
            event: "task_updated",
            type: "task_updated",
            taskId,
        });
    };
    /*
     * =========================
     * DELETE
     * =========================
     */
    const deleteTask = async (taskId: string) => {
        const removedTask = tasks.find((task) => task.id === taskId);
        const userId = await getCurrentUserId();
        if (!removedTask || !userId) {
            return;
        }
        if (!await appConfirm(translateText("Delete task “{task}”?").replace("{task}", removedTask.title))) {
            return;
        }
        const previous = tasks;
        setTasks((current) => current.filter((task) => task.id !== taskId));
          const { data: deletedTask, error, } = await supabase
              .from("tasks")
              .update({
                  deleted_at: new Date().toISOString(),
                  deleted_with_lead: false,
              })
              .eq("id", taskId)
              .eq("user_id", userId)
              .is("deleted_at", null)
              .select("id")
              .maybeSingle();

          if (error || !deletedTask) {
              setTasks(previous);
              return;
          }

          await logTaskActivity({
            leadId: removedTask.lead_id,
            workspaceId: removedTask.workspace_id || null,
            userId,
            title: `Task deleted: ${removedTask.title}`,
            event: "task_deleted",
            type: "task_deleted",
            taskId,
        });
        toast.success(translateText("Task deleted"));
    };
    /*
     * =========================
     * FILTER
     * =========================
     */
    const filteredTasks = useMemo(() => {
        if (filter === "open") {
            return tasks.filter((task) => !task.completed);
        }
        if (filter === "completed") {
            return tasks.filter((task) => task.completed);
        }
        if (filter === "overdue") {
            const today = getTodayKey(timezone);

            return tasks.filter(
                (task) =>
                    !task.completed &&
                    Boolean(task.due_date) &&
                    task.due_date!.slice(0, 10) < today,
            );
        }
        return tasks;
    }, [
        filter,
        tasks,
        timezone,
    ]);
    const totalPages = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const visibleTasks = filteredTasks.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE,
    );
    /*
     * =========================
     * UI
     * =========================
     */
    return (<AuthGuard>

      <div className="space-y-6">

        <div>

          <p className="
              text-sm
              uppercase
              tracking-[0.24em]
              text-cyan-400
            ">
            {translateText("Tasks")}
          </p>


          <h1 className="
              mt-2
              text-3xl
              font-bold
              text-foreground
            ">
            {translateText("Your follow-ups and next steps")}
          </h1>


          <p className="
              mt-2
              text-sm
              text-foreground/65
            ">
            {translateText("Track follow-up work across your workspace.")}
          </p>

        </div>


        <section className="
            rounded-2xl
            border
            border-border-subtle
            bg-surface-1
            p-5
          ">

          <h2 className="
              text-lg
              font-semibold
              text-foreground
            ">
            {translateText("Create task")}
          </h2>


          <div className="
              mt-4
              grid
              gap-3
              md:grid-cols-2
              xl:grid-cols-4
            ">

            <input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder={translateText("Title")} className="
                w-full
                rounded-xl
                border
                border-border-subtle
                bg-surface-2
                px-4
                py-2
                text-sm
                text-foreground
                outline-none
              "/>


            <select value={taskLeadId} onChange={(event) => setTaskLeadId(event.target.value)} className="
                w-full
                rounded-xl
                border
                border-border-subtle
                bg-surface-2
                px-4
                py-2
                text-sm
                text-foreground
                outline-none
              ">

              {leads.length === 0 ? (<option value="">
                    {translateText("No leads available")}
                  </option>) : (leads.map((lead) => (<option key={lead.id} value={lead.id}>
                        {(lead.name ||
                ("Untitled")) +
                (lead.company
                    ? ` - ${lead.company}`
                    : "")}
                      </option>)))}

            </select>


            <input type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} className="
                w-full
                rounded-xl
                border
                border-border-subtle
                bg-surface-2
                px-4
                py-2
                text-sm
                text-foreground
                outline-none
              "/>


            <select value={taskPriority} onChange={(event) => setTaskPriority(event.target.value as TaskPriority)} className="w-full rounded-xl border border-border-subtle bg-surface-2 px-4 py-2 text-sm text-foreground outline-none">
              <option value="low">
                {translateText("Low")}
              </option>

              <option value="medium">
                {translateText("Medium")}
              </option>

              <option value="high">
                {translateText("High")}
              </option>

              <option value="urgent">
                {translateText("Urgent")}
              </option>
            </select>

          </div>


          {taskError ? (<p className="
                  mt-3
                  text-sm
                  text-rose-300
                ">
                {translateText(taskError)}
              </p>) : null}


          <div className="
              mt-4
              flex
              items-center
              justify-between
              gap-3
            ">

            <p className="
                text-xs
                text-foreground/55
              ">
              {translateText("For active follow-up workflows.")}
            </p>


            <button type="button" onClick={() => void createTask()} disabled={creatingTask ||
            leads.length === 0} className="
                rounded-xl
                bg-foreground
                px-4
                py-2
                text-sm
                font-semibold
                text-background
                disabled:opacity-60
              ">
              {creatingTask
            ? (translateText("Saving..."))
            : (translateText("Save task"))}
            </button>

          </div>

        </section>


        <TaskFilters value={filter} onChange={(nextFilter) => {
            setFilter(nextFilter);
            setPage(1);
        }}/>


        {loading ? (<p className="
                text-foreground/65
              ">
              {translateText("Loading...")}
            </p>) : (<div className="
                space-y-6
              ">

            <PaginationControls
              page={currentPage}
              pageSize={PAGE_SIZE}
              totalItems={filteredTasks.length}
              label="tasks"
              onPageChange={setPage}
            />

            <TaskBoard
              tasks={visibleTasks}
                onToggleTask={toggleTask}
                onDeleteTask={deleteTask}
                onEditTask={editTask}
                locale={locale}
                timeZone={timezone}
            />


              <TaskCalendar
                tasks={visibleTasks.filter((task) => Boolean(task.due_date))}
                timeZone={timezone}
            />

              <PaginationControls
                page={currentPage}
                pageSize={PAGE_SIZE}
                totalItems={filteredTasks.length}
                label="tasks"
                onPageChange={setPage}
              />

            </div>)}

      </div>

    </AuthGuard>);
}
