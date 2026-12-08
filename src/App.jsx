import {isKeepsakesShopHost} from '../shared/keepsakes-host.js';
// ppar-client-profile-parity-v1
import { GALLERY_ENABLED } from "./utils/features.js";
import DataReview from "./pages/DataReview.jsx";
import InvoiceLookup from "./pages/InvoiceLookup.jsx";
import AuditLog from "./pages/AuditLog.jsx";
import Roster from "./pages/Roster.jsx";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";
import SetupPassword from "./pages/SetupPassword.jsx";

const GalleryAdmin = lazy(() => import("./pages/GalleryAdmin.jsx"));
const KeepsakesShop = lazy(() => import('./pages/KeepsakesShop.jsx'));
const Keepsakes = lazy(() => import('./pages/Keepsakes.jsx'));
const KeepsakesAdmin = lazy(() => import('./pages/KeepsakesAdmin.jsx'));
const PublicGallery = lazy(() => import("./pages/PublicGallery.jsx"));
const WebsiteDiagnostics = lazy(() => import("./pages/WebsiteDiagnostics.jsx"));
const Users = lazy(() => import("./pages/Users.jsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const Leads = lazy(() => import("./pages/Leads.jsx"));
const LeadDetail = lazy(() => import("./pages/LeadDetail.jsx"));
const Contacts = lazy(() => import("./pages/Contacts.jsx"));
const ContactDetail = lazy(() => import("./pages/ContactDetail.jsx"));
const Partners = lazy(() => import('./pages/Partners.jsx'));
const PartnerDirectory = lazy(() => import('./pages/PartnerDirectory.jsx'));
const PartnerProfile = lazy(() => import('./pages/PartnerProfile.jsx'));
const PartnerClient360 = lazy(() => import('./pages/PartnerClient360.jsx'));
const PartnerWorkspacePublic = lazy(() => import('./pages/PartnerWorkspacePublic.jsx'));
const Clients = lazy(() => import("./pages/Clients.jsx"));
const Events = lazy(() => import("./pages/Events.jsx"));
const EventDetail = lazy(() => import("./pages/EventDetail.jsx"));
const ClientDetail = lazy(() => import("./pages/ClientDetail.jsx"));
const Client360 = lazy(() => import("./pages/Client360.jsx"));
const Calendar = lazy(() => import("./pages/Calendar.jsx"));
const Analytics = lazy(() => import("./pages/Analytics.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));
const ResourcePage = lazy(() => import("./pages/ResourcePage.jsx"));
const Proposals = lazy(() => import("./pages/Proposals.jsx"));
const ProposalEditor = lazy(() => import("./pages/ProposalEditor.jsx"));
const ProposalTemplates = lazy(() => import("./pages/ProposalTemplates.jsx"));
const ProposalWizard = lazy(() => import("./pages/ProposalWizard.jsx"));
const Agreements = lazy(() => import("./pages/Agreements.jsx"));
const ProposalDetail = lazy(() => import("./pages/ProposalDetail.jsx"));
const Invoices = lazy(() => import("./pages/Invoices.jsx"));
const InvoiceEditor = lazy(() => import("./pages/InvoiceEditor.jsx"));
const InvoiceDetail = lazy(() => import("./pages/InvoiceDetail.jsx"));
const Payments = lazy(() => import("./pages/Payments.jsx"));
const PaymentDetail = lazy(() => import("./pages/PaymentDetail.jsx"));
const PublicProposal = lazy(() => import("./pages/PublicProposal.jsx"));
const PublicReceipt = lazy(() => import("./pages/PublicReceipt.jsx"));
const PublicInvoice = lazy(() => import("./pages/PublicInvoice.jsx"));
const Integrations = lazy(() => import("./pages/Integrations.jsx"));
const WebsiteCms = lazy(() => import.meta.env.VITE_APP_ENV === "production" ? import("./pages/WebsiteCms.jsx") : import("./pages/StagingCms.jsx"));
const Campaigns=lazy(()=>import("./pages/Campaigns.jsx"));
const CampaignInterest=lazy(()=>import("./pages/CampaignInterest.jsx"));
const Communications = lazy(() => import("./pages/Communications.jsx"));
const MyEvents = lazy(() => import("./pages/MyEvents.jsx"));
const PublicDelivery = lazy(() => import("./pages/PublicDelivery.jsx"));
const Scan = lazy(() => import("./pages/Scan.jsx"));
const LiveOperations = lazy(() => import("./pages/LiveOperations.jsx"));
const SystemHealth = lazy(() => import("./pages/SystemHealth.jsx"));
const PricingCatalog = lazy(() => import("./pages/PricingCatalog.jsx"));

const GalleryHome=lazy(()=>import('./pages/GalleryHome.jsx'));

function PrivateRoute({ children }) {
  const { user, loading, authError, retryAuth } = useAuth();
  const location = useLocation();
  if (loading) return <main className="boot-screen">Opening Admin Portal...</main>;
  if (authError) return <main className="boot-screen"><p role="alert">{authError}</p><button className="primary-action" onClick={retryAuth}>Try again</button></main>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.roles?.includes("ATTENDANT") && !user.roles?.some((role) => ["OWNER", "ADMIN", "SUPER_ADMIN", "EVENT_MANAGER"].includes(role)) && !location.pathname.startsWith("/my-events") && !location.pathname.startsWith("/scan")) {
    return <Navigate to="/my-events" replace />;
  }
  return children;
}

const SecureClientWorkspace = lazy(() => import("./pages/SecureClientWorkspace.jsx"));
const ClientWorkspace = lazy(() => import("./pages/ClientWorkspace.jsx"));
const PublicEventPlanning = lazy(() => import("./pages/PublicEventPlanning.jsx"));
const Backdrops = lazy(() => import("./pages/Backdrops.jsx"));
const PublicCreativeApproval = lazy(() => import("./pages/PublicCreativeApproval.jsx"));
const PublicContract = lazy(() => import("./pages/PublicContract.jsx"));

function LegacyKeepsakesRedirect(){const location=useLocation();return <Navigate to={`/sales/keepsakes${location.search}${location.hash}`} replace/>;}

export default function App() {
  if((window.location.hostname==='staginggallery.thelolabooth.com'||window.location.hostname==='gallery.thelolabooth.com'&&import.meta.env.VITE_KEEPSAKES_ENABLED==='true')&&(window.location.pathname==='/'||window.location.pathname==='/find-photos'||window.location.pathname.startsWith('/photos/')||window.location.pathname==='/gallery'||window.location.pathname.startsWith('/gallery/')||/^\/p\/[A-Za-z0-9_-]{43}$/.test(window.location.pathname)))return <Suspense fallback={<main className="boot-screen">Opening your gallery…</main>}><Routes>
   {['/','/find-photos','/photos/check-email','/photos/access','/photos/memories','/photos/transfer','/photos/phone-access','/photos/verify-email'].map(path=><Route key={path} path={path} element={<GalleryHome/>}/>)}
   <Route path="/p/:token" element={<PublicGallery accessType="p"/>}/><Route path="/gallery" element={<PublicGallery/>}/><Route path="/gallery/:type/:token" element={<PublicGallery/>}/>
   <Route path="/keepsakes/:type/:token" element={<Keepsakes/>}/><Route path="/keepsakes/orders/:orderToken" element={<Keepsakes/>}/>
   <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></Suspense>;
  if(isKeepsakesShopHost(window.location.hostname,import.meta.env.VITE_APP_ENV)&&(import.meta.env.VITE_APP_ENV!=='production'||import.meta.env.VITE_KEEPSAKES_ENABLED!=='false'))return <Suspense fallback={<main className="boot-screen">Opening The Lola Keepsakes…</main>}><Routes>
    {(import.meta.env.VITE_APP_ENV !== 'production'||import.meta.env.VITE_KEEPSAKES_ENABLED!=='false') && <>
      <Route path="/shop" element={<KeepsakesShop/>}/>
      <Route path="/shop/bulk" element={<KeepsakesShop/>}/>
        <Route path="/shop/cart" element={<KeepsakesShop/>}/>
        <Route path="/shop/review" element={<KeepsakesShop/>}/>
        <Route path="/shop/collection" element={<KeepsakesShop/>}/>
      <Route path="/shop/find-photos" element={<KeepsakesShop/>}/>
      <Route path="/shop/check-email" element={<KeepsakesShop/>}/>
      <Route path="/shop/transfer" element={<KeepsakesShop/>}/>
      <Route path="/shop/access" element={<KeepsakesShop/>}/>
      <Route path="/shop/memories" element={<KeepsakesShop/>}/>
      <Route path="/shop/products/:productKey" element={<KeepsakesShop/>}/>
      <Route path="/shop/how-it-works" element={<KeepsakesShop/>}/>
      <Route path="/shop/event-clients" element={<KeepsakesShop/>}/>
      <Route path="/keepsakes/orders/:orderToken" element={<Keepsakes/>}/>
    </>}
    <Route path="*" element={<Navigate to="/shop" replace/>}/>
  </Routes></Suspense>;
  return (
    <Suspense fallback={<main className="boot-screen">Opening Admin Portal...</main>}>
    <Routes>
      <Route path="/interest/:token" element={<CampaignInterest/>}/>
      <Route path="/unsubscribe/:token" element={<CampaignInterest unsubscribe/>}/>
      <Route path="/login" element={<Login />} />
      <Route path="/setup-password" element={<SetupPassword />} />
      <Route path="/client" element={<SecureClientWorkspace />} />
      <Route path="/client/access" element={<SecureClientWorkspace />} />
      <Route path="/client/events/:eventId/creative/:approvalId" element={<PublicCreativeApproval />} />
      <Route path="/client/events/:eventId/planning" element={<PublicEventPlanning />} />
      <Route path="/client/events/:eventId" element={<SecureClientWorkspace />} />
      <Route path="/client/:token" element={<ClientWorkspace />} />
      <Route path="/planning/:token" element={<PublicEventPlanning />} />
      <Route path="/approvals/:token" element={<PublicCreativeApproval />} />
          <Route path="/contract/:token" element={<PublicContract />} />
      <Route path="/proposal/:token" element={<PublicProposal />} />
      <Route path="/receipt/:token/:id" element={<PublicReceipt />} />
      <Route path="/pay" element={<InvoiceLookup />} />
          <Route path="/pay/:token" element={<PublicInvoice />} />
          <Route path="/invoice/:token" element={<PublicInvoice />} />
      {GALLERY_ENABLED && <><Route path="/gallery" element={<PublicGallery />} />
      <Route path="/gallery/:type/:token" element={<PublicGallery />} /></>}
      <Route path="/delivery/:token" element={<PublicDelivery />} />
      {(import.meta.env.VITE_APP_ENV !== 'production'||import.meta.env.VITE_KEEPSAKES_ENABLED!=='false') && <>
        <Route path="/shop" element={<KeepsakesShop/>}/>
        <Route path="/shop/bulk" element={<KeepsakesShop/>}/>
        <Route path="/shop/cart" element={<KeepsakesShop/>}/>
        <Route path="/shop/review" element={<KeepsakesShop/>}/>
        <Route path="/shop/collection" element={<KeepsakesShop/>}/>
        <Route path="/shop/find-photos" element={<KeepsakesShop/>}/>
        <Route path="/shop/check-email" element={<KeepsakesShop/>}/>
        <Route path="/shop/transfer" element={<KeepsakesShop/>}/>
      <Route path="/shop/access" element={<KeepsakesShop/>}/>
        <Route path="/shop/memories" element={<KeepsakesShop/>}/>
        <Route path="/shop/products/:productKey" element={<KeepsakesShop/>}/>
        <Route path="/shop/how-it-works" element={<KeepsakesShop/>}/>
        <Route path="/shop/event-clients" element={<KeepsakesShop/>}/>
      </>}
      <Route path="/keepsakes/orders/:orderToken" element={<Keepsakes />} />
      <Route path="/keepsakes/:type/:token" element={<Keepsakes />} />
      <Route path="/partner-workspace" element={<PartnerWorkspacePublic />} />
      <Route path="/my-events" element={<PrivateRoute><MyEvents /></PrivateRoute>} />
      <Route path="/my-events/:eventId" element={<PrivateRoute><MyEvents /></PrivateRoute>} />
      <Route path="/scan" element={<PrivateRoute><Scan /></PrivateRoute>} />
      <Route path="/scan/equipment/:token" element={<PrivateRoute><Scan /></PrivateRoute>} />
      <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="sales/leads" element={<Leads />} />
        <Route path="sales/leads/:id" element={<LeadDetail />} />
        <Route path="sales/contacts" element={<Contacts />} />
        <Route path="sales/contacts/:id" element={<ContactDetail />} />
        <Route path="sales/partners" element={<PartnerDirectory />} />
        <Route path="sales/partners/:id" element={<PartnerProfile />} />
        <Route path="sales/partners/:id/record" element={<Partners />} />
        <Route path="sales/partners/:id/workspace" element={<PartnerClient360 />} />
        <Route path="sales/clients" element={<Clients />} />
        <Route path="sales/clients/:id" element={<ClientDetail />} />
        <Route path="sales/clients/:id/workspace" element={<Client360 />} />
        <Route path="sales/agreements" element={<Agreements />} />
        <Route path="sales/proposals" element={<Proposals />} />
        <Route path="communications/campaigns" element={<Campaigns/>}/>
        <Route path="communications/campaigns/:id" element={<Campaigns/>}/>
        <Route path="sales/communications" element={<Communications />} />
        <Route path="sales/proposals/:id/edit" element={<ProposalEditor />} />
        <Route path="sales/proposals/new" element={<ProposalWizard />} />
        <Route path="sales/proposals/new/advanced" element={<ProposalEditor />} />
        <Route path="sales/proposals/:id" element={<ProposalDetail />} />
        <Route path="sales/proposals/:id/review" element={<ProposalDetail reviewMode />} />
        <Route path="events/events" element={<Events />} />
        <Route path="events/events/:id" element={<EventDetail />} />
        <Route path="events/calendar" element={<Calendar />} />
        <Route path="events/equipment" element={<Roster kind="equipment"/>} />
        <Route path="events/staff" element={<Roster kind="staff"/>} />
        <Route path="finance/payments" element={<Payments />} />
        <Route path="finance/payments/:id" element={<PaymentDetail />} />
        <Route path="finance/invoices" element={<Invoices />} />
        <Route path="finance/invoices/:id/edit" element={<InvoiceEditor />} />
        <Route path="finance/invoices/new" element={<InvoiceEditor />} />
        <Route path="finance/invoices/:id" element={<InvoiceDetail />} />
        {import.meta.env.VITE_CMS_ENABLED !== "false" ? <>
        <Route path="website/page-items" element={<WebsiteCms section="pageItems" />} />
        <Route path="website/media-mappings" element={<WebsiteCms section="mediaMappings" />} />
        <Route path="website/connection" element={<WebsiteDiagnostics />} />
        <Route path="website/homepage" element={<WebsiteCms section="homepage" />} />
        <Route path="website/hero-slides" element={<WebsiteCms section="hero" />} />
        <Route path="website/gallery" element={<WebsiteCms section="gallery" />} />
        <Route path="website/packages" element={<WebsiteCms section="packages" />} />
        <Route path="website/experiences" element={<WebsiteCms section="experiences" />} />
        <Route path="website/events" element={<WebsiteCms section="events" />} />
        <Route path="website/partners" element={<WebsiteCms section="partners" />} />
        <Route path="website/testimonials" element={<WebsiteCms section="testimonials" />} />
        <Route path="website/faq" element={<WebsiteCms section="faqs" />} />
        <Route path="website/media-library" element={<WebsiteCms section="media" />} />
        <Route path="website/site-settings" element={<WebsiteCms section="settings" />} />
        </> : <Route path="website/*" element={<main className="page"><h1>Website</h1><p>Website management is not enabled in this release.</p><a href="https://thelolabooth.com" target="_blank" rel="noreferrer">Open website</a></main>} />}
        <Route path="content/packages" element={<ResourcePage title="Packages" endpoint="/packages" columns={["name", "starting_price", "most_popular", "active"]} fields={packageFields} />} />
        <Route path="content/pricing" element={<PricingCatalog />} />
        <Route path="content/experiences" element={<ResourcePage title="Experiences" endpoint="/experiences" columns={["name", "base_price", "default_duration", "active"]} fields={experienceFields} />} />
        <Route path="content/addons" element={<ResourcePage title="Add-ons" endpoint="/addons" columns={["name", "price", "pricing_type", "active"]} fields={addonFields} />} />
        <Route path="operations/live" element={<LiveOperations />} />
        <Route path="sales/keepsakes" element={<KeepsakesAdmin />} />
        <Route path="operations/keepsakes" element={<LegacyKeepsakesRedirect />} />
        <Route path="operations/tasks" element={<ResourcePage title="Tasks" endpoint="/tasks" columns={["title", "owner_name", "event_name", "client_name", "due_date", "priority", "status"]} fields={taskFields} />} />
        <Route path="operations/files" element={<ResourcePage title="Files" endpoint="/files" phase="Metadata model ready" columns={["filename", "category", "storage_provider", "created_at"]} />} />
        {GALLERY_ENABLED && <><Route path="operations/galleries" element={<GalleryAdmin />} />
        <Route path="operations/galleries/:id" element={<GalleryAdmin />} /></>}
        <Route path="insights/analytics" element={<Analytics />} />
        <Route path="system/users" element={<Users />} />
        <Route path="system/integrations" element={<Integrations />} />
        <Route path="system/health" element={<SystemHealth />} />
        <Route path="system/audit-log" element={<AuditLog/>} />
        <Route path="system/data-review" element={<DataReview/>}/>
        <Route path="system/proposal-templates" element={<ProposalTemplates />} />
        <Route path="catalog/backdrops" element={<Backdrops />} />
        <Route path="system/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={
        <main className="public-document">
          <p className="eyebrow">404</p>
          <h1>Page not found</h1>
          <p>This address is unavailable. Check the link or choose where to go next.</p>
          <p><a href="/">Open Admin Portal</a></p>
          <p><a href="/pay">Find your invoice</a></p>
        </main>
      } />
    </Routes>
    </Suspense>
  );
}

const clientFields = [
  ["first_name", "First name"], ["last_name", "Last name"], ["email", "Email", "email"], ["phone", "Phone"], ["company", "Company"], ["preferred_contact_method", "Preferred contact method", "select", { options: ["EMAIL","PHONE","TEXT"] }], ["address", "Address"], ["city", "City"], ["state", "State", "select", { options: ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","PR","VI","GU","AS","MP"] }], ["zip", "ZIP"], ["notes", "Notes", "textarea"]
];

const eventFields = [
  ["client_id", "Client", "relationship", { resource: "clients" }], ["event_name", "Event title", "text", { required: true }], ["event_type", "Event type"], ["event_date", "Event date", "date", { required: true }], ["start_time", "Start time", "time", { required: true }], ["end_time", "End time", "time", { required: true }], ["setup_time", "Setup time", "time"], ["breakdown_time", "Breakdown time", "time"], ["venue_name", "Venue"], ["venue_address", "Address"], ["city", "City"], ["state", "State", "select", { options: ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","PR","VI","GU","AS","MP"] }], ["zip", "ZIP"], ["guest_count", "Guest count", "number"], ["internal_notes", "Internal notes", "textarea"], ["client_notes", "Client notes", "textarea"]
];

const packageFields = [
  ["experience_id", "Experience", "relationship", { resource: "experiences" }], ["website_key", "Website identity (for example glam:essential)"], ["pricing_mode", "Pricing mode", "select", { options: ["STARTING", "CUSTOM"] }], ["website_status", "Website publish status", "select", { options: ["DRAFT", "PUBLISHED", "ARCHIVED"] }], ["website_features", "Website features (one per line)", "lines"], ["website_custom_heading", "Custom package heading"], ["website_home_description", "Homepage description", "textarea"],
  ["name", "Name"], ["description", "Description", "textarea"], ["short_description", "Short description"], ["starting_price", "Starting price", "number"], ["currency", "Currency"], ["active", "Active", "checkbox"], ["featured", "Featured", "checkbox"], ["most_popular", "Most popular", "checkbox"], ["display_order", "Display order", "number"], ["duration", "Duration", "number"], ["included_hours", "Included hours", "number"], ["default_deposit", "Default deposit", "number"], ["proposal_description", "Proposal description", "textarea"], ["website_description", "Website description", "textarea"], ["show_on_website", "Show on website", "checkbox"], ["website_short_description", "Website short description", "textarea"], ["website_image_media_id", "Website image media ID"], ["website_display_order", "Website display order", "number"], ["website_featured", "Website featured", "checkbox"]
];

const experienceFields = [
  ["website_status", "Website publish status", "select", {options:["DRAFT","PUBLISHED","ARCHIVED"]}],
  ["name", "Name"], ["slug", "Slug"], ["description", "Description", "textarea"], ["proposal_description", "Proposal description", "textarea"], ["base_price", "Base price", "number"], ["default_duration", "Default duration", "number"], ["setup_duration", "Setup duration", "number"], ["breakdown_duration", "Breakdown duration", "number"], ["staff_required", "Staff required", "number"], ["active", "Active", "checkbox"], ["display_order", "Display order", "number"], ["show_on_website", "Show on website", "checkbox"], ["website_name", "Website name"], ["website_short_description", "Website short description", "textarea"], ["website_long_description", "Website long description", "textarea"], ["website_heading", "Page heading"], ["website_label", "Page label"], ["website_kicker", "Supporting line"], ["website_featured", "Website featured", "checkbox"], ["cover_image_media_id", "Cover image media ID"]
];

const addonFields = [
  ["name", "Name"], ["description", "Description", "textarea"], ["price", "Price", "number"], ["pricing_type", "Pricing type"], ["taxable", "Taxable", "checkbox"], ["active", "Active", "checkbox"], ["display_order", "Display order", "number"], ["proposal_description", "Proposal description", "textarea"]
];

const taskFields = [
  ["title", "Title", "text", { required: true }], ["description", "Description", "textarea"], ["due_date", "Due date", "date"], ["assigned_user_id", "Owner", "relationship", { resource: "users" }], ["lead_id", "Lead", "relationship", { resource: "leads" }], ["client_id", "Client", "relationship", { resource: "clients" }], ["event_id", "Event", "relationship", { resource: "events" }], ["proposal_id", "Proposal", "relationship", { resource: "proposals" }], ["status", "Status", "select", { options: ["OPEN","IN_PROGRESS","DONE","CANCELLED"] }], ["priority", "Priority", "select", { options: ["LOW","NORMAL","HIGH","URGENT"] }], ["closure_reason", "Resolution note (required when closing)", "textarea"]
];

const paymentFields = [
  ["event_id", "Event", "relationship", { resource: "events" }], ["client_id", "Client", "relationship", { resource: "clients" }], ["invoice_id", "Invoice", "relationship", { resource: "invoices" }], ["amount", "Amount", "number", { required: true }], ["payment_method", "Payment method", "select", { required: true, options: ["CARD","CASH","CHECK","BANK_TRANSFER","ZELLE","EXTERNAL_CARD","OTHER"] }], ["reference_number", "Reference number"], ["payment_date", "Payment date", "date", { required: true }], ["notes", "Notes", "textarea"]
];
