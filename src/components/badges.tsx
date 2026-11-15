import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";
import {
  DOMAIN_LABELS,
  RISK_LABELS,
  STATUS_LABELS,
  type Domain,
  type RiskLevel,
  type ConfirmationStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export function RiskBadge({
  risk,
  className,
}: {
  risk: string;
  className?: string;
}) {
  const label = RISK_LABELS[risk as RiskLevel] ?? risk;
  if (risk === "high") {
    return (
      <Badge
        className={cn(
          "gap-1 bg-destructive-fill font-semibold text-destructive",
          className,
        )}
      >
        <AlertTriangle className="size-3" aria-hidden="true" />
        {label}
      </Badge>
    );
  }
  if (risk === "medium") {
    return (
      <Badge
        className={cn(
          "bg-warning-fill font-semibold text-warning",
          className,
        )}
      >
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className={className}>
      {label}
    </Badge>
  );
}

export function DomainBadge({
  domain,
  className,
}: {
  domain: string;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-mono text-xs", className)}>
      {DOMAIN_LABELS[domain as Domain] ?? domain}
    </Badge>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const label = STATUS_LABELS[status as ConfirmationStatus] ?? status;
  const styles: Record<string, string> = {
    pending: "bg-secondary text-secondary-foreground",
    armed: "bg-info-fill font-semibold text-info",
    checking: "bg-warning-fill font-semibold text-warning",
    confirmed: "bg-success-fill font-semibold text-success",
    failed: "bg-destructive-fill font-semibold text-destructive",
    reviewed: "bg-primary text-primary-foreground",
  };
  return (
    <Badge className={cn(styles[status] ?? "bg-secondary", className)}>
      {label}
    </Badge>
  );
}
