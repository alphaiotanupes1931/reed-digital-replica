import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { lazy } from "react";
import { PageTitles } from "./hooks/use-page-title";
import CustomCursor from "./components/CustomCursor";
import ScrollProgress from "./components/ScrollProgress";
import RDGMemberPopup from "./components/RDGMemberPopup";
import Index from "./pages/Index";
import CapabilityStatement from "./pages/CapabilityStatement";
import Government from "./pages/Government";
import Pricing from "./pages/Pricing";
import Services from "./pages/Services";
import Nonprofits from "./pages/Nonprofits";


import Portfolio from "./pages/Portfolio";
import Testimonials from "./pages/Testimonials";
import About from "./pages/About";
import Blog from "./pages/Blog";
import BlogPost from "./pages/BlogPost";
import FAQ from "./pages/FAQ";
import Contact from "./pages/Contact";
import CaseStudy from "./pages/CaseStudy";
import ThankYou from "./pages/ThankYou";
import InvoicePortal from "./pages/InvoicePortal";
import InvoiceThankYou from "./pages/InvoiceThankYou";
import HomeOfficeLogin from "./pages/HomeOfficeLogin";
import HomeOfficeWelcome from "./pages/HomeOfficeWelcome";
import HomeOffice101 from "./pages/HomeOffice101";
import HomeOfficeResetPassword from "./pages/HomeOfficeResetPassword";
import HomeOfficeOnboarding from "./pages/HomeOfficeOnboarding";
import HomeOfficeRecoverySetup from "./pages/HomeOfficeRecoverySetup";
import HomeOfficeForgotPassword from "./pages/HomeOfficeForgotPassword";
import AccountantView from "./pages/AccountantView";
import AppsLogin from "./pages/AppsLogin";
import AppsResetPassword from "./pages/AppsResetPassword";
import AppsOnboarding from "./pages/AppsOnboarding";

import AppsLegal from "./pages/AppsLegal";

import Referral from "./pages/Referral";
import Unsubscribe from "./pages/Unsubscribe";
import NotFound from "./pages/NotFound";
import HomeOfficeLayout from "./components/home-office/HomeOfficeLayout";
import SharedInvoice from "./pages/home-office/SharedInvoice";
import SharedEstimate from "./pages/home-office/SharedEstimate";
import ClientPage from "./pages/home-office/ClientPage";

const Invoices = lazy(() => import("./pages/home-office/Invoices"));
const InvoiceEditor = lazy(() => import("./pages/home-office/InvoiceEditor"));
const InvoiceDetail = lazy(() => import("./pages/home-office/InvoiceDetail"));
const EstimateDetail = lazy(() => import("./pages/home-office/EstimateDetail"));
const Clients = lazy(() => import("./pages/home-office/Clients"));
const ClientDetail = lazy(() => import("./pages/home-office/ClientDetail"));
const Bills = lazy(() => import("./pages/home-office/Bills"));
const Notes = lazy(() => import("./pages/home-office/Notes"));
const Planner = lazy(() => import("./pages/home-office/Planner"));
const Settings = lazy(() => import("./pages/home-office/Settings"));
const Taxes = lazy(() => import("./pages/Taxes"));
const Accounting = lazy(() => import("./pages/Accounting"));
const HomeOfficeAccountant = lazy(() => import("./pages/HomeOfficeAccountant"));
const HomeOfficeHelp = lazy(() => import("./pages/HomeOfficeHelp"));

// The database client already retries dropped requests; a second layer only delays the error message.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

const App = () => (
  <QueryClientProvider client={queryClient}>
    <MotionConfig reducedMotion="user">
    <TooltipProvider>
      <ScrollProgress />
      <CustomCursor />
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <PageTitles />
        <RDGMemberPopup />
        <AnimatePresence mode="wait">
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/government" element={<Government />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/services" element={<Services />} />
            <Route path="/nonprofits" element={<Nonprofits />} />
            
            
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/testimonials" element={<Testimonials />} />
            <Route path="/about" element={<About />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/capability-statement" element={<CapabilityStatement />} />
            <Route path="/case-study/:slug" element={<CaseStudy />} />
            <Route path="/thank-you" element={<ThankYou />} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />
            <Route path="/portal" element={<InvoicePortal />} />
            <Route path="/portal/thank-you" element={<InvoiceThankYou />} />
            <Route path="/invoice" element={<Navigate to="/portal" replace />} />
            <Route path="/invoice/thank-you" element={<Navigate to="/portal/thank-you" replace />} />
            <Route path="/home-office/login" element={<HomeOfficeLogin />} />
            <Route path="/home-office/welcome" element={<HomeOfficeWelcome />} />
            <Route path="/home-office/reset-password" element={<HomeOfficeResetPassword />} />
           <Route path="/home-office/forgot-password" element={<HomeOfficeForgotPassword />} />
           <Route path="/home-office/recovery-setup" element={<HomeOfficeRecoverySetup />} />
            <Route path="/home-office/onboarding" element={<HomeOfficeOnboarding />} />
            <Route path="/home-office" element={<HomeOffice101 />} />
            <Route path="/home-office" element={<HomeOfficeLayout />}>
              <Route path="invoices" element={<Invoices />} />
              <Route path="invoices/new" element={<InvoiceEditor key="invoice" />} />
              <Route path="invoices/:id" element={<InvoiceDetail />} />
              <Route path="invoices/:id/edit" element={<InvoiceEditor />} />
              <Route path="estimates" element={<Navigate to="/home-office/invoices?view=estimates" replace />} />
              <Route path="estimates/new" element={<InvoiceEditor key="estimate" kind="estimate" />} />
              <Route path="estimates/:id" element={<EstimateDetail />} />
              <Route path="estimates/:id/edit" element={<InvoiceEditor key="estimate-edit" kind="estimate" />} />
              <Route path="clients" element={<Clients />} />
              <Route path="clients/:id" element={<ClientDetail />} />
              <Route path="bills" element={<Bills key="personal" side="personal" />} />
              <Route path="business" element={<Bills key="business" side="business" />} />
              <Route path="notes" element={<Notes />} />
              <Route path="planner" element={<Planner />} />
              <Route path="taxes" element={<Taxes />} />
              <Route path="accounting" element={<Accounting />} />
              <Route path="accountant" element={<HomeOfficeAccountant />} />
              <Route path="settings" element={<Settings />} />
              <Route path="help" element={<HomeOfficeHelp />} />
              <Route path="work-assistant" element={<Navigate to="/home-office/notes" replace />} />
              <Route path="profile" element={<Navigate to="/home-office/settings" replace />} />
              <Route path="*" element={<Navigate to="/home-office" replace />} />
            </Route>
            {/* Earlier addresses of the same tools */}
            <Route path="/admin" element={<Navigate to="/home-office/invoices" replace />} />
            <Route path="/apps" element={<Navigate to="/home-office" replace />} />
            <Route path="/apps/dashboard" element={<Navigate to="/home-office" replace />} />
            <Route path="/apps/admin/invoices" element={<Navigate to="/home-office/invoices" replace />} />
            <Route path="/apps/admin/bills" element={<Navigate to="/home-office/bills" replace />} />
            <Route path="/apps/admin/taxes" element={<Navigate to="/home-office/taxes" replace />} />
            <Route path="/apps/client/portal" element={<Navigate to="/portal" replace />} />
            <Route path="/i/:token" element={<SharedInvoice />} />
            <Route path="/e/:token" element={<SharedEstimate />} />
            <Route path="/c/:token" element={<ClientPage />} />
            <Route path="/accountant/:token" element={<AccountantView />} />
            <Route path="/apps/login" element={<AppsLogin />} />
            <Route path="/apps/reset-password" element={<AppsResetPassword />} />
            <Route path="/apps/onboarding" element={<AppsOnboarding />} />
            <Route path="/apps/legal/:kind" element={<AppsLegal />} />
            
            <Route path="/referral" element={<Referral />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AnimatePresence>
      </BrowserRouter>
    </TooltipProvider>
    </MotionConfig>
  </QueryClientProvider>
);

export default App;
