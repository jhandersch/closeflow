"use client";

import { useEffect, useState } from "react";
import { useAppPreferences } from "@/components/AppPreferencesProvider";
import { safeLog } from "@/lib/security/safeLog";

type ActivityInsight = {
  health: string;
  risk: string;
  summary: string;
  recommendation: string;
  confidence: number;
};

export function useActivityAI(
  lead: any,
  activities: any[],
  ..._args: string[]
) {
  const { language } = useAppPreferences();
  const [insight, setInsight] = useState<ActivityInsight | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!lead) {
      return;
    }

    async function analyze() {
      setLoading(true);

      try {
        const response = await fetch("/api/activity-ai", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            lead,
            activities,
            language,
          }),
        });

        const data = await response.json();
        setInsight(data);
      } catch (error) {
        safeLog.error(error);
      } finally {
        setLoading(false);
      }
    }

    void analyze();
  }, [activities, lead, language]);

  return {
    insight,
    loading,
  };
}
