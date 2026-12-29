import { translateText } from "@/lib/i18n";
import { createClient } from "@supabase/supabase-js";
import { permitsServiceQuery, permitsServiceRequest, type ServiceScope } from "./serviceScopes";

export function createAdminClient(scope: ServiceScope) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl) {
        throw new Error(translateText("Missing NEXT_PUBLIC_SUPABASE_URL"));
    }
    if (!serviceRoleKey) {
        throw new Error(translateText("Missing SUPABASE_SERVICE_ROLE_KEY"));
    }
    const origin = new URL(supabaseUrl).origin;
    const scopedFetch: typeof fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
        if (url.origin !== origin || !permitsServiceRequest(scope, method, url.pathname) ||
            !permitsServiceQuery(scope, method, url.pathname, url.searchParams, init?.body)) {
            return Promise.reject(new Error("Service operation is not permitted for this task."));
        }
        return fetch(input, { ...init, redirect: "error" });
    };
    return createClient(supabaseUrl, serviceRoleKey, {
        global: { fetch: scopedFetch },
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
    });
}
