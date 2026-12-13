const stages = [
  { title: "Scope & alignment", description: "Define audiences, requirements, responsibilities, and review milestones before work begins." },
  { title: "Design & development", description: "Review the direction with stakeholders and develop the agreed website, application, or digital materials." },
  { title: "Review & launch", description: "Agree on acceptance criteria, accessibility requirements, and launch checks appropriate to the project." },
  { title: "Handoff & support", description: "Define documentation, staff guidance, ownership, and ongoing support in the project agreement." },
];

const DeliveryOverview = () => (
  <section className="mb-16" aria-labelledby="delivery-heading">
    <h2 id="delivery-heading" className="text-2xl font-medium mb-4">A clear path from scope to support</h2>
    <p className="text-sm text-muted-foreground mb-8">Every engagement should have clear deliverables and responsibilities. Testing, training, hosting, backups, and maintenance are defined in the agreed scope—not assumed.</p>
    <div className="grid sm:grid-cols-2 gap-6">
      {stages.map((stage, index) => (
        <div key={stage.title} className="border-t border-border pt-5">
          <span className="text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
          <h3 className="text-base font-medium mt-3 mb-2">{stage.title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">{stage.description}</p>
        </div>
      ))}
    </div>
  </section>
);

export default DeliveryOverview;