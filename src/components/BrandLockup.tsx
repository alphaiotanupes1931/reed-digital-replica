import { Link } from "react-router-dom";
import logo from "@/assets/rdg-header-logo.png";

/** The logo and wordmark from the site header. Every screen that shows the brand uses this one. */
const BrandLockup = ({ to = "/", onClick }: { to?: string; onClick?: () => void }) => (
  <Link to={to} onClick={onClick} className="flex items-center gap-3">
    <img src={logo} alt="Reed Digital Group" className="h-7 md:h-10 w-auto" />
    <span className="hidden sm:block text-sm md:text-base font-bold tracking-[0.15em] uppercase text-brand">
      Reed Digital Group
    </span>
  </Link>
);

export default BrandLockup;
