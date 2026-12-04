import { Link } from "react-router-dom";

export const GOVERNMENT_READINESS = {
  legalName: "Reed Digital Group LLC",
  uei: "FKE5QWJJFD87",
  cage: "22AX0",
  registration: "Maryland eMMA Vendor",
  workArea: "Government & Municipal",
} as const;

const credentials = [
  GOVERNMENT_READINESS.legalName,
  `UEI: ${GOVERNMENT_READINESS.uei}`,
  `CAGE: ${GOVERNMENT_READINESS.cage}`,
  GOVERNMENT_READINESS.registration,
  GOVERNMENT_READINESS.workArea,
];

interface GovernmentReadinessProps {
  compact?: boolean;
}

const GovernmentReadiness = ({ compact = false }: GovernmentReadinessProps) => {
  return (
    <section
      aria-label="Government readiness"
      className={compact ? "border-y border-border bg-muted/20" : "mb-16 border-y border-border"}
    >
      <div className={compact ? "container py-8" : "py-8"}>
        <div className={compact ? "flex flex-col items-center gap-6" : "text-center"}>
          <p className="text-xs tracking-[0.25em] uppercase text-muted-foreground">
            Government Readiness
          </p>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-3">
            {credentials.map((credential) => (
              <span key={credential} className="text-xs md:text-sm font-medium">
                {credential}
              </span>
            ))}
          </div>
          {compact && (
            <Link
              to="/government"
              className="text-xs uppercase tracking-widest text-muted-foreground underline underline-offset-4 hover:text-foreground transition-colors"
            >
              View Government Capabilities
            </Link>
          )}
        </div>
      </div>
    </section>
  );
};

export default GovernmentReadiness;
