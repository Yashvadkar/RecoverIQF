import { MessageSquareText } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDemoModeFlag } from "@/features/cases/queries";
import { SentimentChart } from "@/features/executive/components/sentiment-chart";
import { getExecutiveSentiment } from "@/features/executive/queries";

function renderSentimentBadge(label: string | null | undefined) {
  if (!label || label === "insufficient_data") {
    return (
      <span className="text-caption text-muted-foreground">
        Insufficient data
      </span>
    );
  }
  if (label === "positive") {
    return <StatusBadge tone="paid" label="Positive" />;
  }
  if (label === "negative") {
    return <StatusBadge tone="risk-critical" label="Negative" />;
  }
  return <StatusBadge tone="info" label="Neutral" />;
}

export default async function ExecutiveSentimentPage() {
  const [profile, demoMode, { states, cities }] = await Promise.all([
    requireRole("executive"),
    getDemoModeFlag(),
    getExecutiveSentiment(),
  ]);

  return (
    <RoleShell
      role="executive"
      userName={profile.full_name}
      userRoleLabel="Executive"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Borrower sentiment"
          description="Keyword-based sentiment aggregated from borrower notes (requires minimum 3 borrowers per region)."
        />

        <SentimentChart states={states} cities={cities} />
        <section className="space-y-3">
          <h2 className="text-title text-foreground">By state (keyword-based)</h2>
          <SentimentChart states={states} />
          {states.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              message="No state sentiment data available yet."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>State</TableHead>
                  <TableHead numeric>Cities</TableHead>
                  <TableHead numeric>Borrowers</TableHead>
                  <TableHead numeric>Notes</TableHead>
                  <TableHead>Sentiment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {states.map((s) => (
                  <TableRow key={s.state}>
                    <TableCell className="font-medium">{s.state}</TableCell>
                    <TableCell numeric>{s.cities ?? 0}</TableCell>
                    <TableCell numeric>{s.borrowers_with_notes ?? 0}</TableCell>
                    <TableCell numeric>{s.notes_count ?? 0}</TableCell>
                    <TableCell>{renderSentimentBadge(s.label)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-title text-foreground">By city (keyword-based)</h2>
          {cities.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              message="No city sentiment data available yet."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>City</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead numeric>Borrowers</TableHead>
                  <TableHead numeric>Notes</TableHead>
                  <TableHead>Sentiment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cities.map((c) => (
                  <TableRow key={`${c.state}-${c.city}`}>
                    <TableCell className="font-medium">{c.city}</TableCell>
                    <TableCell>{c.state}</TableCell>
                    <TableCell numeric>{c.borrowers_with_notes ?? 0}</TableCell>
                    <TableCell numeric>{c.notes_count ?? 0}</TableCell>
                    <TableCell>{renderSentimentBadge(c.label)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      </div>
    </RoleShell>
  );
}
