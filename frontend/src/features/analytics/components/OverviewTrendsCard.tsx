import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function OverviewTrendsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Performance Trends</CardTitle>
        <CardDescription>
          Metrics are calculated live from operational records for the
          selected period. Historical time-series snapshots are not
          stored, so trend charts are not included.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="font-body text-body-sm text-muted-foreground">
          Use the period filter above to compare fixed 7, 30 or 90-day
          windows or a custom date range. Every figure reflects the
          current live records within the resolved period.
        </p>
      </CardContent>
    </Card>
  );
}
