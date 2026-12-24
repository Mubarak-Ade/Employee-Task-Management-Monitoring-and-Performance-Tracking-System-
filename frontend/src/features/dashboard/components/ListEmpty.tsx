import type { ReactNode } from "react";

export function ListEmpty({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center">
      <span className="flex size-9 items-center justify-center rounded-sm bg-surface-secondary text-muted-foreground">
        {icon}
      </span>
      <p className="font-label text-label-md text-foreground">{title}</p>
      <p className="max-w-sm font-body text-body-sm text-muted-foreground">
        {description}
      </p>
    </div>
  );
}
