import { createAdminClient } from "@/lib/supabase/admin";
import { notFound } from "next/navigation";
import { verifyFeedbackToken, isFeedbackSigningConfigured } from "@/lib/feedbackToken";
import FeedbackForm from "./FeedbackForm";
type Props = {
    params: Promise<{
        workspaceId: string;
    }>;
    searchParams: Promise<{
        token?: string | string[];
    }>;
};
export default async function FeedbackPage({ params, searchParams }: Props) {
    const { workspaceId } = await params;
    const { token } = await searchParams;
    if (!isFeedbackSigningConfigured() || typeof token !== "string" || !verifyFeedbackToken(workspaceId, token)) {
        notFound();
    }
    const admin = createAdminClient("feedback-page");
    const { data, error } = await admin
        .from("workspaces")
        .select("name")
        .eq("id", workspaceId)
        .maybeSingle();
    if (error) {
        throw error;
    }
    if (!data) {
        notFound();
    }
    return <FeedbackForm workspaceId={workspaceId} feedbackToken={token} companyName={data.name || undefined}/>;
}
