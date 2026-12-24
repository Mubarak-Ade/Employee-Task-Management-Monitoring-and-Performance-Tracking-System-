import { Input } from "@/components/ui/input";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

interface MyReportsFilterSectionProps {
  activeTab: string;
  statusTabs: Array<{ value: string; label: string }>;
  reportDate: string;
  today: string;
  onStatusChange: (value: string) => void;
  onReportDateChange: (value: string) => void;
}

export function MyReportsFilterSection({
  activeTab,
  statusTabs,
  reportDate,
  today,
  onStatusChange,
  onReportDateChange,
}: MyReportsFilterSectionProps) {
  return (
    <section
      aria-label="Filter my reports"
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between"
    >
      <TabsList
        aria-label="Report categories"
        className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded border border-border bg-surface-secondary p-1"
      >
        {statusTabs.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="px-3 py-1 text-label-sm"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="flex flex-wrap items-center gap-3 xl:justify-end">
        <Input
          id="my-report-date-filter"
          type="date"
          aria-label="Filter by reporting date"
          value={reportDate}
          max={today}
          onChange={(event) => onReportDateChange(event.target.value)}
          className="w-full bg-card sm:w-44"
        />
      </div>
    </section>
  );
}
