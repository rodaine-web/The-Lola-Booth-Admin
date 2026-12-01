import { revenueDefinitions, salesRevenue } from '../services/sales-revenue-service.js';
import {catalogDurationPatch} from '../../../shared/catalog-package-duration.js';
import {keepsakesSalesReport} from '../services/keepsakes-sales-report-service.js';
import {clientOpportunities,opportunityPreview,reopenOpportunity,closeOpportunity,bookingHandoffPreview,repairBookingHandoff} from '../services/opportunity-lifecycle-service.js';
import {keepsakeStationProposalInput} from '../../../shared/keepsake-station-input.js';
import {audioFulfillment,saveAudioFulfillment,transitionAudioFulfillment} from '../services/audio-fulfillment-service.js';
import {eventCloseout,saveEventCloseout} from '../services/event-closeout-service.js';
import {lockBookingReservations} from '../services/booking-hold-service.js';
import {rescheduleWarnings,userCanAccessEvent} from '../services/event-operations-service.js';
import {recordJourney} from '../services/record-journey-service.js';
import {integrationMarketplace} from '../services/integration-marketplace-service.js';
import {saveSentProposalRevision,sendReviewedProposal,latestProposalDelivery,proposalReviewEmail} from '../services/proposal-review-service.js';
import {crmContactsRouter} from './crm-contacts.js';
import {createAdminLead} from '../services/admin-lead-create.js';
import {eventFilesRouter} from './event-files.js';
import {managesEventFiles} from '../../../shared/event-files.js';
import {eventFileSummary,listEventFiles} from '../services/event-files-service.js';
import {previewLeadAvailability,confirmLeadAvailability} from '../services/lead-availability-service.js';
import {disconnect as disconnectExternal,retryExternalInbound} from '../services/external-connections-service.js';
import {externalIntegrationsRouter} from './external-integrations.js';
import {contractsRouter} from './contracts.js';
import {searchAdmin} from '../services/admin-search-service.js';
import { eventFinanceSummary } from "../services/event-finance-summary.js";
import {campaignRouter} from "./campaigns.js";
import {scenarioConfigSchema,scenarioOverridesSchema} from "../services/proposal-scenario-schema.js";
import { mergeDefaults } from "../../../shared/proposal-scenario.js";
import { secureDocumentUrl } from "../../../shared/document-access.js";
import { documentOrigin } from "../utils/public-document-url.js";
import { recoverDocumentAccess } from "../services/document-access-service.js";
import {getReceiptView} from "../services/receipt-service.js";
import {proposalVisualSchema} from "../services/proposal-visual-service.js";
import {reviewData,classifyData} from "../services/data-review-service.js";
import {revenueRecords} from "../services/revenue-records-service.js";
import {auditChanges,redactAudit} from "../../../shared/audit-summary.js";
import {integrationCatalog,testIntegration} from "../services/integration-catalog-service.js";
import {setSmsConsent,queueSmsEscalation} from "../services/integration-jobs-service.js";
import {reportingQuery} from "../services/reporting-query.js";
import {saveRoster,rosterDetail} from "../services/roster-service.js";
import { normalizeInvoice, invoiceBalanceSql } from "../../../shared/invoice-balance.js";
import { assertManagedUser, assertGrantablePermissions, assignUserPermissions } from '../services/user-access-service.js';
import { Router } from "express";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { proposalEditInput } from "../services/proposal-edit-input.js";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { authenticate, requirePermission } from "../middleware/auth.js";
import { writeAudit } from "../middleware/audit.js";
import { query, transaction } from "../db/pool.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError, notFound } from "../utils/errors.js";
import { paginationSchema, validate, uuid, money } from "../utils/validation.js";
import { calculateBookingPricing } from "../services/pricing-service.js";
import { checkAvailability } from "../services/availability-service.js";
import { logAutomationEvent, recordActivity } from "../services/activity-service.js";
import { getDashboardRangeFoundation } from "../services/dashboard-ranges-service.js";
import {
  createProposal,
  createUploadedProposal,
  buildProposalSnapshot,
  generateAndStoreProposal,
  getProposal,
  nextNumber,
  proposalPdfBuffer,
  proposalPreviewHtml,
  createProposalVersion,
  sendProposal
} from "../services/proposal-service.js";
import {
  createInvoice,
  updateDraftInvoice,
  generateAndStoreInvoice,
  getInvoice,
  sendInvoice
} from "../services/invoice-service.js";
import { proposalHtml, generateInvoicePdf, generatePaymentReceiptPdf, generateProposalDocx, generateProposalPdf } from "../services/document-service.js";
import {
  createRefund,
  getPayment,
  providerStatus,
  recordManualPayment
} from "../services/payment-service.js";
import { previewPaymentReminders } from "../services/payment-reminder-service.js";
import { getOperationalCalendar, getOperationalDashboard } from "../services/operational-intelligence-service.js";
import {
  failedInboundLeads,
  ingestProviderLead,
  integrationOverview,
  lolaLeadFields,
  retryInboundLead,
  resolveInboundLead,
  saveFieldMap,
  sourceQualityAnalytics,
  updateIntegrationState
} from "../services/social-lead-service.js";
import {
  cancelCommunication,
  brandedEmailHtml,
  createCommunicationDraft,
  createEmailTemplate,
  duplicateEmailTemplate,
  getCommunication,
  getEmailTemplate,
  listCommunications,
  listAutomations,
  listEmailTemplates,
  previewEmailTemplate,
  processDueJobs,
  retryCommunication,
  scheduleCommunication,
  sendCommunication,
  setTemplateStatus,
  triggerAutomations,
  updateAutomation,
  updateCommunicationDraft,
  updateEmailTemplate
} from "../services/automation-service.js";
import {
  createApprovalRevision,
  createCreativeApproval,
  getCreativeApproval,
  renameCreativeApproval,
  listCreativeApprovals,
  revokeCreativeApproval,
  sendCreativeApprovalRequest
} from "../services/creative-approval-service.js";
import {
  acknowledgeAssignment,
  addEventNote,
  attendantHome,
  cancelEventOperations,
  completeEvent,
  createChecklistTemplate,
  createIncident,
  generateRunSheetPdf,
  getEventOperations,
  instantiateChecklist,
  listChecklistTemplates,
  operationsAnalytics,
  rescheduleEvent,
  transitionOperationalStatus,
  updateChecklistItem,
  updateEquipmentLifecycle,
  updateGallery,
  updateIncident,
  upsertCreative,
  upsertEventContact
} from "../services/event-operations-service.js";
import {
  createOrSendGalleryDelivery,
  equipmentScanLookup,
  generateEquipmentLabelsPdf,
  replayOfflineAction,
  revokeGalleryDelivery,
  sendStaffBrief
} from "../services/field-operations-service.js";
import {
  dismissNotification,
  getNotificationPreferences,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadNotificationCount,
  updateNotificationPreferences
} from "../services/notification-service.js";
import {
  adminMedia,
  archiveCmsRecord,
  archiveMedia,
  createCmsRecord,
  getGalleryCategories,
  listCmsRecords,
  listMedia,
  publishCmsRecord,
  reorderCmsRecords,
  unpublishCmsRecord,
  updateCmsRecord,
  updateMedia,
  updateSiteSettings,
  uploadMedia,
  websiteContentDefaults,
  publicSitePayload,
  assertCanPublish,
} from "../services/website-cms-service.js";
import { getStorageProvider } from "../services/storage-service.js";
import { client360FileRouter } from "./client360-files.js";
import { sendEmail } from "../services/email-service.js";
import { cancelSystemJob, getSystemHealth, listSystemJobs, retrySelectedSystemJobs, retrySystemJob } from "../services/system-health-service.js";

import {stagingCmsRouter} from './staging-cms.js';
import {freezesPublicMutation} from '../services/staging-cms-service.js';
import {isStaging} from '../config/staging-safety.js';
import { adminPlanningRouter } from "./event-planning.js";
import { autoPlanningInvitation } from "../services/event-planning-service.js";
import { appearanceRouter } from "./appearance.js";
export const adminRouter = Router();

adminRouter.use(authenticate);
adminRouter.use(crmContactsRouter);
adminRouter.use(appearanceRouter);
adminRouter.use(adminPlanningRouter);
adminRouter.use(eventFilesRouter);
adminRouter.use('/integrations',externalIntegrationsRouter);
adminRouter.use(contractsRouter);
adminRouter.use((req,_res,next)=>{
  if(isStaging()&&!['GET','HEAD','OPTIONS'].includes(req.method)){
    if(req.path==='/settings'){
      const publicKeys=new Set(['business_name','business_email','contact_email','phone','website','service_area','instagram_url','tiktok_url','facebook_url','pinterest_url','copyright_text','brand_line','site_title','default_meta_description','default_og_image_media_id','canonical_domain','social_share_title','social_share_description','show_starting_price']);
      const keys=Object.keys(req.body||{});
      const operationalKeys=keys.filter(key=>!publicKeys.has(key));
      if(!operationalKeys.length&&keys.some(key=>publicKeys.has(key)))return next(new AppError('Public website V1 is frozen. Use the STAGING CMS channel.',409,'PUBLIC_CONTENT_FROZEN'));
      for(const key of keys)if(publicKeys.has(key))delete req.body[key];
    }else if(freezesPublicMutation(req.path,req.body)){
      return next(new AppError('Public website V1 is frozen. Use the STAGING CMS channel.',409,'PUBLIC_CONTENT_FROZEN'));
    }
  }
  next();
});
adminRouter.use('/website/staging',(req,res,next)=>isStaging()?next():next(new AppError('Staging CMS is unavailable in this environment.',404,'NOT_FOUND')),stagingCmsRouter);

const eventStatuses = ["INQUIRY", "TENTATIVE", "CONFIRMED", "PREPARING", "READY", "IN_PROGRESS", "COMPLETED", "CANCELLED", "DRAFT", "PENDING_CONTRACT", "PENDING_DEPOSIT"];
adminRouter.get('/clients/:id/opportunities',requirePermission('read:sales'),asyncHandler(async(req,res)=>res.json({opportunities:await clientOpportunities(uuid.parse(req.params.id))})));
adminRouter.get('/leads/:id/lifecycle',requirePermission('read:sales'),asyncHandler(async(req,res)=>res.json(await opportunityPreview(uuid.parse(req.params.id)))));
adminRouter.post('/leads/:id/reopen',requirePermission('write:sales'),asyncHandler(async(req,res)=>res.json(await reopenOpportunity(uuid.parse(req.params.id),req.body,req))));
adminRouter.post('/leads/:id/close-opportunity',requirePermission('write:sales'),asyncHandler(async(req,res)=>res.json(await closeOpportunity(uuid.parse(req.params.id),req.body,req))));
adminRouter.get('/proposals/:id/booking-handoff',requirePermission('read:finance'),asyncHandler(async(req,res)=>res.json(await bookingHandoffPreview(uuid.parse(req.params.id)))));
adminRouter.post('/proposals/:id/booking-handoff/repair',requirePermission('write:sales'),requirePermission('write:finance'),asyncHandler(async(req,res)=>res.json(await repairBookingHandoff(uuid.parse(req.params.id),req.body,req))));
const leadStatuses = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL_DRAFT", "PROPOSAL_SENT", "FOLLOW_UP", "WON", "LOST", "ARCHIVED"];
const taskStatuses = ["OPEN", "IN_PROGRESS", "DONE", "CANCELLED"];
const taskPriorities = ["LOW", "NORMAL", "HIGH", "URGENT"];
const proposalStatuses = ["DRAFT", "READY", "SENT", "VIEWED", "ACCEPTED", "DECLINED", "EXPIRED", "CONVERTED", "ARCHIVED"];
const invoiceStatuses = ["DRAFT", "SENT", "VIEWED", "PARTIALLY_PAID", "PARTIAL", "PAID", "OVERDUE", "VOID", "REFUNDED"];

function cleanPatch(body, allowed) {
  return Object.fromEntries(Object.entries(body).filter(([key, value]) => allowed.includes(key) && value !== undefined));
}

async function updateById({ table, id, body, allowed }) {
  const fields = Object.keys(cleanPatch(body, allowed));
  if (!fields.length) throw new AppError("No supported fields to update.", 400, "NO_FIELDS");
  const values = fields.map((field) => body[field]);
  values.push(id);
  const result = await query(
    `UPDATE ${table} SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(", ")}, updated_at=now()
     WHERE id=$${values.length} AND deleted_at IS NULL RETURNING *`,
    values
  );
  if (!result.rows[0]) throw notFound(table);
  return result.rows[0];
}

function requireAdminOverride(req) {
  const roles = req.user?.roles || [];
  return roles.includes("OWNER") || roles.includes("ADMIN");
}

function requireAnyPermission(...permissions) {
  return (req, _res, next) => {
    const userPermissions = req.user?.permissions || [];
    if (userPermissions.includes("*") || permissions.some((permission) => userPermissions.includes(permission))) return next();
    return next(new AppError("You do not have access to this area.", 403, "FORBIDDEN"));
  };
}

async function assertAssignableRoles(req, roles = []) {
  const requested = roles.filter(Boolean).map((role) => String(role).toUpperCase());
  if (requested.includes("ROOT")) throw new AppError("Root role assignment is not available in Admin.", 403, "ROOT_ROLE_BLOCKED");
  const actorRoles = req.user?.roles || [];
  const isOwner = actorRoles.includes("OWNER");
  const isSuperAdmin = actorRoles.includes("SUPER_ADMIN");
  if (!isOwner && requested.includes("OWNER")) throw new AppError("Only the owner can assign owner access.", 403, "OWNER_ESCALATION_BLOCKED");
  if (!isOwner && !isSuperAdmin && requested.some((role) => ["ADMIN", "SUPER_ADMIN"].includes(role))) {
    throw new AppError("Only owner or super admin users can assign administrative roles.", 403, "ADMIN_ESCALATION_BLOCKED");
  }
  if (!isOwner) {
    const permissions = await query("SELECT DISTINCT p.key FROM roles r JOIN role_permissions rp ON rp.role_id=r.id JOIN permissions p ON p.id=rp.permission_id WHERE r.name=ANY($1::text[])", [requested]);
    assertGrantablePermissions(req.user, permissions.rows.map(p => p.key));
  }
}

async function assignRoles(client, userId, roleNames = []) {
  const normalized = [...new Set(roleNames.filter(Boolean).map((role) => String(role).toUpperCase()))];
  if (!normalized.length) return;
  const roles = await client.query("SELECT id, name FROM roles WHERE name = ANY($1::text[])", [normalized]);
  if (roles.rows.length !== normalized.length) throw new AppError("One or more roles are not configured.", 422, "ROLE_NOT_FOUND");
  await client.query("DELETE FROM user_roles WHERE user_id=$1", [userId]);
  for (const role of roles.rows) {
    await client.query("INSERT INTO user_roles (user_id, role_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [userId, role.id]);
  }
}

function createAccountToken() {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, tokenHash };
}

function setupPasswordUrl(token) {
  return `${process.env.CLIENT_ORIGIN || "https://admin.thelolabooth.com"}/setup-password?token=${token}`;
}

function nullableText(value) {
  const text = value === null || value === undefined ? "" : String(value).trim();
  return text || null;
}

function phoneDigits(value) {
  return nullableText(value)?.replace(/\D/g, "") || null;
}

function mergeFill(target, source, fields) {
  const patch = {};
  for (const field of fields) {
    if ((target[field] === null || target[field] === undefined || target[field] === "") && source[field]) {
      patch[field] = source[field];
    }
  }
  return patch;
}

async function linkedCounts(client, entity, id) {
  const leadTables = [
    ["bookings", "lead_id"],
    ["proposals", "lead_id"],
    ["tasks", "lead_id"],
    ["files", "lead_id"],
    ["communications", "lead_id"],
    ["lead_source_events", "lead_id"],
    ["conversion_postbacks", "lead_id"]
  ];
  const clientTables = [
    ["events", "client_id"],
    ["bookings", "client_id"],
    ["proposals", "client_id"],
    ["invoices", "client_id"],
    ["payments", "client_id"],
    ["payment_attempts", "client_id"],
    ["refunds", "client_id"],
    ["tasks", "client_id"],
    ["files", "client_id"],
    ["communications", "client_id"],
    ["gallery_deliveries", "client_id"],
    ["website_gallery_items", "client_id"]
  ];
  const tables = entity === "lead" ? leadTables : clientTables;
  const counts = {};
  for (const [table, column] of tables) {
    const result = await client.query(`SELECT count(*)::int AS count FROM ${table} WHERE ${column}=$1`, [id]);
    counts[table] = result.rows[0].count;
  }
  return counts;
}

function listRoute(table, searchable = [], permission = "read:admin") {
  return [
    requirePermission(permission),
    validate(paginationSchema, "query"),
    asyncHandler(async (req, res) => {
      if (table==='files'&&!managesEventFiles(req.user))throw new AppError('Open an assigned event to view its available files.',403,'FORBIDDEN');
      const filters = req.validatedQuery;
      const page = filters.page;
      const pageSize = filters.pageSize || filters.page_size;
      const offset = (page - 1) * pageSize;
      const where = ["deleted_at IS NULL"];
      if (table === "clients") where.push("sales_qualified=true");
      if (["events","bookings"].includes(table)) where.push("sales_closed_at IS NULL");
      const params = [];
      if(filters.data_scope==="business" && ["leads","clients","events","bookings","proposals","invoices","payments","tasks"].includes(table))where.push("data_classification IN ('BUSINESS','UNREVIEWED')");
      if (filters.status && table !== "files" && !(["leads","clients","events","tasks"].includes(table) && ["ACTIVE","ALL","PAST","SCHEDULED","OPEN_ALL"].includes(filters.status))) {
        params.push(filters.status);
        where.push(`status = $${params.length}`);
      }
      if(table==='clients'&&['ACTIVE','PAST'].includes(filters.status))where.push((filters.status==='PAST'?'NOT ':'')+'client_work_active(clients.id)');
      if(table==='events'&&filters.status==='ACTIVE')where.push('event_work_active(events.id)');
      if(table==='tasks'){
        if(filters.status==='ACTIVE')where.push('task_work_actionable(tasks)');
        if(filters.status==='OPEN_ALL')where.push("status IN ('OPEN','IN_PROGRESS')");
        if(filters.status==='SCHEDULED')where.push("status IN ('OPEN','IN_PROGRESS') AND NOT task_work_actionable(tasks) AND (NOT task_event_preparation(tasks) OR EXISTS(SELECT 1 FROM events e WHERE e.id=tasks.event_id AND e.status NOT IN ('COMPLETED','CANCELLED') AND COALESCE(e.operational_status,'')<>'COMPLETED'))");
      }
      if (table === "leads") {
        where.push(filters.archived === "true" ? "archived_at IS NOT NULL" : "archived_at IS NULL");
        if(filters.opportunity_type){params.push(z.enum(['BOOKING','PARTNERSHIP']).parse(filters.opportunity_type));where.push('opportunity_type=$'+params.length);}
        if(filters.status === "ACTIVE") where.push("status NOT IN ('WON','LOST') AND converted_client_id IS NULL");
        if (!filters.status && !filters.funnel) where.push("NOT (status='WON' AND converted_client_id IS NOT NULL)");
        if (filters.funnel === 'qualified') where.push("status IN ('QUALIFIED','PROPOSAL_DRAFT','PROPOSAL_SENT','WON')");
        if (filters.funnel === 'booked') where.push("status='WON'");
        if (filters.source_group) { params.push(filters.source_group);where.push(`COALESCE(referral_source,lead_source,'Other')=$${params.length}`); }
        const timeColumn=['qualified','booked'].includes(filters.funnel)?'updated_at':'created_at';
        if(filters.from){params.push(filters.from);where.push(`${timeColumn}>=$${params.length}::timestamptz`);}
        if(filters.to){params.push(filters.to);where.push(`${timeColumn}<$${params.length}::timestamptz`);}

        if (filters.source) {
          params.push(filters.source);
          if(filters.source==='GOOGLE_ADS'){
            where.push(`(lead_source=$${params.length} OR NULLIF(first_touch->>'gclid','') IS NOT NULL OR NULLIF(first_touch->>'gbraid','') IS NOT NULL OR NULLIF(first_touch->>'wbraid','') IS NOT NULL OR (lower(COALESCE(utm_source,''))='google' AND lower(COALESCE(utm_medium,'')) IN ('cpc','ppc','paidsearch','paid_search')) OR (lower(COALESCE(first_touch->>'utm_source',''))='google' AND lower(COALESCE(first_touch->>'utm_medium','')) IN ('cpc','ppc','paidsearch','paid_search')))`);
          }else where.push(`(lead_source = $${params.length} OR source_subtype = $${params.length} OR provider = $${params.length} OR referral_source = $${params.length})`);
        }
        if (filters.campaign) {
          params.push(filters.campaign);
          where.push(`(campaign = $${params.length} OR campaign_name = $${params.length} OR utm_campaign = $${params.length})`);
        }
        if (filters.assigned_user) {
          params.push(filters.assigned_user);
          where.push(`assigned_user_id = $${params.length}`);
        }
        if (filters.event_date) {
          params.push(filters.event_date);
          where.push(`event_date = $${params.length}`);
        }
      }
      if (table === "events") {
        if (filters.date_from) {
          params.push(filters.date_from);
          where.push(`event_date >= $${params.length}`);
        }
        if (filters.date_to) {
          params.push(filters.date_to);
          where.push(`event_date <= $${params.length}`);
        }
        if (filters.event_type) {
          params.push(filters.event_type);
          where.push(`event_type = $${params.length}`);
        }
        if (req.query.booking_from) {
          params.push(req.query.booking_from);
          where.push(`EXISTS (SELECT 1 FROM bookings b WHERE b.event_id=${table}.id AND b.deleted_at IS NULL AND b.created_at >= $${params.length}::timestamptz)`);
        }
        if (req.query.booking_to) {
          params.push(req.query.booking_to);
          where.push(`EXISTS (SELECT 1 FROM bookings b WHERE b.event_id=${table}.id AND b.deleted_at IS NULL AND b.created_at < $${params.length}::timestamptz)`);
        }
        if (req.query.upcoming === "true") {
          where.push("event_date >= current_date");
          where.push("status IN ('CONFIRMED','PREPARING','READY','IN_PROGRESS')");
          if (req.query.to) {
            params.push(req.query.to);
            where.push(`event_date < $${params.length}::date`);
          }
        }
        if (filters.experience) {
          params.push(filters.experience);
          where.push("(experience_id = $" + params.length + " OR EXISTS (SELECT 1 FROM event_experiences ee WHERE ee.event_id=" + table + ".id AND ee.experience_id=$" + params.length + "))");
        }
        if (filters.package) {
          params.push(filters.package);
          where.push("(package_id = $" + params.length + " OR EXISTS (SELECT 1 FROM event_packages ep WHERE ep.event_id=" + table + ".id AND ep.package_id=$" + params.length + "))");
        }
        if (req.query.readiness === "staff") {
          where.push("event_date >= current_date AND event_date < current_date + interval '30 days'");
          where.push(`NOT EXISTS (SELECT 1 FROM staff_assignments sa WHERE sa.event_id=${table}.id AND sa.released_at IS NULL)`);
        }
        if (req.query.readiness === "equipment") {
          where.push("event_date >= current_date AND event_date < current_date + interval '30 days'");
          where.push(`NOT EXISTS (SELECT 1 FROM equipment_assignments ea WHERE ea.event_id=${table}.id AND ea.released_at IS NULL)`);
        }
      }
      if (table === "tasks") {
        if(req.user.roles.includes('ATTENDANT')&&!req.user.roles.some(role=>['OWNER','SUPER_ADMIN','ADMIN','EVENT_MANAGER'].includes(role))){params.push(req.user.id);where.push(`(assigned_user_id=$${params.length} OR event_id IN (SELECT sa.event_id FROM staff_assignments sa JOIN staff_profiles sp ON sp.id=sa.staff_profile_id WHERE sp.user_id=$${params.length} AND sa.released_at IS NULL))`);}

        if (filters.priority) {
          params.push(filters.priority);
          where.push(`priority = $${params.length}`);
        }
        if (filters.assigned_user) {
          params.push(filters.assigned_user);
          where.push(`assigned_user_id = $${params.length}`);
        }
        if (filters.due_from) {
          params.push(filters.due_from);
          where.push("due_date >= $"+params.length+"::date");
        }
        if (filters.due_to) {
          params.push(filters.due_to);
          where.push("due_date < $"+params.length+"::date");
        }
        if (filters.due_before) {
          params.push(filters.due_before);
          where.push("due_date < $"+params.length);
        }
        if (filters.overdue === "true" || filters.overdue === true) {
          where.push(`due_date < current_date AND status <> 'DONE'`);
        }
      }
      if (filters.search && searchable.length) {
        params.push(`%${filters.search}%`);
        where.push(`(${searchable.map((field) => `${field} ILIKE $${params.length}`).join(" OR ")})`);
      }
      const sortable = new Set(table === "files" ? ["created_at", "filename", "category"] : ["created_at", "updated_at", "event_date", "due_date", "display_order", "name", "status"]);
      const sortBy = sortable.has(filters.sort_by || filters.sort) ? (filters.sort_by || filters.sort) : "created_at";
      const direction = String(filters.sort_direction || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
      params.push(pageSize, offset);
      const rows = await query(
        `SELECT *${table==='clients'?", CASE WHEN client_work_active(clients.id) THEN 'Active' ELSE 'Past / no active bookings' END AS activity_status":""} FROM ${table} WHERE ${where.join(" AND ")} ORDER BY ${sortBy} ${direction} LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      const count = await query(`SELECT count(*)::int AS count FROM ${table} WHERE ${where.join(" AND ")}`, params.slice(0, -2));
      let data=table==='files'?rows.rows.map(eventFileSummary):rows.rows;
      if(table==='packages'&&data.length){const items=(await query("SELECT package_id,label FROM package_items WHERE package_id=ANY($1::uuid[]) ORDER BY display_order",[data.map(row=>row.id)])).rows;data=data.map(row=>({...row,items:items.filter(item=>item.package_id===row.id).map(item=>item.label)}));}
      if(table==='tasks'&&data.length){const ids=data.map(r=>r.id);data=(await query(`SELECT t.*,u.name AS owner_name,e.event_name,c.name AS client_name FROM tasks t LEFT JOIN users u ON u.id=t.assigned_user_id LEFT JOIN events e ON e.id=t.event_id LEFT JOIN clients c ON c.id=t.client_id WHERE t.id=ANY($1::uuid[]) ORDER BY array_position($1::uuid[],t.id)`,[ids])).rows;}
      res.json({ data, pagination: { page, pageSize, total: count.rows[0].count } });
    })
  ];
}

async function recordGeneratedFile({ req, document, entityType, entity }) {
  const result = await query(
    `INSERT INTO files (client_id, event_id, lead_id, category, filename, storage_provider, storage_key, mime_type, size_bytes, uploaded_by, visibility)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'INTERNAL') RETURNING *`,
    [
      entity.client_id || null,
      entity.event_id || null,
      entity.lead_id || null,
      entityType === "invoice" ? "INVOICE" : "PROPOSAL",
      document.filename,
      document.storageProvider,
      document.storageKey,
      document.mimeType,
      document.sizeBytes,
      req.user.id
    ]
  );
  return result.rows[0];
}

async function pickerRows(search, sql) {
  const term = `%${search || ""}%`;
  const result = await query(sql, [term]);
  return result.rows;
}

const proposalSchema = z.object({
  keepsake_station:keepsakeStationProposalInput.optional().nullable(),
  postcard_mailing_quantity:z.coerce.number().int().min(0).max(10000).optional(),
  pricing_quote_id:uuid.optional().nullable(),
  customer_notes:z.string().max(10000).optional().nullable(),
  customer_type:z.enum(["BUSINESS","INDIVIDUAL"]).optional(),
  scenario_enabled:z.boolean().optional(),
  scenario_overrides:scenarioOverridesSchema.optional(),
  visual_sections: proposalVisualSchema.optional(),
  lead_id: uuid.optional().nullable(),
  client_id: uuid.optional().nullable(),
  event_id: uuid.optional().nullable(),
  package_id: uuid.optional().nullable(),
  experience_id: uuid.optional().nullable(),
  package_ids: z.array(uuid).optional(),
  experience_ids: z.array(uuid).optional(),
  status: z.enum(proposalStatuses).optional(),
  valid_through: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  introduction: z.string().optional().nullable(),
  experience_name: z.string().optional().nullable(),
  experience_description: z.string().optional().nullable(),
  package_name: z.string().optional().nullable(),
  package_description: z.string().optional().nullable(),
  next_steps: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  package_amount: z.coerce.number().optional().nullable(),
  experience_surcharge: z.coerce.number().optional().nullable(),
  travel: z.coerce.number().optional().nullable(),
  other_fees: z.coerce.number().optional().nullable(),
  discount: z.coerce.number().optional().nullable(),
  tax_rate: z.coerce.number().optional().nullable(),
  deposit_type: z.enum(["PERCENTAGE", "FIXED"]).optional(),
  deposit_value: z.coerce.number().optional().nullable(),
  balance_due_date: z.string().optional().nullable(),
  proposal_type: z.enum(["WEDDING","PRIVATE_EVENT","CORPORATE","BRAND_ACTIVATION","CUSTOM"]).optional(),
  selected_experiences: z.array(z.object({
    experience_id: uuid.optional().nullable(),
    key: z.string().optional().nullable(),
    name: z.string().optional().nullable(),
    package_name: z.string().optional().nullable(),
    packages: z.array(z.object({
      package_id: uuid.optional().nullable(),
      campaign_id: uuid.optional(),
      campaign_offer_key: z.string().max(100).optional(),
      name: z.string().optional().nullable(),
      price: z.coerce.number().min(0).optional().nullable(),
      description: z.string().optional().nullable()
    }).passthrough()).optional(),
    price: z.coerce.number().min(0).optional().nullable(),
    headline: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    features: z.array(z.string()).optional(),
    visuals: z.record(z.string(), z.string()).optional()
  }).passthrough()).optional(),
  proposal_visuals: z.record(z.string(), z.any()).optional(),
  addons: z.array(z.object({
    addon_id: uuid,
    quantity: z.coerce.number().positive().default(1),
    unit_price: z.coerce.number().optional().nullable(),
    description: z.string().optional().nullable(),
    pricing_type: z.string().optional().nullable()
  })).optional()
}).passthrough();

const invoiceSchema = z.object({
  parent_invoice_id: uuid.optional().nullable(),
  proposal_id: uuid.optional().nullable(),
  client_id: uuid.optional().nullable(),
  event_id: uuid.optional().nullable(),
  due_date: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  depositOnly: z.boolean().optional(),
  items: z.array(z.object({
    description: z.string().min(1),
    quantity: z.coerce.number().positive().default(1),
    unit_price: z.coerce.number().min(0),
    taxable: z.boolean().optional(),
    stripe_tax_code:z.string().regex(/^txcd_\d{8}$/).optional().nullable(),
    tax_rate: z.coerce.number().min(0).optional(),
    discount: z.coerce.number().min(0).optional()
  })).optional()
}).passthrough();

adminRouter.get("/dashboard", requirePermission("read:dashboard"), asyncHandler(async (req, res) => {
  res.json(await getOperationalDashboard({ range: req.query.range || "today", user: req.user }));
}));

adminRouter.get("/dashboard/ranges", requirePermission("read:dashboard"), asyncHandler(async (_req, res) => {
  res.json(await getDashboardRangeFoundation());
}));

adminRouter.get("/system/health", requirePermission("read:settings"), asyncHandler(async (_req, res) => {
  res.json(await getSystemHealth());
}));

adminRouter.get("/system/jobs", requirePermission("read:settings"), asyncHandler(async (_req, res) => {
  res.json(await listSystemJobs());
}));

adminRouter.post("/system/jobs/:id/retry", requirePermission("write:settings"), asyncHandler(async (req, res) => {
  const job = await retrySystemJob(req.params.id);
  await writeAudit({ req, action: "automation_job_retried", entity: "automation_job", entityId: req.params.id, after: job });
  res.json(job);
}));

adminRouter.post("/system/jobs/retry-selected", requirePermission("write:settings"), asyncHandler(async (req, res) => {
  const result = await retrySelectedSystemJobs(req.body.ids || []);
  await writeAudit({ req, action: "automation_jobs_retried", entity: "automation_job", after: result });
  res.json(result);
}));

adminRouter.post("/system/jobs/:id/cancel", requirePermission("write:settings"), asyncHandler(async (req, res) => {
  const job = await cancelSystemJob(req.params.id);
  await writeAudit({ req, action: "automation_job_cancelled", entity: "automation_job", entityId: req.params.id, after: job });
  res.json(job);
}));

adminRouter.get("/notifications", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  res.json(await listNotifications(req.user, req.query));
}));

adminRouter.get("/notifications/count", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  res.json({ unread: await unreadNotificationCount(req.user) });
}));

adminRouter.post("/notifications/mark-all-read", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  res.json(await markAllNotificationsRead(req.user));
}));

adminRouter.get("/notifications/preferences", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  res.json(await getNotificationPreferences(req.user.id));
}));

adminRouter.patch("/notifications/preferences", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  const updated = await updateNotificationPreferences(req.user.id, req.body);
  await writeAudit({ req, action: "notification_preferences_changed", entity: "user", entityId: req.user.id, after: updated });
  res.json(updated);
}));

adminRouter.patch("/notifications/:id/read", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  res.json(await markNotificationRead(req.params.id, req.user));
}));

adminRouter.delete("/notifications/:id", requirePermission("read:notifications"), asyncHandler(async (req, res) => {
  res.json(await dismissNotification(req.params.id, req.user));
}));

adminRouter.post("/offline-actions/replay", requirePermission("read:attendant"), asyncHandler(async (req, res) => {
  res.status(202).json(await replayOfflineAction(req.user, req.body));
}));

adminRouter.get("/scan/equipment/:token", requireAnyPermission("event.operations.view", "read:attendant"), asyncHandler(async (req, res) => {
  res.json(await equipmentScanLookup(req.params.token, req.user, req.query.eventId || null));
}));

const closeoutInput=z.object({subject:z.string().trim().min(1).max(250).optional(),body:z.string().trim().min(1).max(12000).optional(),discount_code:z.string().trim().max(80).optional().nullable(),discount_percent:z.coerce.number().positive().max(100).optional().nullable(),discount_expires:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),approve:z.boolean().default(false)}).superRefine((v,ctx)=>{if(v.discount_code||v.discount_percent||v.discount_expires){if(!v.discount_code||!v.discount_percent||!v.discount_expires||!Number.isFinite(Date.parse(v.discount_expires))||new Date(v.discount_expires).toISOString().slice(0,10)!==v.discount_expires||Date.parse(v.discount_expires+'T23:59:59Z')<=Date.now())ctx.addIssue({code:'custom',message:'Provide a discount code, percentage and valid future expiration date.'});}});
adminRouter.get('/events/:id/closeout',requirePermission('read:events'),asyncHandler(async(req,res)=>res.json(await eventCloseout(uuid.parse(req.params.id)))));
adminRouter.post('/events/:id/closeout',requirePermission('write:events'),requireAnyPermission('communications.send','write:sales'),validate(closeoutInput),asyncHandler(async(req,res)=>res.json(await saveEventCloseout(uuid.parse(req.params.id),req.body,req))));

adminRouter.get("/leads", ...listRoute("leads", ["first_name", "last_name", "email", "phone", "event_type"], "read:sales"));

// One transaction keeps a bulk action and its audit history all-or-nothing.
adminRouter.post("/leads/bulk-action", requirePermission("write:sales"), validate(z.object({
  ids: z.array(uuid).min(1).max(100),
  action: z.enum(["archive", "restore", "delete"])
})), asyncHandler(async (req, res) => {
  const ids = [...new Set(req.body.ids)];
  const { action } = req.body;
  const result = await transaction(async (client) => {
    const before = await client.query("SELECT * FROM leads WHERE id=ANY($1::uuid[]) AND deleted_at IS NULL ORDER BY id FOR UPDATE", [ids]);
    if (before.rows.length !== ids.length) throw new AppError("Some selected leads are no longer available. Refresh and try again.", 409, "LEADS_CHANGED");
    const assignment = { archive: "archived_at=now()", restore: "archived_at=NULL", delete: "deleted_at=now()" }[action];
    const updated = await client.query(`UPDATE leads SET ${assignment}, updated_at=now() WHERE id=ANY($1::uuid[]) RETURNING *`, [ids]);
    for (const lead of before.rows) {
      await writeAudit({ req, action: { archive: "lead_archived", restore: "lead_restored", delete: "lead_deleted" }[action], entity: "lead", entityId: lead.id, before: lead, after: updated.rows.find(row => row.id === lead.id) });
    }
    return { count: updated.rows.length };
  });
  res.json(result);
}));

const leadSchema = z.object({
  opportunity_type: z.enum(["BOOKING","PARTNERSHIP"]).default("BOOKING"),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(7),
  event_date: z.string(),
  event_start_time: z.string().optional().nullable(),
  event_end_time: z.string().optional().nullable(),
  event_type: z.string().min(1),
  guest_count: z.number().int().optional().nullable(),
  venue_name: z.string().optional().nullable(),
  venue_address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  zip: z.string().optional().nullable(),
  preferred_experience_id: uuid.optional().nullable(),
  preferred_package_id: uuid.optional().nullable(),
  lead_source: z.string().trim().min(1).max(120).optional(),
  referral_source: z.string().optional().nullable(),
  message: z.string().optional().nullable(),
  assigned_user_id: uuid.optional().nullable(),
  status: z.enum(leadStatuses).default("NEW"),
  company: z.string().optional().nullable(),
  preferred_contact_method: z.string().optional().nullable(),
  estimated_budget: money.optional().nullable(),
  campaign: z.string().optional().nullable(),
  utm_source: z.string().optional().nullable(),
  utm_medium: z.string().optional().nullable(),
  utm_campaign: z.string().optional().nullable(),
  utm_content: z.string().optional().nullable(),
  marketing_email_opt_in: z.boolean().optional(),
  follow_up_date: z.string().optional().nullable(),
  notes: z.string().optional().nullable()
}).passthrough();

adminRouter.post("/leads", requirePermission("write:sales"), validate(leadSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await createAdminLead(req.body,req,{continueAnyway:Boolean(req.query.continueAnyway)}));
}));

adminRouter.get('/leads/:id/availability',requirePermission('read:sales'),requirePermission('read:events'),asyncHandler(async(req,res)=>res.json(await previewLeadAvailability(z.string().uuid().parse(req.params.id)))));
adminRouter.post('/leads/:id/availability',requirePermission('write:sales'),requirePermission('read:events'),asyncHandler(async(req,res)=>{
 const result=await confirmLeadAvailability(z.string().uuid().parse(req.params.id),z.object({confirmed:z.boolean(),fingerprint:z.string().optional(),calendarRevision:z.string().optional(),clientId:z.string().uuid().optional()}).parse(req.body),req.user);
 await recordActivity({actorUserId:req.user.id,entityType:'lead',entityId:req.params.id,action:'lead_availability_reviewed',summary:result.confirmed?'Staff confirmed availability':'Staff cleared availability approval'});
 await writeAudit({req,action:'lead_availability_reviewed',entity:'lead',entityId:req.params.id,after:result});
 res.json(result);
}));

adminRouter.get("/leads/:id", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const lead = await query("SELECT * FROM leads WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!lead.rows[0]) throw notFound("Lead");
  const [timeline, communications, proposals, tasks, files, packageResult, experienceResult] = await Promise.all([
    query("SELECT * FROM activities WHERE entity_type='lead' AND entity_id=$1 ORDER BY created_at DESC", [req.params.id]),
    query("SELECT * FROM communications WHERE lead_id=$1 AND deleted_at IS NULL ORDER BY occurred_at DESC", [req.params.id]),
    query("SELECT * FROM proposals WHERE lead_id=$1 AND deleted_at IS NULL ORDER BY created_at DESC", [req.params.id]),
    query("SELECT * FROM tasks WHERE lead_id=$1 AND deleted_at IS NULL ORDER BY due_date NULLS LAST", [req.params.id]),
    query("SELECT * FROM files WHERE lead_id=$1 AND deleted_at IS NULL ORDER BY created_at DESC", [req.params.id]),
    query("SELECT p.*, COALESCE(json_agg(pi.label ORDER BY pi.display_order) FILTER (WHERE pi.id IS NOT NULL),'[]') AS items FROM packages p LEFT JOIN package_items pi ON pi.package_id=p.id WHERE p.id=$1 GROUP BY p.id", [lead.rows[0].preferred_package_id]),
    query("SELECT * FROM experiences WHERE id=$1", [lead.rows[0].preferred_experience_id])
  ]);
  res.json({
    ...lead.rows[0],
    preferredPackage: packageResult.rows[0] || null,
    preferredExperience: experienceResult.rows[0] || null,
    timeline: timeline.rows,
    communications: communications.rows,
    proposals: proposals.rows,
    tasks: tasks.rows,
    files: files.rows
  });
}));

adminRouter.get("/leads/:id/duplicates", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const lead = (await query("SELECT * FROM leads WHERE id=$1 AND deleted_at IS NULL", [req.params.id])).rows[0];
  if (!lead) throw notFound("Lead");
  const email = nullableText(lead.normalized_email || lead.email)?.toLowerCase();
  const phone = phoneDigits(lead.normalized_phone || lead.phone);
  const candidates = await query(
    `SELECT id, first_name, last_name, email, phone, event_date, event_type, status, duplicate_status,
            duplicate_of_lead_id, created_at,
            CASE
              WHEN duplicate_of_lead_id=$1 OR $1=duplicate_of_lead_id THEN 'FLAGGED_DUPLICATE'
              WHEN $2::text IS NOT NULL AND lower(COALESCE(normalized_email,email))=$2 THEN 'EMAIL_MATCH'
              WHEN $3::text IS NOT NULL AND regexp_replace(COALESCE(normalized_phone, phone, ''), '\\D', '', 'g')=$3 THEN 'PHONE_MATCH'
              ELSE 'POSSIBLE_MATCH'
            END AS match_reason
     FROM leads
     WHERE deleted_at IS NULL
       AND id <> $1
       AND (
         duplicate_of_lead_id=$1
         OR $1=duplicate_of_lead_id
         OR ($2::text IS NOT NULL AND lower(COALESCE(normalized_email,email))=$2)
         OR ($3::text IS NOT NULL AND regexp_replace(COALESCE(normalized_phone, phone, ''), '\\D', '', 'g')=$3)
       )
     ORDER BY created_at DESC
     LIMIT 20`,
    [req.params.id, email, phone]
  );
  const withCounts = [];
  for (const candidate of candidates.rows) {
    withCounts.push({ ...candidate, linked_counts: await linkedCounts({ query }, "lead", candidate.id) });
  }
  res.json({ data: withCounts });
}));

adminRouter.post("/leads/:id/merge", requirePermission("write:sales"), validate(z.object({ sourceLeadId: uuid }), "body"), asyncHandler(async (req, res) => {
  if (req.params.id === req.body.sourceLeadId) throw new AppError("Choose two different leads to merge.", 400, "VALIDATION_ERROR");
  const merged = await transaction(async (client) => {
    const target = (await client.query("SELECT * FROM leads WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [req.params.id])).rows[0];
    const source = (await client.query("SELECT * FROM leads WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [req.body.sourceLeadId])).rows[0];
    if (!target) throw notFound("Target lead");
    if (!source) throw notFound("Source lead");

    const before = { target, source, sourceLinkedCounts: await linkedCounts(client, "lead", source.id) };
    const patch = mergeFill(target, source, [
      "first_name", "last_name", "email", "phone", "company", "preferred_contact_method",
      "event_date", "event_start_time", "event_end_time", "event_type", "guest_count",
      "venue_name", "venue_address", "city", "state", "zip", "preferred_experience_id",
      "preferred_package_id", "referral_source", "message", "assigned_user_id",
      "estimated_budget", "campaign", "follow_up_date", "notes", "utm_source",
      "utm_medium", "utm_campaign", "utm_content", "utm_term", "landing_page_url",
      "referrer_url", "consent_status", "consent_reference", "converted_client_id",
      "converted_event_id", "first_contacted_at", "response_time_minutes"
    ]);
    patch.normalized_email = target.normalized_email || source.normalized_email || nullableText(target.email || source.email)?.toLowerCase();
    patch.normalized_phone = target.normalized_phone || source.normalized_phone || phoneDigits(target.phone || source.phone);
    patch.source_details = { ...(source.source_details || {}), ...(target.source_details || {}) };
    patch.raw_provider_reference = { ...(source.raw_provider_reference || {}), ...(target.raw_provider_reference || {}) };
    patch.marketing_email_opt_in = target.marketing_email_opt_in || source.marketing_email_opt_in || false;
    patch.updated_at = new Date();

    const fields = Object.keys(patch);
    const values = fields.map((field) => ["raw_provider_reference", "source_details"].includes(field) ? JSON.stringify(patch[field]) : patch[field]);
    values.push(target.id);
    const updated = await client.query(
      `UPDATE leads SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(", ")} WHERE id=$${values.length} RETURNING *`,
      values
    );

    for (const table of ["bookings", "proposals", "tasks", "files", "communications", "lead_source_events", "conversion_postbacks"]) {
      await client.query(`UPDATE ${table} SET lead_id=$1 WHERE lead_id=$2`, [target.id, source.id]);
    }
    await client.query("UPDATE activities SET entity_id=$1 WHERE entity_type='lead' AND entity_id=$2", [target.id, source.id]);
    await client.query(
      `UPDATE leads
       SET duplicate_status='POSSIBLE_DUPLICATE', duplicate_of_lead_id=$1, deleted_at=now(), updated_at=now()
       WHERE id=$2`,
      [target.id, source.id]
    );
    await client.query(
      `INSERT INTO communications (lead_id, type, direction, subject, message_summary, user_id)
       VALUES ($1, 'NOTE', 'INTERNAL', 'Duplicate lead merged', $2, $3)`,
      [target.id, `Merged duplicate lead ${source.first_name || ""} ${source.last_name || ""}`.trim(), req.user.id]
    );
    return { before, after: updated.rows[0], mergedLeadId: source.id };
  });
  await recordActivity({ actorUserId: req.user.id, entityType: "lead", entityId: req.params.id, action: "lead_merged", summary: "Duplicate lead merged" });
  await writeAudit({ req, action: "lead_merged", entity: "lead", entityId: req.params.id, before: merged.before, after: { target: merged.after, mergedLeadId: merged.mergedLeadId } });
  res.json({ lead: merged.after, mergedLeadId: merged.mergedLeadId });
}));

adminRouter.patch("/leads/:id", requirePermission("write:sales"), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM leads WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Lead");
  if(before.rows[0].status==='LOST'&&req.body.status&&req.body.status!=='LOST')throw new AppError("Use Reopen opportunity to review the event and proposal together.",409,"OPPORTUNITY_REVIEW_REQUIRED");
  const allowed = [
    "first_name", "last_name", "email", "phone", "company", "preferred_contact_method",
    "event_type", "event_date", "event_start_time", "event_end_time", "venue_name",
    "venue_address", "city", "state", "zip", "guest_count", "preferred_package_id",
    "preferred_experience_id", "estimated_budget", "lead_source", "campaign", "referral_source",
    "assigned_user_id", "status", "follow_up_date", "notes", "message",
    "campaign", "utm_source", "utm_medium", "utm_campaign", "utm_content",
    "marketing_email_opt_in", "first_contacted_at", "opportunity_type"
  ];
  const fields = Object.keys(req.body).filter((key) => allowed.includes(key));
  if (!fields.length) throw new AppError("No supported fields to update.", 400, "NO_FIELDS");
  const values = fields.map((field) => req.body[field]);
  values.push(req.params.id);
  const updated = await query(`UPDATE leads SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(",")}, updated_at=now() WHERE id=$${values.length} RETURNING *`, values);
  if (fields.includes("first_contacted_at") || (fields.includes("status") && req.body.status === "CONTACTED")) {
    const contactedAt = req.body.first_contacted_at || new Date().toISOString();
    await query(
      `UPDATE leads
       SET first_contacted_at=COALESCE(first_contacted_at,$1),
           response_time_minutes=COALESCE(response_time_minutes, floor(extract(epoch from ($1::timestamptz - COALESCE(received_at, created_at))) / 60)::int)
       WHERE id=$2`,
      [contactedAt, req.params.id]
    );
  }
  await recordActivity({ actorUserId: req.user.id, entityType: "lead", entityId: req.params.id, action: fields.includes("status") ? "lead_status_changed" : fields.includes("assigned_user_id") ? "lead_assigned" : "lead_updated", summary: "Lead updated" });
  if (fields.includes("status")) await triggerAutomations({ triggerKey: "LEAD_STATUS_CHANGED", entityType: "lead", entityId: req.params.id, payload: { status: req.body.status } });
  await writeAudit({ req, action: fields.includes("status") ? "lead_status_changed" : fields.includes("assigned_user_id") ? "lead_assigned" : "lead_edited", entity: "lead", entityId: req.params.id, before: before.rows[0], after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.post("/leads/:id/notes", requirePermission("write:sales"), asyncHandler(async (req, res) => {
  const content = String(req.body.content || "").trim();
  if (!content) throw new AppError("Note content is required.", 400, "VALIDATION_ERROR");
  const lead = await query("SELECT id FROM leads WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!lead.rows[0]) throw notFound("Lead");
  const communication = await query(
    `INSERT INTO communications (lead_id, type, direction, subject, message_summary, user_id)
     VALUES ($1, 'NOTE', 'INTERNAL', 'Lead note', $2, $3) RETURNING *`,
    [req.params.id, content, req.user.id]
  );
  await recordActivity({ actorUserId: req.user.id, entityType: "lead", entityId: req.params.id, action: "note_added", summary: "Note added" });
  res.status(201).json(communication.rows[0]);
}));

adminRouter.get("/leads/:id/convert-preview", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const lead = await query(
    `SELECT l.*, p.name AS package_name, x.name AS experience_name
     FROM leads l
     LEFT JOIN packages p ON p.id=l.preferred_package_id
     LEFT JOIN experiences x ON x.id=l.preferred_experience_id
     WHERE l.id=$1 AND l.deleted_at IS NULL`,
    [req.params.id]
  );
  if (!lead.rows[0]) throw notFound("Lead");
  if(lead.rows[0].opportunity_type==='PARTNERSHIP')throw new AppError('Use Convert to Partner for this opportunity.',409,'PARTNERSHIP_CONVERSION_REQUIRED');
  const existingClient = await query("SELECT id, name, email, phone FROM clients WHERE lower(email)=lower($1) AND deleted_at IS NULL LIMIT 1", [lead.rows[0].email]);
  res.json({
    lead: lead.rows[0],
    clientAction: existingClient.rows[0] ? "REUSE_EXISTING" : "CREATE_NEW",
    existingClient: existingClient.rows[0] || null,
    eventPreview: {
      event_name: `${lead.rows[0].event_type} for ${lead.rows[0].first_name} ${lead.rows[0].last_name}`,
      event_date: lead.rows[0].event_date,
      venue_name: lead.rows[0].venue_name,
      package_name: lead.rows[0].package_name,
      experience_name: lead.rows[0].experience_name
    }
  });
}));

adminRouter.post("/leads/:id/convert", requirePermission("write:sales"), asyncHandler(async (req, res) => {
  const converted = await transaction(async (client) => {
    const leadResult = await client.query("SELECT * FROM leads WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [req.params.id]);
    const lead = leadResult.rows[0];
    if(lead?.opportunity_type==='PARTNERSHIP')throw new AppError('Use Convert to Partner for this opportunity.',409,'PARTNERSHIP_CONVERSION_REQUIRED');
    if (!lead) throw notFound("Lead");
    if(lead.converted_event_id){
      const [customer,event,booking]=await Promise.all([client.query('SELECT * FROM clients WHERE id=$1',[lead.converted_client_id]),client.query('SELECT * FROM events WHERE id=$1',[lead.converted_event_id]),client.query('SELECT * FROM bookings WHERE lead_id=$1 AND deleted_at IS NULL ORDER BY created_at LIMIT 1',[lead.id])]);
      return {client:customer.rows[0],event:event.rows[0],booking:booking.rows[0],duplicatePrevented:true};
    }

    let clientResult = await client.query("SELECT * FROM clients WHERE email=$1 AND deleted_at IS NULL", [lead.email]);
    let customer = clientResult.rows[0];
    if (!customer) {
      clientResult = await client.query(
        `INSERT INTO clients (name,email,phone,billing_address,client_type,referral_source)
         VALUES ($1,$2,$3,$4,'INDIVIDUAL',$5) RETURNING *`,
        [`${lead.first_name} ${lead.last_name}`, lead.email, lead.phone, [lead.venue_address, lead.city, lead.state, lead.zip].filter(Boolean).join(", "), lead.referral_source]
      );
      customer = clientResult.rows[0];
    }

    const eventResult = await client.query(
      `INSERT INTO events (event_name, client_id, event_type, event_date, start_time, end_time, venue_name, venue_address, guest_count, package_id, experience_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'PENDING_CONTRACT') RETURNING *`,
      [`${lead.event_type} for ${customer.name}`, customer.id, lead.event_type, lead.event_date, lead.event_start_time, lead.event_end_time, lead.venue_name, lead.venue_address, lead.guest_count, lead.preferred_package_id, lead.preferred_experience_id]
    );

    const pricing = await calculateBookingPricing({ packageId: lead.preferred_package_id, addonIds: req.body.addonIds || [] });
    const bookingResult = await client.query(
      `INSERT INTO bookings (event_id, client_id, lead_id, subtotal, add_ons_total, travel_fee, custom_charges, discount, total, deposit_required, amount_paid, balance_due, payment_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,'UNPAID') RETURNING *`,
      [eventResult.rows[0].id, customer.id, lead.id, pricing.packageSubtotal, pricing.addonSubtotal, pricing.travelFee, pricing.customCharges, pricing.discount, pricing.total, pricing.depositRequired, pricing.balanceDue]
    );
    if (Array.isArray(req.body.addonIds) && req.body.addonIds.length) {
      const addonRows = await client.query("SELECT id, price FROM addons WHERE id = ANY($1::uuid[]) AND active = true", [req.body.addonIds]);
      for (const addon of addonRows.rows) {
        await client.query(
          "INSERT INTO event_addons (event_id, addon_id, quantity, unit_price) VALUES ($1,$2,1,$3) ON CONFLICT DO NOTHING",
          [eventResult.rows[0].id, addon.id, addon.price]
        );
      }
    }
    await client.query("UPDATE clients SET sms_consent_status=$1,sms_consented_at=$2,sms_consent_source=$3,sms_opted_out_at=$4 WHERE id=$5 AND sms_consented_at IS NULL AND sms_opted_out_at IS NULL",[lead.sms_consent_status||'NOT_CONFIGURED',lead.sms_consented_at||null,lead.sms_consent_source||null,lead.sms_opted_out_at||null,customer.id]);
    await client.query("UPDATE clients SET first_touch=CASE WHEN first_touch='{}'::jsonb THEN $1 ELSE first_touch END,latest_touch=$2 WHERE id=$3",[lead.first_touch||{},lead.latest_touch||{},customer.id]);
    await client.query("UPDATE leads SET status='WON', converted_client_id=$1, converted_event_id=$2, updated_at=now() WHERE id=$3", [customer.id, eventResult.rows[0].id, lead.id]);
    return { client: customer, event: eventResult.rows[0], booking: bookingResult.rows[0] };
  });

  if(converted.duplicatePrevented)return res.json(converted);
  await recordActivity({ actorUserId: req.user.id, entityType: "lead", entityId: req.params.id, action: "lead_converted", summary: "Lead converted to booking" });
  await logAutomationEvent({ triggerKey: "booking_confirmed", entityType: "booking", entityId: converted.booking.id });
  await writeAudit({ req, action: "lead_converted", entity: "lead", entityId: req.params.id, after: converted });
  res.status(201).json(converted);
}));

const clientSchema = z.object({
  provisional: z.literal(true).optional(),
  first_name: z.string().optional().nullable(),
  last_name: z.string().optional().nullable(),
  name: z.string().optional(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  company: z.string().optional().nullable(),
  preferred_contact_method: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  zip: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  tags: z.array(z.string()).optional(),
  client_type: z.enum(["INDIVIDUAL", "CORPORATE", "PLANNER", "VENUE", "OTHER"]).default("INDIVIDUAL"),
  referral_source: z.string().optional().nullable()
}).passthrough();

adminRouter.get("/clients", ...listRoute("clients", ["name", "email", "phone", "company"], "read:sales"));

adminRouter.post("/clients", requirePermission("write:sales"), validate(clientSchema), asyncHandler(async (req, res) => {
  const name = req.body.name || [req.body.first_name, req.body.last_name].filter(Boolean).join(" ") || req.body.company;
  if (!name) throw new AppError("Client name is required.", 400, "VALIDATION_ERROR");
  if (!req.query.continueAnyway && (req.body.email || req.body.phone)) {
    const duplicate = await query(
      `SELECT id, name, email, phone FROM clients
       WHERE deleted_at IS NULL AND (($1::text IS NOT NULL AND lower(email)=lower($1)) OR ($2::text IS NOT NULL AND regexp_replace(phone, '\\D', '', 'g') = regexp_replace($2, '\\D', '', 'g')))
       LIMIT 1`,
      [req.body.email || null, req.body.phone || null]
    );
    if (duplicate.rows[0]) {
      const matchReason = req.body.email && String(duplicate.rows[0].email || "").toLowerCase() === String(req.body.email).toLowerCase()
        ? "EMAIL_MATCH"
        : "PHONE_MATCH";
      throw new AppError("Possible duplicate client found.", 409, "POSSIBLE_DUPLICATE", { duplicate: { ...duplicate.rows[0], match_reason: matchReason } });
    }
  }
  const body = { ...req.body, name, sales_qualified:req.body.provisional!==true, billing_address: [req.body.address, req.body.city, req.body.state, req.body.zip].filter(Boolean).join(", ") || null };
  const allowed = ["name", "first_name", "last_name", "email", "phone", "company", "preferred_contact_method", "address", "city", "state", "zip", "notes", "tags", "client_type", "referral_source", "billing_address", "sales_qualified"];
  const fields = Object.keys(cleanPatch(body, allowed));
  const values = fields.map((field) => body[field]);
  const inserted = await query(`INSERT INTO clients (${fields.join(",")}) VALUES (${fields.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values);
  await writeAudit({ req, action: "client_created", entity: "client", entityId: inserted.rows[0].id, after: inserted.rows[0] });
  res.status(201).json(inserted.rows[0]);
}));

adminRouter.get("/clients/:id", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const client = await query("SELECT * FROM clients WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!client.rows[0]) throw notFound("Client");
  const [events, proposals, invoices, payments, tasks, files, communications, activity, summary] = await Promise.all([
    query("SELECT * FROM events WHERE client_id=$1 AND deleted_at IS NULL AND sales_closed_at IS NULL ORDER BY event_date DESC", [req.params.id]),
    query("SELECT p.* FROM proposals p WHERE (p.client_id=$1 OR p.lead_id IN(SELECT id FROM leads WHERE converted_client_id=$1)) AND p.deleted_at IS NULL ORDER BY p.created_at DESC", [req.params.id]),
    query("SELECT * FROM invoices WHERE client_id=$1 AND deleted_at IS NULL ORDER BY due_date DESC", [req.params.id]),
    query("SELECT * FROM payments WHERE client_id=$1 AND deleted_at IS NULL ORDER BY payment_date DESC", [req.params.id]),
    query("SELECT * FROM tasks WHERE client_id=$1 AND deleted_at IS NULL ORDER BY due_date NULLS LAST", [req.params.id]),
    query("SELECT * FROM files WHERE client_id=$1 AND deleted_at IS NULL ORDER BY created_at DESC", [req.params.id]),
    query("SELECT * FROM communications WHERE client_id=$1 AND deleted_at IS NULL ORDER BY occurred_at DESC", [req.params.id]),
    query("SELECT * FROM activities WHERE entity_type='client' AND entity_id=$1 ORDER BY created_at DESC", [req.params.id]),
    query(`SELECT count(e.id)::int AS total_events, COALESCE(sum(b.total),0)::text AS lifetime_value, COALESCE(sum(b.balance_due),0)::text AS outstanding_balance
      FROM clients c LEFT JOIN events e ON e.client_id=c.id AND e.deleted_at IS NULL AND e.sales_closed_at IS NULL LEFT JOIN bookings b ON b.event_id=e.id AND b.deleted_at IS NULL WHERE c.id=$1`, [req.params.id])
  ]);
  // LOLA_CLIENT_FINANCE_RBAC_V2: sales users do not inherit finance records merely by reading a client.
  const mayReadFinance = req.user?.permissions?.includes('*') || req.user?.permissions?.includes('read:finance');
  const publicSummary = mayReadFinance ? summary.rows[0] : {
    total_events: summary.rows[0]?.total_events ?? events.rowCount,
    lifetime_value: null, outstanding_balance: null
  };
  res.json({ ...client.rows[0], summary: publicSummary, events: await Promise.all(events.rows.map(event=>recordJourney(event))), journey: events.rows.length?null:await recordJourney({id:null},req.params.id), proposals: proposals.rows, invoices: mayReadFinance ? invoices.rows.map(normalizeInvoice) : [], payments: mayReadFinance ? payments.rows : [], tasks: tasks.rows, files: files.rows.map(eventFileSummary), communications: communications.rows, activity: activity.rows });
}));

adminRouter.get("/clients/:id/duplicates", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const client = (await query("SELECT * FROM clients WHERE id=$1 AND deleted_at IS NULL", [req.params.id])).rows[0];
  if (!client) throw notFound("Client");
  const email = nullableText(client.email)?.toLowerCase();
  const phone = phoneDigits(client.phone);
  const candidates = await query(
    `SELECT id, name, email, phone, company, client_type, created_at,
            CASE
              WHEN $2::text IS NOT NULL AND lower(email)=$2 THEN 'EMAIL_MATCH'
              WHEN $3::text IS NOT NULL AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g')=$3 THEN 'PHONE_MATCH'
              ELSE 'POSSIBLE_MATCH'
            END AS match_reason
     FROM clients
     WHERE deleted_at IS NULL
       AND id <> $1
       AND (
         ($2::text IS NOT NULL AND lower(email)=$2)
         OR ($3::text IS NOT NULL AND regexp_replace(COALESCE(phone, ''), '\\D', '', 'g')=$3)
       )
     ORDER BY created_at DESC
     LIMIT 20`,
    [req.params.id, email, phone]
  );
  const withCounts = [];
  for (const candidate of candidates.rows) {
    withCounts.push({ ...candidate, linked_counts: await linkedCounts({ query }, "client", candidate.id) });
  }
  res.json({ data: withCounts });
}));

adminRouter.post("/clients/:id/merge", requirePermission("write:sales"), validate(z.object({ sourceClientId: uuid }), "body"), asyncHandler(async (req, res) => {
  if (req.params.id === req.body.sourceClientId) throw new AppError("Choose two different clients to merge.", 400, "VALIDATION_ERROR");
  const merged = await transaction(async (client) => {
    const target = (await client.query("SELECT * FROM clients WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [req.params.id])).rows[0];
    const source = (await client.query("SELECT * FROM clients WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [req.body.sourceClientId])).rows[0];
    if (!target) throw notFound("Target client");
    if (!source) throw notFound("Source client");

    const before = { target, source, sourceLinkedCounts: await linkedCounts(client, "client", source.id) };
    const patch = mergeFill(target, source, [
      "name", "first_name", "last_name", "email", "phone", "company", "preferred_contact_method",
      "address", "city", "state", "zip", "notes", "client_type", "referral_source",
      "billing_address", "marketing_email_opt_in"
    ]);
    patch.communication_preferences = { ...(source.communication_preferences || {}), ...(target.communication_preferences || {}) };
    patch.marketing_email_opt_in = target.marketing_email_opt_in || source.marketing_email_opt_in || false;
    patch.updated_at = new Date();

    const fields = Object.keys(patch);
    const values = fields.map((field) => field === "communication_preferences" ? JSON.stringify(patch[field]) : patch[field]);
    values.push(target.id);
    await client.query("UPDATE clients SET deleted_at=now(), updated_at=now() WHERE id=$1", [source.id]);
    const updated = await client.query(
      `UPDATE clients SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(", ")},
          tags=(SELECT ARRAY(SELECT DISTINCT tag FROM unnest(COALESCE(clients.tags, '{}') || COALESCE($${fields.length + 2}::text[], '{}')) AS tag WHERE tag IS NOT NULL AND tag <> ''))
       WHERE id=$${fields.length + 1}
       RETURNING *`,
      [...values, source.tags || []]
    );

    for (const table of ["events", "bookings", "proposals", "invoices", "payments", "payment_attempts", "refunds", "tasks", "files", "communications", "gallery_deliveries", "website_gallery_items"]) {
      await client.query(`UPDATE ${table} SET client_id=$1 WHERE client_id=$2`, [target.id, source.id]);
    }
    await client.query("UPDATE leads SET converted_client_id=$1 WHERE converted_client_id=$2", [target.id, source.id]);
    await client.query("UPDATE activities SET entity_id=$1 WHERE entity_type='client' AND entity_id=$2", [target.id, source.id]);
    await client.query(
      `INSERT INTO communications (client_id, type, direction, subject, message_summary, user_id)
       VALUES ($1, 'NOTE', 'INTERNAL', 'Duplicate client merged', $2, $3)`,
      [target.id, `Merged duplicate client ${source.name || source.email || source.id}.`, req.user.id]
    );
    return { before, after: updated.rows[0], mergedClientId: source.id };
  });
  await recordActivity({ actorUserId: req.user.id, entityType: "client", entityId: req.params.id, action: "client_merged", summary: "Duplicate client merged" });
  await writeAudit({ req, action: "client_merged", entity: "client", entityId: req.params.id, before: merged.before, after: { target: merged.after, mergedClientId: merged.mergedClientId } });
  res.json({ client: merged.after, mergedClientId: merged.mergedClientId });
}));

adminRouter.patch("/clients/:id", requirePermission("write:sales"), validate(clientSchema.partial()), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM clients WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Client");
  const body = { ...req.body };
  if (!body.name && (body.first_name || body.last_name)) body.name = [body.first_name ?? before.rows[0].first_name, body.last_name ?? before.rows[0].last_name].filter(Boolean).join(" ");
  if (body.address || body.city || body.state || body.zip) body.billing_address = [body.address, body.city, body.state, body.zip].filter(Boolean).join(", ");
  const updated = await updateById({ table: "clients", id: req.params.id, body, allowed: ["name", "first_name", "last_name", "email", "phone", "company", "preferred_contact_method", "address", "city", "state", "zip", "notes", "tags", "client_type", "referral_source", "billing_address"] });
  await writeAudit({ req, action: "client_edited", entity: "client", entityId: req.params.id, before: before.rows[0], after: updated });
  res.json(updated);
}));

const eventSchema = z.object({
  client_id: uuid,
  event_name: z.string().min(1),
  event_type: z.string().min(1),
  event_date: z.iso.date(),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).nullable(),
  end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).nullable(),
  setup_time: z.string().optional().nullable(),
  breakdown_time: z.string().optional().nullable(),
  venue_name: z.string().optional().nullable(),
  venue_address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  zip: z.string().optional().nullable(),
  guest_count: z.coerce.number().int().optional().nullable(),
  package_id: uuid.optional().nullable(),
  experience_id: uuid.optional().nullable(),
  status: z.enum(eventStatuses).default("TENTATIVE"),
  internal_notes: z.string().optional().nullable(),
  client_notes: z.string().optional().nullable(),
  backdrop: z.string().optional().nullable(),
  print_template: z.string().optional().nullable(),
  parking_loading_instructions: z.string().optional().nullable(),
  access_instructions: z.string().optional().nullable(),
  load_in_instructions: z.string().optional().nullable(),
  special_restrictions: z.string().optional().nullable(),
  setup_instructions: z.string().optional().nullable(),
  room_name: z.string().optional().nullable(),
  venue_contact_name: z.string().optional().nullable(),
  venue_contact_phone: z.string().optional().nullable(),
  power_requirements: z.string().optional().nullable(),
  wifi_notes: z.string().optional().nullable(),
  operational_status: z.enum(["PREPARING", "READY", "EN_ROUTE", "ON_SITE", "SETTING_UP", "LIVE", "BREAKDOWN", "COMPLETED", "ISSUE_REPORTED"]).optional(),
  gallery_status: z.enum(["NOT_STARTED", "PROCESSING", "READY", "DELIVERED", "ARCHIVED"]).optional(),
  gallery_url: z.string().optional().nullable()
}).passthrough();

function validateEventTimes(body) {
  if (body.start_time && body.end_time && body.end_time <= body.start_time) throw new AppError("End time must be after start time.", 400, "VALIDATION_ERROR");
  if (body.setup_time && body.start_time && body.setup_time > body.start_time) throw new AppError("Setup time must be before the event start.", 400, "VALIDATION_ERROR");
  if (body.breakdown_time && body.end_time && body.breakdown_time < body.end_time) throw new AppError("Breakdown time must be after the event end.", 400, "VALIDATION_ERROR");
}

adminRouter.get("/events", ...listRoute("events", ["event_name", "event_type", "venue_name"], "read:events"));

adminRouter.get("/events/checklist-templates", requirePermission("read:operations"), asyncHandler(async (_req, res) => {
  res.json(await listChecklistTemplates());
}));

adminRouter.post("/events/checklist-templates", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.status(201).json(await createChecklistTemplate(req.body));
}));

adminRouter.get("/my-events", requirePermission("read:attendant"), asyncHandler(async (req, res) => {
  res.json(await attendantHome(req.user));
}));

adminRouter.get("/my-events/:id", requirePermission("read:attendant"), asyncHandler(async (req, res) => {
  res.json(await getEventOperations(req.params.id, req.user));
}));

adminRouter.post("/events", requirePermission("write:events"), validate(eventSchema), asyncHandler(async (req, res) => {
  validateEventTimes(req.body);
  if (!req.query.continueAnyway) {
    const duplicate = await query(
      `SELECT id, event_number, event_name, event_date, start_time, venue_name, status
       FROM events
       WHERE deleted_at IS NULL
         AND client_id=$1
         AND event_date=$2::date
         AND COALESCE(start_time::text,'')=COALESCE($3::text,'')
         AND lower(event_name)=lower($4)
       ORDER BY created_at DESC
       LIMIT 1`,
      [req.body.client_id, req.body.event_date, req.body.start_time || null, req.body.event_name]
    );
    if (duplicate.rows[0]) {
      throw new AppError("Possible duplicate event found.", 409, "POSSIBLE_DUPLICATE", {
        duplicate: { ...duplicate.rows[0], match_reason: "CLIENT_DATE_TIME_TITLE_MATCH" }
      });
    }
  }
  const eventNumber = `EVT-${Date.now().toString().slice(-6)}`;
  const inserted = await transaction(async (client) => {
    const body = { ...req.body };
    delete body.package_ids;
    delete body.experience_ids;
    body.event_number = eventNumber;
    const fields = Object.keys(body);
    const values = fields.map((field) => body[field]);
    const event = (await client.query(`INSERT INTO events (${fields.join(",")}) VALUES (${fields.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values)).rows[0];
    const packageIds = [...new Set([...(req.body.package_ids || []), req.body.package_id].filter(Boolean))];
    const experienceIds = [...new Set([...(req.body.experience_ids || []), req.body.experience_id].filter(Boolean))];
    for (const [index, packageId] of packageIds.entries()) {
      await client.query("INSERT INTO event_packages (event_id, package_id, display_order) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [event.id, packageId, index]);
    }
    for (const [index, experienceId] of experienceIds.entries()) {
      await client.query("INSERT INTO event_experiences (event_id, experience_id, display_order) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [event.id, experienceId, index]);
    }
    return event;
  });
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: inserted.id, action: "event_created", summary: "Event created" });
  await writeAudit({ req, action: "event_created", entity: "event", entityId: inserted.id, after: inserted });
  res.status(201).json(inserted);
}));

adminRouter.get("/events/:id", requirePermission("read:events"), asyncHandler(async (req, res) => {
  const event = await query(
    `SELECT e.*, c.name AS client_name, c.email AS client_email, c.phone AS client_phone, c.company AS client_company,
      (SELECT x.minimum_before_confirmation FROM booking_payment_exceptions x WHERE x.event_id=e.id AND x.revoked_at IS NULL) AS approved_confirmation_minimum,
      p.name AS package_name, x.name AS experience_name, b.total AS booked_total, b.deposit_required,
      b.amount_paid, b.balance_due, b.payment_status
     FROM events e
     LEFT JOIN clients c ON c.id=e.client_id
     LEFT JOIN packages p ON p.id=e.package_id
     LEFT JOIN experiences x ON x.id=e.experience_id
     LEFT JOIN bookings b ON b.event_id=e.id AND b.deleted_at IS NULL
     WHERE e.id=$1 AND e.deleted_at IS NULL`,
    [req.params.id]
  );
  if (!event.rows[0]) throw notFound("Event");
  const [staff, equipment, tasks, files, payments, communications, activity, audit, addons, proposals, invoices, operations, packages, experiences] = await Promise.all([
    query(`SELECT sa.*, sp.name, sp.email, sp.phone FROM staff_assignments sa JOIN staff_profiles sp ON sp.id=sa.staff_profile_id WHERE sa.event_id=$1 AND sa.released_at IS NULL ORDER BY sa.created_at`, [req.params.id]),
    query(`SELECT ea.*, eq.name, eq.category, eq.status FROM equipment_assignments ea JOIN equipment eq ON eq.id=ea.equipment_id WHERE ea.event_id=$1 AND ea.released_at IS NULL ORDER BY ea.created_at`, [req.params.id]),
    query("SELECT * FROM tasks WHERE event_id=$1 AND deleted_at IS NULL ORDER BY due_date NULLS LAST", [req.params.id]),
    listEventFiles(req.params.id,req.user).then(rows=>({rows})),
    query("SELECT * FROM payments WHERE event_id=$1 AND deleted_at IS NULL ORDER BY payment_date DESC", [req.params.id]),
    query("SELECT * FROM communications WHERE event_id=$1 AND deleted_at IS NULL ORDER BY occurred_at DESC", [req.params.id]),
    query("SELECT * FROM activities WHERE entity_type='event' AND entity_id=$1 ORDER BY created_at DESC", [req.params.id]),
    query("SELECT * FROM audit_logs WHERE entity_type='event' AND entity_id=$1 ORDER BY created_at DESC", [req.params.id]),
    query("SELECT ea.*, a.name, a.pricing_type FROM event_addons ea JOIN addons a ON a.id=ea.addon_id WHERE ea.event_id=$1", [req.params.id]),
    query("SELECT * FROM proposals WHERE event_id=$1 AND deleted_at IS NULL ORDER BY created_at DESC", [req.params.id]),
    query("SELECT * FROM invoices WHERE event_id=$1 AND deleted_at IS NULL ORDER BY due_date DESC", [req.params.id]),
    getEventOperations(req.params.id, req.user),
    query("SELECT ep.package_id AS id, p.name, p.starting_price, ep.display_order FROM event_packages ep JOIN packages p ON p.id=ep.package_id WHERE ep.event_id=$1 ORDER BY ep.display_order, p.name", [req.params.id]),
    query("SELECT ee.experience_id AS id, x.name, x.base_price, ee.display_order FROM event_experiences ee JOIN experiences x ON x.id=ee.experience_id WHERE ee.event_id=$1 ORDER BY ee.display_order, x.name", [req.params.id])
  ]);
  res.json({ ...await recordJourney(eventFinanceSummary(event.rows[0], invoices.rows)), package_ids: packages.rows.map(row=>row.id), experience_ids: experiences.rows.map(row=>row.id), packages: packages.rows, experiences: experiences.rows, staff: staff.rows, equipment: equipment.rows, tasks: tasks.rows, files: files.rows.map(eventFileSummary), payments: payments.rows, communications: communications.rows, activity: activity.rows, audit: audit.rows, addons: addons.rows, proposals: proposals.rows, invoices: invoices.rows.map(normalizeInvoice), operations });
}));

adminRouter.patch("/events/:id", requirePermission("write:events"), validate(eventSchema.partial().extend({status:z.enum(eventStatuses).optional()})), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM events WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Event");
  validateEventTimes({ ...before.rows[0], ...req.body });
  const updated = await transaction(async (client) => {
    await lockBookingReservations();
    const current=(await client.query('SELECT * FROM events WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[req.params.id])).rows[0];
    const proposed={...current,...req.body};
    validateEventTimes(proposed);
    const scheduleChanged=['event_date','start_time','end_time','setup_time','breakdown_time'].some(key=>key in req.body&&String(req.body[key]||'')!==String(current[key]||''));
    if(scheduleChanged&&proposed.start_time&&proposed.end_time){
      const warnings=await rescheduleWarnings(req.params.id,proposed);
      if(warnings.staff_conflicts+warnings.equipment_conflicts>0)throw new AppError('The proposed times conflict with assigned staff or equipment. Review assignments before saving.',409,'EVENT_SCHEDULE_CONFLICT',warnings);
    }
    const patch = { ...req.body };
    delete patch.package_ids;
    delete patch.experience_ids;
    let event = before.rows[0];
    const allowed = ["client_id", "event_name", "event_type", "event_date", "start_time", "end_time", "setup_time", "breakdown_time", "venue_name", "venue_address", "city", "state", "zip", "guest_count", "package_id", "experience_id", "status", "internal_notes", "client_notes", "backdrop", "print_template", "parking_loading_instructions", "access_instructions", "load_in_instructions", "special_restrictions", "setup_instructions", "room_name", "venue_contact_name", "venue_contact_phone", "power_requirements", "wifi_notes", "operational_status", "gallery_status", "gallery_url"];
    const fields = Object.keys(patch).filter(key=>allowed.includes(key));
    if (fields.length) {
      const values = fields.map(field=>patch[field]);
      values.push(req.params.id);
      event = (await client.query(`UPDATE events SET ${fields.map((field,index)=>`${field}=$${index+1}`).join(", ")}, updated_at=now() WHERE id=$${values.length} AND deleted_at IS NULL RETURNING *`, values)).rows[0];
    }
    if (req.body.package_ids) {
      await client.query("DELETE FROM event_packages WHERE event_id=$1", [req.params.id]);
      for (const [index, packageId] of [...new Set(req.body.package_ids.filter(Boolean))].entries()) {
        await client.query("INSERT INTO event_packages (event_id, package_id, display_order) VALUES ($1,$2,$3)", [req.params.id, packageId, index]);
      }
    }
    if (req.body.experience_ids) {
      await client.query("DELETE FROM event_experiences WHERE event_id=$1", [req.params.id]);
      for (const [index, experienceId] of [...new Set(req.body.experience_ids.filter(Boolean))].entries()) {
        await client.query("INSERT INTO event_experiences (event_id, experience_id, display_order) VALUES ($1,$2,$3)", [req.params.id, experienceId, index]);
      }
    }
    return event;
  });
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: req.body.status ? "event_status_changed" : "event_edited", summary: req.body.status ? `Event status changed to ${req.body.status}` : "Event edited" });
  await writeAudit({ req, action: req.body.status ? "event_status_changed" : "event_edited", entity: "event", entityId: req.params.id, before: before.rows[0], after: updated });
  if (["CONFIRMED","PREPARING","READY"].includes(updated.status)) await autoPlanningInvitation(req.params.id);
  res.json(updated);
}));

adminRouter.get("/events/:id/operations", requirePermission("read:operations"), asyncHandler(async (req, res) => {
  res.json(await getEventOperations(req.params.id, req.user));
}));

adminRouter.post("/events/:id/operations/status", requireAnyPermission("write:operations", "read:attendant"), asyncHandler(async (req, res) => {
  res.json(await transitionOperationalStatus(req.params.id, req.body.status, req.user, req.body));
}));

adminRouter.post("/events/:id/operations/complete", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.json(await completeEvent(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/operations/reschedule", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.json(await rescheduleEvent(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/operations/cancel", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.json(await cancelEventOperations(req.params.id, req.user));
}));

adminRouter.post("/events/:id/checklists/instantiate", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.status(201).json(await instantiateChecklist(req.params.id, req.body.template_id || null, req.user));
}));

adminRouter.patch("/events/:id/checklist-items/:itemId", requireAnyPermission("write:operations", "read:attendant"), asyncHandler(async (req, res) => {
  res.json(await updateChecklistItem(req.params.id, req.params.itemId, req.body, req.user));
}));

adminRouter.post("/events/:id/contacts", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.status(201).json(await upsertEventContact(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/notes", requireAnyPermission("write:operations", "read:attendant"), asyncHandler(async (req, res) => {
  res.status(201).json(await addEventNote(req.params.id, req.body, req.user));
}));

adminRouter.patch("/events/:id/creative", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.json(await upsertCreative(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/incidents", requireAnyPermission("write:operations", "read:attendant"), asyncHandler(async (req, res) => {
  res.status(201).json(await createIncident(req.params.id, req.body, req.user));
}));

adminRouter.patch("/events/:id/incidents/:incidentId", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.json(await updateIncident(req.params.id, req.params.incidentId, req.body, req.user));
}));

adminRouter.patch("/events/:id/gallery", requirePermission("write:operations"), asyncHandler(async (req, res) => {
  res.json(await updateGallery(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/staff-briefs/send", requirePermission("staff.brief.send"), asyncHandler(async (req, res) => {
  res.status(202).json(await sendStaffBrief(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/gallery-delivery/send", requirePermission("gallery.delivery.send"), asyncHandler(async (req, res) => {
  res.status(201).json(await createOrSendGalleryDelivery(req.params.id, req.body, req.user));
}));

adminRouter.post("/events/:id/gallery-delivery/revoke", requirePermission("gallery.delivery.send"), asyncHandler(async (req, res) => {
  const result = await revokeGalleryDelivery(req.params.id, req.user);
  await writeAudit({ req, action: "delivery_token_revoked", entity: "event", entityId: req.params.id, after: result });
  res.json(result);
}));

adminRouter.get("/events/:id/run-sheet.pdf", requireAnyPermission("read:operations", "read:attendant"), asyncHandler(async (req, res) => {
  const buffer = await generateRunSheetPdf(req.params.id, req.user);
  res.type("application/pdf").attachment(`event-run-sheet-${req.params.id.slice(0, 8)}.pdf`).send(buffer);
}));

adminRouter.post("/events/:id/cancel", requirePermission("write:events"), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM events WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Event");
  const updated = await query("UPDATE events SET status='CANCELLED', updated_at=now() WHERE id=$1 RETURNING *", [req.params.id]);
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "event_cancelled", summary: "Event cancelled" });
  await writeAudit({ req, action: "event_cancelled", entity: "event", entityId: req.params.id, before: before.rows[0], after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

for (const [resource,table,permission] of [["users","users","read:tasks"],["staff","staff_profiles","read:events"],["equipment","equipment","read:events"]]) {
  adminRouter.get(`/pickers/${resource}`,requirePermission(permission),asyncHandler(async(req,res)=>{
    const result=await query(`SELECT id,name AS label FROM ${table} WHERE deleted_at IS NULL AND name ILIKE $1 ORDER BY name LIMIT 50`,[`%${String(req.query.q||'').slice(0,100)}%`]);
    res.json({data:result.rows});
  }));
}

adminRouter.get("/pickers/clients", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT id, name AS label, email AS subtitle FROM clients WHERE deleted_at IS NULL AND sales_qualified AND (name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1) ORDER BY name LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/pickers/leads", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT id, first_name || ' ' || last_name AS label, email AS subtitle FROM leads WHERE deleted_at IS NULL AND (first_name ILIKE $1 OR last_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1) ORDER BY created_at DESC LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/pickers/events", requirePermission("read:events"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT e.id, e.event_name AS label, c.name || COALESCE(' · ' || e.event_date::text, '') AS subtitle, e.client_id FROM events e LEFT JOIN clients c ON c.id=e.client_id WHERE e.deleted_at IS NULL AND e.sales_closed_at IS NULL AND (e.event_name ILIKE $1 OR e.event_type ILIKE $1 OR e.venue_name ILIKE $1 OR c.name ILIKE $1) ORDER BY e.event_date DESC NULLS LAST LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/pickers/packages", requirePermission("read:content"), asyncHandler(async (req, res) => {
  const experienceId = req.query.experience_id ? uuid.parse(req.query.experience_id) : null;
  const {rows} = await query(`SELECT p.id, p.name AS label, p.starting_price, p.pricing_mode, p.experience_id,
    COALESCE(e.name || ' · ', '') || CASE WHEN p.pricing_mode='CUSTOM' THEN 'Request Pricing' ELSE '$' || p.starting_price::text END AS subtitle
    FROM packages p LEFT JOIN experiences e ON e.id=p.experience_id
    WHERE p.deleted_at IS NULL AND p.active=true AND (p.name ILIKE $1 OR p.description ILIKE $1 OR e.name ILIKE $1)
    AND ($2::uuid IS NULL OR p.experience_id=$2) ORDER BY e.display_order,p.display_order,p.name LIMIT 50`,
    [`%${String(req.query.q||'').slice(0,100)}%`,experienceId]);
  res.json({ data: rows });
}));

adminRouter.get("/pickers/experiences", requirePermission("read:content"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT id, name AS label, slug AS subtitle FROM experiences WHERE deleted_at IS NULL AND active=true AND (name ILIKE $1 OR description ILIKE $1) ORDER BY display_order, name LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/pickers/addons", requirePermission("read:content"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT id, name AS label, price, CASE WHEN pricing_type='CUSTOM' THEN 'Request Pricing' ELSE '$' || price::text END AS subtitle, pricing_type FROM addons WHERE deleted_at IS NULL AND active=true AND (name ILIKE $1 OR description ILIKE $1) ORDER BY display_order, name LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/pickers/proposals", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT p.id, p.proposal_number || COALESCE(' - ' || c.name, '') AS label, p.status || ' · $' || p.total::text AS subtitle FROM proposals p LEFT JOIN clients c ON c.id=p.client_id WHERE p.deleted_at IS NULL AND (p.proposal_number ILIKE $1 OR c.name ILIKE $1) ORDER BY p.created_at DESC LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/pickers/invoices", requirePermission("read:finance"), asyncHandler(async (req, res) => {
  const rows = await pickerRows(req.query.q, "SELECT i.id, i.invoice_number || COALESCE(' - ' || c.name, '') AS label, i.status || ' · $' || COALESCE(i.amount_outstanding, i.balance_due)::text AS subtitle FROM invoices i LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN leads l ON l.id=i.lead_id WHERE i.deleted_at IS NULL AND (i.invoice_number ILIKE $1 OR c.name ILIKE $1) ORDER BY i.created_at DESC LIMIT 25");
  res.json({ data: rows });
}));

adminRouter.get("/proposals", requirePermission("read:sales"), validate(paginationSchema, "query"), asyncHandler(async (req, res) => {
  const filters = req.validatedQuery;
  const pageSize = filters.pageSize || filters.page_size;
  const offset = (filters.page - 1) * pageSize;
  const params = [];
  const where = ["p.deleted_at IS NULL"];
  if(filters.data_scope==="business")where.push("p.data_classification IN ('BUSINESS','UNREVIEWED')");
  const activity=filters.funnel||filters.activity;
  const timeColumn=activity==='accepted'?'p.accepted_at':activity==='sent'?'p.sent_at':'p.created_at';
  if(filters.from){params.push(filters.from);where.push(timeColumn+">=$"+params.length+"::timestamptz");}
  if(filters.to){params.push(filters.to);where.push(timeColumn+"<$"+params.length+"::timestamptz");}

  if (filters.status) {
    params.push(filters.status);
    where.push(`p.status=$${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    where.push(`(p.proposal_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR e.event_name ILIKE $${params.length} OR pkg.name ILIKE $${params.length})`);
  }
  const sortMap = { proposal_number: "p.proposal_number", client: "c.name", event_date: "e.event_date", package: "pkg.name", total: "p.total", status: "p.status", created_at: "p.created_at", sent_at: "p.sent_at", valid_through: "p.valid_through", owner: "u.name" };
  const sortBy = sortMap[filters.sort_by || filters.sort] || "p.created_at";
  const direction = String(filters.sort_direction || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  params.push(pageSize, offset);
  const from = `FROM proposals p LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN events e ON e.id=p.event_id LEFT JOIN packages pkg ON pkg.id=p.package_id LEFT JOIN users u ON u.id=p.owner_user_id WHERE ${where.join(" AND ")}`;
  const select = `SELECT p.*, c.name AS client_name, e.event_name, e.event_date, pkg.name AS package_name, u.name AS owner_name ${from}`;
  const grouped = ["sent", "accepted"].includes(filters.funnel);
  const resultSort = ({"c.name":"client_name","e.event_date":"event_date","pkg.name":"package_name","u.name":"owner_name"})[sortBy] || sortBy.replace("p.", "");
  const rows = await query(grouped
    ? `WITH filtered AS (${select}), deduped AS (SELECT DISTINCT ON (COALESCE(lead_id,id)) * FROM filtered ORDER BY COALESCE(lead_id,id),created_at DESC,id) SELECT * FROM deduped ORDER BY ${resultSort} ${direction} NULLS LAST LIMIT $${params.length-1} OFFSET $${params.length}`
    : `${select} ORDER BY ${sortBy} ${direction} NULLS LAST LIMIT $${params.length-1} OFFSET $${params.length}`, params);
  const count = await query(`SELECT count(${grouped ? "DISTINCT COALESCE(p.lead_id,p.id)" : "*"})::int AS count ${from}`,params.slice(0,-2));
  res.json({ data: rows.rows, pagination: { page: filters.page, pageSize, total: count.rows[0].count } });
}));

adminRouter.post("/proposals/preview", requirePermission("write:sales"), validate(proposalSchema), asyncHandler(async (req,res)=>{
  const snapshot=await buildProposalSnapshot({...req.body,scenario_enabled:true},req.user);
  const proposal={content:snapshot.content,pricing_snapshot:snapshot.pricing,line_items_snapshot:snapshot.lineItems,selected_experiences:snapshot.selectedExperiences,proposal_title:snapshot.proposalTitle,proposal_date:snapshot.proposalDate,valid_through:snapshot.validThrough,proposal_type:snapshot.proposalType};
  res.json({scenario:snapshot.content.scenario,pricing:snapshot.pricing,html:proposalHtml(proposal)});
}));

adminRouter.get("/proposal-scenario-template", requirePermission("read:sales"), asyncHandler(async(req,res)=>{
  const row=(await query("SELECT * FROM proposal_document_templates WHERE key='scenario_composer' AND active=true")).rows[0];
  if(!row)throw new AppError("Apply migration 036 to enable proposal scenarios.",503,"PROPOSAL_TEMPLATE_UNAVAILABLE");
  res.json({...row,config:mergeDefaults(row.config)});
}));
adminRouter.patch("/proposal-scenario-template", requirePermission("write:settings"), validate(z.object({version:z.number().int(),config:scenarioConfigSchema})), asyncHandler(async(req,res)=>{
  const before=(await query("SELECT * FROM proposal_document_templates WHERE key='scenario_composer'")).rows[0];
  const row=(await query("UPDATE proposal_document_templates SET config=$1,version=version+1,updated_at=now() WHERE key='scenario_composer' AND version=$2 RETURNING *",[JSON.stringify(req.body.config),req.body.version])).rows[0];
  if(!row)throw new AppError("Another user updated these defaults. Reload before saving.",409,"TEMPLATE_VERSION_CONFLICT");
  await writeAudit({req,action:"proposal_template_updated",entity:"proposal_document_template",entityId:row.id,before,after:row});
  res.json(row);
}));

adminRouter.post("/proposals", requirePermission("write:sales"), validate(proposalSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await createProposal(req));
}));

adminRouter.post("/proposals/upload", requireAnyPermission("proposals.upload", "write:sales"), validate(proposalSchema.extend({
  pdf_base64: z.string().min(1),
  filename: z.string().min(1).optional(),
  proposal_number: z.string().optional(),
  proposal_title: z.string().optional(),
  proposal_date: z.string().optional(),
  proposal_type: z.enum(["WEDDING","PRIVATE_EVENT","CORPORATE","BRAND_ACTIVATION","CUSTOM"]).optional(),
  selected_experiences: z.array(z.object({
    experience_id: uuid.optional().nullable(),
    key: z.string().optional().nullable(),
    name: z.string().optional().nullable(),
    package_name: z.string().optional().nullable(),
    price: z.coerce.number().min(0).optional().nullable(),
    headline: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    features: z.array(z.string()).optional(),
    visuals: z.record(z.string(), z.string()).optional()
  }).passthrough()).optional(),
  proposal_visuals: z.record(z.string(), z.any()).optional(),
  total_investment: z.coerce.number().optional().nullable()
})), asyncHandler(async (req, res) => {
  res.status(201).json(await createUploadedProposal(req));
}));

adminRouter.get("/proposals/:id", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const proposal = await getProposal(req.params.id);
  const versions = await query("SELECT id, version_number, created_at, created_by FROM proposal_versions WHERE proposal_id=$1 ORDER BY version_number DESC", [req.params.id]);
  res.json({ ...proposal, editable_input: proposalEditInput(proposal), public_url: secureDocumentUrl(documentOrigin(), "proposal", proposal), versions: versions.rows,latest_delivery:await latestProposalDelivery(proposal.id),email_preview:proposalReviewEmail(proposal) });
}));

adminRouter.patch("/proposals/:id", requirePermission("write:sales"), validate(proposalSchema.partial()), asyncHandler(async (req, res) => {
  const before = await getProposal(req.params.id);
  if(['SENT','VIEWED','EXPIRED'].includes(before.status))return res.json(await saveSentProposalRevision(req,before));
  if (!["DRAFT", "READY"].includes(before.status)) throw new AppError("Accepted or closed proposals need a controlled amendment.", 409, "PROPOSAL_NOT_EDITABLE");
  if(req.body.status&&!["DRAFT","READY"].includes(req.body.status))throw new AppError("Use the reviewed send flow to publish a proposal.",422,"PROPOSAL_STATUS_REQUIRED");
  const merged = { ...proposalEditInput(before), ...req.body };
  if (req.body.custom_services && !req.body.custom_line_items) merged.custom_line_items = [];
  const snapshot = await buildProposalSnapshot(merged,req.user);
  const updated = await transaction(async (client) => {
    await client.query('SELECT id FROM proposals WHERE id=$1 FOR UPDATE',[req.params.id]);
    if((await client.query("SELECT 1 FROM proposal_send_batches WHERE proposal_id=$1 AND status IN ('PROCESSING','UNKNOWN') LIMIT 1",[req.params.id])).rowCount)throw new AppError('Delivery is processing or uncertain. Resolve it before editing.',409,'PROPOSAL_DELIVERY_UNCERTAIN');

    const result = await client.query(
      `UPDATE proposals SET lead_id=$1, client_id=$2, event_id=$3, package_id=$4, experience_id=$5, status=$6, notes=$7, total=$8, valid_through=$9, content=$10, pricing_snapshot=$11, line_items_snapshot=$12, document_template_key=$13, editable_sections=$14, proposal_title=$15, proposal_date=$16, proposal_type=$17, selected_experiences=$18, proposal_visuals=$19, updated_at=now()
       WHERE id=$20 AND deleted_at IS NULL AND status IN ('DRAFT','READY') RETURNING *`,
      [merged.lead_id || null, merged.client_id || snapshot.client.id || null, merged.event_id || null, merged.package_id || null, merged.experience_id || null, merged.status || before.status, merged.notes || null, snapshot.pricing.total, snapshot.validThrough, JSON.stringify(snapshot.content), JSON.stringify(snapshot.pricing), JSON.stringify(snapshot.lineItems), snapshot.documentTemplateKey, JSON.stringify(snapshot.editableSections), snapshot.proposalTitle, snapshot.proposalDate, snapshot.proposalType, JSON.stringify(snapshot.selectedExperiences), JSON.stringify(snapshot.proposalVisuals), req.params.id]
    );
    if (!result.rows[0]) throw notFound("Proposal");
    await client.query("UPDATE proposals SET visual_sections=$2 WHERE id=$1",[result.rows[0].id,JSON.stringify(snapshot.visualSections)]);
    result.rows[0].visual_sections=snapshot.visualSections;
    await createProposalVersion(client, result.rows[0], req.user.id);
    return result.rows[0];
  });
  await writeAudit({ req, action: "proposal_updated", entity: "proposal", entityId: req.params.id, before, after: updated });
  res.json(updated);
}));

adminRouter.post("/proposals/:id/duplicate", requirePermission("write:sales"), asyncHandler(async (req, res) => {
  const original = await getProposal(req.params.id);
  const duplicated = await transaction(async (client) => {
    const proposalNumber = await nextNumber(client, "next_proposal_number", "proposal_prefix", "PROP");
    const inserted = await client.query(
      `INSERT INTO proposals (proposal_number, lead_id, client_id, event_id, owner_user_id, package_id, experience_id, secure_token, status, notes, total, valid_through, content, pricing_snapshot, line_items_snapshot, document_template_key, editable_sections, proposal_source, proposal_title, proposal_date, external_document_storage_key, external_document_filename, external_document_mime_type, external_document_size_bytes, proposal_type, selected_experiences, proposal_visuals, proposal_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,encode(gen_random_bytes(24),'hex'),'DRAFT',$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING *`,
      [proposalNumber, original.lead_id, original.client_id, original.event_id, req.user.id, original.package_id, original.experience_id, original.notes, original.total, original.valid_through, JSON.stringify(original.content), JSON.stringify(original.pricing_snapshot), JSON.stringify(original.line_items_snapshot), original.document_template_key, JSON.stringify(original.editable_sections || []), original.proposal_source || "GENERATED", original.proposal_title, original.proposal_date, original.external_document_storage_key, original.external_document_filename, original.external_document_mime_type, original.external_document_size_bytes, original.proposal_type || "PRIVATE_EVENT", JSON.stringify(original.selected_experiences || []), JSON.stringify(original.proposal_visuals || {}), null]
    );
    await client.query("UPDATE proposals SET visual_sections=$2 WHERE id=$1",[inserted.rows[0].id,JSON.stringify(original.visual_sections||[])]);
    inserted.rows[0].visual_sections=original.visual_sections||[];
    await createProposalVersion(client, inserted.rows[0], req.user.id);
    return inserted.rows[0];
  });
  await writeAudit({ req, action: "proposal_duplicated", entity: "proposal", entityId: duplicated.id, before: original, after: duplicated });
  res.status(201).json(duplicated);
}));

adminRouter.post("/proposals/:id/archive", requirePermission("write:sales"), asyncHandler(async (req, res) => {
  const before = await getProposal(req.params.id);
  const updated = await query("UPDATE proposals SET status='ARCHIVED', archived_at=now(), updated_at=now() WHERE id=$1 RETURNING *", [req.params.id]);
  await writeAudit({ req, action: "proposal_archived", entity: "proposal", entityId: req.params.id, before, after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.get("/proposals/:id/preview", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  res.type("html").send(await proposalPreviewHtml(await getProposal(req.params.id)));
}));

adminRouter.get("/proposals/:id/pdf", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const proposal = await getProposal(req.params.id);
  const buffer = await proposalPdfBuffer(proposal, "pdf");
  const filename = `LOLA-Proposal-${String(proposal.proposal_number || "document").replace(/[^a-z0-9._-]+/gi, "-")}.pdf`;
  res.type("application/pdf").attachment(filename).send(buffer);
}));

adminRouter.get("/proposals/:id/docx", requirePermission("read:sales"), asyncHandler(async (req, res) => {
  const proposal = await getProposal(req.params.id);
  const document = await generateAndStoreProposal(proposal, "docx");
  await recordGeneratedFile({ req, document, entityType: "proposal", entity: proposal });
  const buffer = await generateProposalDocx(proposal);
  res.type(document.mimeType).attachment(document.filename).send(buffer);
}));

adminRouter.post("/proposals/:id/send", requirePermission("write:sales"), validate(z.object({requestId:z.string().uuid(),versionId:z.string().uuid(),recipients:z.array(z.string().trim().email().max(254)).min(1).max(10),emailBody:z.string().trim().min(1).max(12000).optional()}).strict()), asyncHandler(async (req, res) => {
  const proposal = await getProposal(req.params.id);
  const result = await sendReviewedProposal(req,proposal.id);
  if (result.document?.storageKey) {
    await recordGeneratedFile({ req, document: result.document, entityType: "proposal", entity: proposal });
  }
  res.json(result);
}));

adminRouter.post("/proposals/:id/create-invoice", requirePermission("write:finance"), asyncHandler(async (req, res) => {
  req.body = { ...req.body, proposal_id: req.params.id };
  res.status(201).json(await createInvoice(req));
}));

adminRouter.get("/invoices", requirePermission("read:finance"), validate(paginationSchema, "query"), asyncHandler(async (req, res) => {
  const filters = req.validatedQuery;
  const pageSize = filters.pageSize || filters.page_size;
  const offset = (filters.page - 1) * pageSize;
  const params = [];
  const where = ["i.deleted_at IS NULL"];
  if(filters.balance==='open')where.push(`${invoiceBalanceSql()} > 0 AND i.status NOT IN ('VOID','REFUNDED')`);
  if(filters.due==='week')where.push(`i.due_date>=current_date AND i.due_date<current_date+interval '7 days' AND ${invoiceBalanceSql()} > 0 AND i.status NOT IN ('VOID','REFUNDED')`);

  if (filters.status) {
    params.push(filters.status);
    where.push(`i.status=$${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    where.push(`(i.invoice_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR concat_ws(' ',l.first_name,l.last_name) ILIKE $${params.length} OR e.event_name ILIKE $${params.length})`);
  }
  const sortMap = { invoice_number: "i.invoice_number", client: "c.name", event_date: "e.event_date", total: "i.total", status: "i.status", created_at: "i.created_at", due_date: "i.due_date" };
  const sortBy = sortMap[filters.sort_by || filters.sort] || "i.created_at";
  const direction = String(filters.sort_direction || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  params.push(pageSize, offset);
  const rows = await query(
    `SELECT i.*, (SELECT count(*) FROM invoice_items ii WHERE ii.invoice_id=i.id) AS item_count, COALESCE(c.name,concat_ws(' ',l.first_name,l.last_name)) AS client_name, COALESCE(e.event_name,i.pricing_snapshot->>'campaign_name') event_name, COALESCE(e.event_date,l.event_date) event_date, p.proposal_number
     FROM invoices i
     LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN leads l ON l.id=i.lead_id
     LEFT JOIN events e ON e.id=i.event_id
     LEFT JOIN proposals p ON p.id=i.proposal_id
     WHERE ${where.join(" AND ")}
     ORDER BY ${sortBy} ${direction} NULLS LAST LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const count = await query(`SELECT count(*)::int AS count FROM invoices i LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN leads l ON l.id=i.lead_id LEFT JOIN events e ON e.id=i.event_id WHERE ${where.join(" AND ")}`, params.slice(0, -2));
  res.json({ data: rows.rows.map(normalizeInvoice), pagination: { page: filters.page, pageSize, total: count.rows[0].count } });
}));

adminRouter.post("/invoices", requirePermission("write:finance"), validate(invoiceSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await createInvoice(req));
}));

adminRouter.get("/invoices/:id", requirePermission("read:finance"), asyncHandler(async (req, res) => {
  res.json(await getInvoice(req.params.id));
}));

adminRouter.patch("/invoices/:id", requirePermission("write:finance"), validate(invoiceSchema), asyncHandler(async (req, res) => {
  res.json(await updateDraftInvoice(req));
}));

adminRouter.get("/invoices/:id/pdf", requirePermission("read:finance"), asyncHandler(async (req, res) => {
  const invoice = await getInvoice(req.params.id);
  const buffer = await generateInvoicePdf(invoice);
  const filename = `LOLA-Invoice-${String(invoice.invoice_number || "document").replace(/[^a-z0-9._-]+/gi, "-")}.pdf`;
  res.type("application/pdf").attachment(filename).send(buffer);
}));

adminRouter.post("/invoices/:id/send", requirePermission("write:finance"), asyncHandler(async (req, res) => {
  const invoice = await getInvoice(req.params.id);
  const result = await sendInvoice(req, invoice);
  if (result.document?.storageKey) {
    await recordGeneratedFile({ req, document: result.document, entityType: "invoice", entity: invoice });
  }
  await writeAudit({ req, action: "invoice_sent", entity: "invoice", entityId: invoice.id, before: invoice });
  res.json(result);
}));

adminRouter.post("/invoices/:id/void", requirePermission("write:finance"), asyncHandler(async (req, res) => {
  const before = await getInvoice(req.params.id);
  const updated = await query("UPDATE invoices SET status='VOID', updated_at=now() WHERE id=$1 RETURNING *", [req.params.id]);
  await writeAudit({ req, action: "invoice_voided", entity: "invoice", entityId: req.params.id, before, after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.post("/invoices/:id/duplicate", requirePermission("write:finance"), asyncHandler(async (req, res) => {
  const original = await getInvoice(req.params.id);
  req.body = { client_id: original.client_id, event_id: original.event_id, notes: original.notes, terms: original.terms, items: original.items.map((item) => ({ description: item.description || item.label, quantity: item.quantity, unit_price: item.unit_price, taxable: item.taxable, tax_rate: item.tax_rate, discount: item.discount })) };
  const invoice = await createInvoice(req);
  await writeAudit({ req, action: "invoice_duplicated", entity: "invoice", entityId: invoice.id, before: original, after: invoice });
  res.status(201).json(invoice);
}));

adminRouter.get("/payment-providers/status", requirePermission("read:finance"), asyncHandler(async (_req, res) => {
  res.json(providerStatus());
}));

adminRouter.get("/payment-reminders/preview", requirePermission("read:finance"), asyncHandler(async (_req, res) => {
  res.json(await previewPaymentReminders());
}));

adminRouter.get("/payments", requirePermission("read:finance"), validate(paginationSchema, "query"), asyncHandler(async (req, res) => {
  const filters = req.validatedQuery;
  const pageSize = filters.pageSize || filters.page_size;
  const offset = (filters.page - 1) * pageSize;
  const params = [];
  const where = ["p.deleted_at IS NULL"];
  const paymentTime="COALESCE(p.paid_at,p.payment_date::timestamptz,p.created_at)";
  if(filters.from){params.push(filters.from);where.push(paymentTime+">=$"+params.length+"::timestamptz");}
  if(filters.to){params.push(filters.to);where.push(paymentTime+"<$"+params.length+"::timestamptz");}
  if(filters.refunded==="true"||filters.refunded===true)where.push("COALESCE(p.refunded_amount,0)>0");

  if (filters.status) {
    params.push(filters.status);
    where.push(`p.status=$${params.length}`);
  }
  if (filters.provider) {
    params.push(String(filters.provider).toUpperCase());
    where.push(`p.provider=$${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    where.push(`(i.invoice_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR p.provider_payment_id ILIKE $${params.length} OR p.reference_number ILIKE $${params.length})`);
  }
  params.push(pageSize, offset);
  const rows = await query(
    `SELECT p.*, c.name AS client_name, e.event_name, i.invoice_number
     FROM payments p
     LEFT JOIN clients c ON c.id=p.client_id
     LEFT JOIN events e ON e.id=p.event_id
     LEFT JOIN invoices i ON i.id=p.invoice_id
     WHERE ${where.join(" AND ")}
     ORDER BY p.payment_date DESC NULLS LAST, p.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const count = await query(`SELECT count(*)::int AS count FROM payments p LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN events e ON e.id=p.event_id LEFT JOIN invoices i ON i.id=p.invoice_id WHERE ${where.join(" AND ")}`, params.slice(0, -2));
  res.json({ data: rows.rows, pagination: { page: filters.page, pageSize, total: count.rows[0].count } });
}));

adminRouter.get("/payments/:id", requirePermission("read:finance"), asyncHandler(async (req, res) => {
  res.json(await getPayment(req.params.id));
}));

adminRouter.get("/payments/:id/receipt.pdf", requirePermission("read:finance"), asyncHandler(async (req, res) => {
  const payment = await getPayment(req.params.id);
  const invoice = payment.invoice_id ? await getInvoice(payment.invoice_id) : {};
  const buffer = await generatePaymentReceiptPdf(payment.invoice_id ? await getReceiptView(invoice,payment.id) : payment);
  res.type("application/pdf").attachment(`receipt-${payment.id.slice(0, 8)}.pdf`).send(buffer);
}));

adminRouter.post("/payments/:id/refunds", requirePermission("issue:refunds"), asyncHandler(async (req, res) => {
  res.status(201).json(await createRefund(req));
}));

adminRouter.get("/payment-schedules", requirePermission("read:finance"), validate(paginationSchema, "query"), asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT ps.*, c.name AS client_name, e.event_name, i.invoice_number
     FROM payment_schedules ps
     LEFT JOIN clients c ON c.id=ps.client_id
     LEFT JOIN events e ON e.id=ps.event_id
     LEFT JOIN invoices i ON i.id=ps.invoice_id
     WHERE ps.deleted_at IS NULL
     ORDER BY ps.created_at DESC LIMIT $1 OFFSET $2`,
    [req.validatedQuery.pageSize || req.validatedQuery.page_size, (req.validatedQuery.page - 1) * (req.validatedQuery.pageSize || req.validatedQuery.page_size)]
  );
  res.json({ data: result.rows });
}));

adminRouter.post("/payment-schedules", requirePermission("write:finance"), asyncHandler(async (req, res) => {
  const schedule = await transaction(async (client) => {
    const total = (req.body.items || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const inserted = await client.query(
      `INSERT INTO payment_schedules (proposal_id, invoice_id, event_id, client_id, schedule_type, total_amount, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.body.proposal_id || null, req.body.invoice_id || null, req.body.event_id || null, req.body.client_id || null, req.body.schedule_type || "DEPOSIT_BALANCE", total, req.user.id]
    );
    for (const [index, item] of (req.body.items || []).entries()) {
      await client.query(
        "INSERT INTO payment_schedule_items (schedule_id, label, amount, due_date, display_order) VALUES ($1,$2,$3,$4,$5)",
        [inserted.rows[0].id, item.label, item.amount, item.due_date || null, index]
      );
    }
    return inserted.rows[0];
  });
  await writeAudit({ req, action: "payment_schedule_created", entity: "payment_schedule", entityId: schedule.id, after: schedule });
  res.status(201).json(schedule);
}));

adminRouter.get('/lookups/event-types', requirePermission('read:sales'), asyncHandler(async (_req,res) => {
  const result = await query("SELECT id,name FROM website_event_types WHERE deleted_at IS NULL AND status='PUBLISHED' ORDER BY display_order,name");
  res.json({data:result.rows});
}));

const cmsTypes = ["pageItems", "mediaMappings", "hero", "gallery", "content", "testimonials", "faqs", "eventTypes"];
const cmsTypeSchema = z.object({ type: z.enum(cmsTypes) });
const cmsTypeAndIdSchema = z.object({ type: z.enum(cmsTypes), id: uuid });
const cmsRecordSchema = z.object({ id: uuid });
const mediaUploadSchema = z.object({
  filename: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().min(3).max(120),
  data: z.string().min(8),
  altText: z.string().trim().max(500).optional().nullable(),
  caption: z.string().trim().max(1000).optional().nullable(),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  visibility: z.enum(["PRIVATE", "PUBLIC", "ARCHIVED"]).default("PRIVATE"),
  permissionState: z.enum(["UNKNOWN", "APPROVED", "RESTRICTED", "DO_NOT_PUBLISH"]).default("UNKNOWN"),
  mediaType: z.enum(["IMAGE", "DOCUMENT", "VIDEO_REFERENCE", "BRAND_ASSET"]).default("IMAGE"),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional()
}).passthrough();

adminRouter.get("/website/diagnostics", requirePermission("read:website"), asyncHandler(async (_req, res) => {
  const site = await publicSitePayload();
  const imports = await query("SELECT max(imported_at) AS last_import_at, count(*)::int AS mapped_records FROM website_import_state");
  const counts = Object.fromEntries(["heroSlides", "experiences", "packages", "eventTypes", "gallery", "testimonials", "faqs", "pageItems", "mediaMappings"].map(key => [key, site[key].length]));
  res.set("Cache-Control", "no-store").json({checkedAt: new Date().toISOString(), apiReachable: true, cmsReachable: true, homepageLoaded: site.pageItems.some(item => item.page_slug === "home"), counts, ...imports.rows[0]});
}));

adminRouter.get("/website/defaults", requirePermission("read:website"), (_req, res) => {
  res.json({ ...websiteContentDefaults(), galleryCategories: getGalleryCategories() });
});

adminRouter.get("/website/preview", requirePermission("read:website"), asyncHandler(async (_req, res) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  res.json(await publicSitePayload({ preview: true }));
}));

adminRouter.get("/website/site-settings", requirePermission("read:website"), asyncHandler(async (_req, res) => {
  const settings = await query("SELECT business_name, business_email, contact_email, phone, website, service_area, instagram_url, tiktok_url, facebook_url, pinterest_url, copyright_text, brand_line, site_title, default_meta_description, default_og_image_media_id, canonical_domain, social_share_title, social_share_description, show_starting_price FROM business_settings LIMIT 1");
  res.json(settings.rows[0] || {});
}));

adminRouter.get("/website/media", requirePermission("read:website"), asyncHandler(async (req, res) => {
  res.json({ data: await listMedia(req.query) });
}));

adminRouter.post("/website/media", requirePermission("write:website"), validate(mediaUploadSchema), asyncHandler(async (req, res) => {
  const media = await uploadMedia(req);
  await writeAudit({ req, action: "website_media_uploaded", entity: "media_library", entityId: media.id, after: media });
  res.status(201).json(media);
}));

adminRouter.patch("/website/media/:id", requirePermission("write:website"), validate(cmsRecordSchema, "params"), asyncHandler(async (req, res) => {
  const { before, after } = await updateMedia(req, req.params.id);
  await writeAudit({ req, action: "website_media_updated", entity: "media_library", entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.delete("/website/media/:id", requirePermission("write:website"), validate(cmsRecordSchema, "params"), asyncHandler(async (req, res) => {
  const { before, after } = await archiveMedia(req.params.id);
  await writeAudit({ req, action: "website_media_archived", entity: "media_library", entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.get("/website/media/:id/file", requirePermission("read:website"), validate(cmsRecordSchema, "params"), asyncHandler(async (req, res) => {
  const media = await adminMedia(req.params.id);
  const buffer = await getStorageProvider().get(media.storage_key);
  res.type(media.mime_type).send(buffer);
}));

adminRouter.get("/website/:type", requirePermission("read:website"), validate(cmsTypeSchema, "params"), asyncHandler(async (req, res) => {
  res.json({ data: await listCmsRecords(req.params.type, req.query) });
}));

adminRouter.post("/website/:type", requirePermission("write:website"), validate(cmsTypeSchema, "params"), asyncHandler(async (req, res) => {
  const record = await createCmsRecord(req, req.params.type);
  await writeAudit({ req, action: `website_${req.params.type}_created`, entity: req.params.type, entityId: record.id, after: record });
  res.status(201).json(record);
}));

adminRouter.patch("/website/:type/:id", requirePermission("write:website"), validate(cmsTypeAndIdSchema, "params"), asyncHandler(async (req, res) => {
  const { before, after } = await updateCmsRecord(req, req.params.type, req.params.id);
  await writeAudit({ req, action: `website_${req.params.type}_updated`, entity: req.params.type, entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.post("/website/:type/:id/publish", requirePermission("publish:website"), validate(cmsTypeAndIdSchema, "params"), asyncHandler(async (req, res) => {
  const { before, after } = await publishCmsRecord(req, req.params.type, req.params.id);
  await writeAudit({ req, action: `website_${req.params.type}_published`, entity: req.params.type, entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.post("/website/:type/:id/unpublish", requirePermission("publish:website"), validate(cmsTypeAndIdSchema, "params"), asyncHandler(async (req, res) => {
  const { before, after } = await unpublishCmsRecord(req, req.params.type, req.params.id);
  await writeAudit({ req, action: `website_${req.params.type}_unpublished`, entity: req.params.type, entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.post("/website/:type/:id/archive", requirePermission("write:website"), validate(cmsTypeAndIdSchema, "params"), asyncHandler(async (req, res) => {
  const { before, after } = await archiveCmsRecord(req, req.params.type, req.params.id);
  await writeAudit({ req, action: `website_${req.params.type}_archived`, entity: req.params.type, entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.post("/website/:type/reorder", requirePermission("write:website"), validate(cmsTypeSchema, "params"), asyncHandler(async (req, res) => {
  await reorderCmsRecords(req, req.params.type, req.body.orderedIds);
  await writeAudit({ req, action: `website_${req.params.type}_reordered`, entity: req.params.type, after: { orderedIds: req.body.orderedIds } });
  res.json({ ok: true });
}));

adminRouter.patch("/website/site-settings", requirePermission("publish:website"), asyncHandler(async (req, res) => {
  const { before, after } = await updateSiteSettings(req);
  await writeAudit({ req, action: "website_site_settings_updated", entity: "business_settings", before, after });
  res.json(after);
}));

for(const kind of ["staff","equipment"]){
 adminRouter.post(`/${kind}`,requirePermission("write:events"),asyncHandler(async(req,res)=>res.status(201).json(await saveRoster(kind,req))));
 adminRouter.patch(`/${kind}/:id`,requirePermission("write:events"),asyncHandler(async(req,res)=>res.json(await saveRoster(kind,req))));
 adminRouter.get(`/${kind}/:id`,requirePermission("read:events"),asyncHandler(async(req,res)=>res.json(await rosterDetail(kind,req.params.id))));
}
adminRouter.get("/staff", ...listRoute("staff_profiles", ["name", "email", "role"], "read:events"));
adminRouter.get("/packages", ...listRoute("packages", ["name", "description"], "read:content"));
adminRouter.get("/experiences", ...listRoute("experiences", ["name", "description"], "read:content"));
adminRouter.get("/addons", ...listRoute("addons", ["name", "description"], "read:content"));
adminRouter.post("/equipment/qr-labels.pdf", requirePermission("equipment.override"), asyncHandler(async (req, res) => {
  const buffer = await generateEquipmentLabelsPdf({ equipmentIds: req.body.equipment_ids || [] });
  res.type("application/pdf").attachment("lola-equipment-qr-labels.pdf").send(buffer);
}));

const audioEventAccess=asyncHandler(async(req,res,next)=>{if(!await userCanAccessEvent(req.user,req.params.id))throw new AppError('You do not have access to this event.',403,'FORBIDDEN');next();});
adminRouter.get('/events/:id/audio-fulfillment',requirePermission('read:events'),audioEventAccess,asyncHandler(async(req,res)=>res.json(await audioFulfillment(req.params.id))));
adminRouter.put('/events/:id/audio-fulfillment',requirePermission('write:events'),audioEventAccess,asyncHandler(async(req,res)=>res.json(await saveAudioFulfillment(req.params.id,req.body,req))));
adminRouter.post('/events/:id/audio-fulfillment/:fulfillmentId/:action',requirePermission('write:events'),audioEventAccess,asyncHandler(async(req,res)=>res.json(await transitionAudioFulfillment(req.params.id,req.params.fulfillmentId,req.params.action,req.body,req))));
adminRouter.get("/equipment", ...listRoute("equipment", ["name", "category", "serial_number", "asset_uid", "status"], "read:events"));
adminRouter.get("/tasks", ...listRoute("tasks", ["title", "description"], "read:tasks"));
adminRouter.get("/files", ...listRoute("files", ["filename", "category"], "read:events"));
adminRouter.get("/galleries", ...listRoute("galleries", ["gallery_name", "gallery_url", "status"], "read:tasks"));
adminRouter.use("/client360-files", client360FileRouter);
adminRouter.get("/users", requirePermission("view:users"), asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.active, u.first_name, u.last_name, u.phone, u.business_role, u.invitation_status, u.invited_at, u.invitation_delivery_status, u.invitation_delivery_attempted_at, u.invitation_delivery_error_code, u.invitation_delivery_provider, u.invitation_delivery_message_id, u.disabled_at, u.created_at,
            COALESCE(json_agg(DISTINCT r.name) FILTER (WHERE r.name IS NOT NULL),'[]') AS roles,
            COALESCE((SELECT json_agg(p.key) FROM user_permissions up JOIN permissions p ON p.id=up.permission_id WHERE up.user_id=u.id),'[]') AS permissions
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id=u.id
     LEFT JOIN roles r ON r.id=ur.role_id
     WHERE u.deleted_at IS NULL
     GROUP BY u.id
     ORDER BY u.created_at DESC
     LIMIT 150`
  );
  res.json({ data: rows.rows, pagination: { page: Number(req.query.page || 1), pageSize: 150, total: rows.rowCount } });
}));

adminRouter.get("/roles", requirePermission("view:users"), asyncHandler(async (_req, res) => {
  const rows = await query("SELECT r.id, r.name, r.description, COALESCE((SELECT json_agg(p.key) FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=r.id),'[]') AS permissions FROM roles r WHERE r.name <> 'ROOT' ORDER BY r.name");
  res.json({ data: rows.rows });
}));

adminRouter.get("/permissions", requirePermission("view:users"), asyncHandler(async (req, res) => {
  const result = await query("SELECT key, description FROM permissions WHERE key <> '*' ORDER BY key");
  res.json({data: result.rows.filter(p => req.user.permissions.includes('*') || req.user.permissions.includes(p.key))});
}));

adminRouter.post("/users", requirePermission("create:users"), asyncHandler(async (req, res) => {
  const body = z.object({
    name: z.string().min(1),
    email: z.string().email().transform((value) => value.toLowerCase()),
    first_name: z.string().optional().nullable(),
    last_name: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    business_role: z.string().optional().nullable(),
    roles: z.array(z.string()).min(1, "Select at least one role."),
    permissions: z.array(z.string()).default([])
  }).parse(req.body);
  await assertAssignableRoles(req, body.roles);
  if (!req.user.permissions.includes("*") && !req.user.permissions.includes("assign:roles")) throw new AppError("Role assignment is not permitted.", 403, "FORBIDDEN");
  assertGrantablePermissions(req.user, body.permissions);
  const temporaryHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
  const { token, tokenHash } = createAccountToken();
  const created = await transaction(async (client) => {
    const user = (await client.query(
      `INSERT INTO users (name, email, password_hash, first_name, last_name, phone, business_role, invitation_status, invited_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'INVITED',now()) RETURNING id, name, email, active, first_name, last_name, phone, business_role, invitation_status, invited_at, created_at`,
      [body.name, body.email, temporaryHash, body.first_name || null, body.last_name || null, body.phone || null, body.business_role || null]
    )).rows[0];
    await assignRoles(client, user.id, body.roles);
    await assignUserPermissions(client, user.id, body.permissions);
    await client.query(
      `INSERT INTO user_account_tokens (user_id, token_hash, token_type, expires_at, created_by)
       VALUES ($1,$2,'INVITATION',now() + interval '7 days',$3)`,
      [user.id, tokenHash, req.user.id]
    );
    return user;
  });
  const setupUrl = setupPasswordUrl(token);
  const delivery = await sendEmail({
    to: body.email,
    subject: "Your LOLA Admin invitation",
    body: `You have been invited to LOLA Admin. Set your password here: ${setupUrl}`,
    html: brandedEmailHtml("You have been invited to LOLA Admin. Use the secure link below to set your password.", { firstName: body.first_name || body.name.split(" ")[0], ctaLabel: "Set Password", ctaUrl: setupUrl })
  }).then((result) => ({ ok: true, result })).catch((error) => {
    logger.error({
      err: error,
      action: "user_invitation_send",
      userId: created.id,
      recipient: body.email,
      code: error?.code,
      statusCode: error?.statusCode
    }, "LOLA Admin invitation email delivery failed");
    return { ok: false, errorCode: error?.code || "EMAIL_SEND_FAILED" };
  });
  await query(
    `UPDATE users
     SET invitation_delivery_status=$2,
         invitation_delivery_attempted_at=now(),
         invitation_delivery_error_code=$3,
         invitation_delivery_provider=$4,
         invitation_delivery_message_id=$5,
         updated_at=now()
     WHERE id=$1`,
    [
      created.id,
      delivery.ok ? "SENT_TO_PROVIDER" : "FAILED",
      delivery.ok ? null : delivery.errorCode,
      delivery.ok ? delivery.result?.provider || null : null,
      delivery.ok ? delivery.result?.providerMessageId || null : null
    ]
  );
  await writeAudit({
    req,
    action: delivery.ok ? "user_invited" : "user_invitation_delivery_failed",
    entity: "user",
    entityId: created.id,
    after: {
      ...created,
      roles: body.roles,
      email_delivery: delivery.ok ? "SENT_TO_PROVIDER" : "FAILED",
      email_error_code: delivery.ok ? null : delivery.errorCode
    }
  });
  res.status(201).json({
    ...created,
    roles: body.roles,
    deliveryError: !delivery.ok,
    deliveryErrorCode: delivery.ok ? null : delivery.errorCode,
    deliveryStatus: delivery.ok ? "SENT_TO_PROVIDER" : "FAILED",
    deliveryProvider: delivery.ok ? delivery.result?.provider || null : null
  });
}));

adminRouter.patch("/users/:id", requirePermission("edit:users"), asyncHandler(async (req, res) => {
  const body = z.object({
    name: z.string().optional(),
    first_name: z.string().optional().nullable(),
    last_name: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    business_role: z.string().optional().nullable(),
    roles: z.array(z.string()).min(1).optional(),
    permissions: z.array(z.string()).optional()
  }).parse(req.body);
  await assertManagedUser(req, req.params.id);
  if (body.roles || body.permissions) {
    if (!req.user.permissions.includes("*") && !req.user.permissions.includes("assign:roles")) throw new AppError("Role assignment is not permitted.", 403, "FORBIDDEN");
    if (body.roles) await assertAssignableRoles(req, body.roles);
    if (body.permissions) assertGrantablePermissions(req.user, body.permissions);
  }
  const before = (await query("SELECT id, name, email, active FROM users WHERE id=$1 AND deleted_at IS NULL", [req.params.id])).rows[0];
  if (!before) throw notFound("User");
  const updated = await transaction(async (client) => {
    const patch = cleanPatch(body, ["name", "first_name", "last_name", "phone", "business_role"]);
    let user = before;
    const fields = Object.keys(patch);
    if (fields.length) {
      const values = fields.map((field) => patch[field]);
      values.push(req.params.id);
      user = (await client.query(`UPDATE users SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(", ")}, updated_at=now() WHERE id=$${values.length} RETURNING id, name, email, active, first_name, last_name, phone, business_role, invitation_status, disabled_at, created_at`, values)).rows[0];
    }
    if (body.roles) await assignRoles(client, req.params.id, body.roles);
    if (body.permissions) await assignUserPermissions(client, req.params.id, body.permissions);
    return user;
  });
  await writeAudit({ req, action: "user_updated", entity: "user", entityId: req.params.id, before, after: { ...updated, roles: body.roles } });
  res.json({ ...updated, roles: body.roles });
}));

adminRouter.post("/users/:id/deactivate", requirePermission("disable:users"), asyncHandler(async (req, res) => {
  await assertManagedUser(req, req.params.id);
  if (req.params.id === req.user.id) throw new AppError("You cannot deactivate your own account.", 409, "SELF_DEACTIVATION_BLOCKED");
  const before = (await query("SELECT id, name, email, active FROM users WHERE id=$1 AND deleted_at IS NULL", [req.params.id])).rows[0];
  if (!before) throw notFound("User");
  const after = (await query("UPDATE users SET active=false, disabled_at=now(), invitation_status='DISABLED', updated_at=now() WHERE id=$1 RETURNING id, name, email, active, disabled_at, invitation_status", [req.params.id])).rows[0];
  await query("UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [req.params.id]);
  await writeAudit({ req, action: "user_deactivated", entity: "user", entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.post("/users/:id/reactivate", requirePermission("edit:users"), asyncHandler(async (req, res) => {
  await assertManagedUser(req, req.params.id);
  const before = (await query("SELECT id, name, email, active, invitation_status FROM users WHERE id=$1 AND deleted_at IS NULL", [req.params.id])).rows[0];
  if (!before) throw notFound("User");
  const after = (await query("UPDATE users SET active=true, disabled_at=NULL, invitation_status=CASE WHEN EXISTS (SELECT 1 FROM user_account_tokens t WHERE t.user_id=users.id AND t.token_type='INVITATION' AND t.used_at IS NULL) THEN 'INVITED' ELSE 'ACTIVE' END, updated_at=now() WHERE id=$1 RETURNING id, name, email, active, disabled_at, invitation_status", [req.params.id])).rows[0];
  await writeAudit({ req, action: "user_reactivated", entity: "user", entityId: req.params.id, before, after });
  res.json(after);
}));

adminRouter.post("/users/:id/resend-invitation", requirePermission("invitations.send"), asyncHandler(async (req, res) => {
  await assertManagedUser(req, req.params.id);
  const user = (await query("SELECT id, name, email, first_name, invitation_status FROM users WHERE id=$1 AND deleted_at IS NULL AND active=true", [req.params.id])).rows[0];
  if (!user) throw notFound("User");
  if (user.invitation_status === "ACTIVE") throw new AppError("This user has already completed account setup.", 409, "INVITATION_ALREADY_ACCEPTED");
  const { token, tokenHash } = createAccountToken();
  await transaction(async (client) => {
    await client.query("UPDATE user_account_tokens SET used_at=now() WHERE user_id=$1 AND token_type='INVITATION' AND used_at IS NULL", [user.id]);
    await client.query(
      `INSERT INTO user_account_tokens (user_id, token_hash, token_type, expires_at, created_by)
       VALUES ($1,$2,'INVITATION',now() + interval '7 days',$3)`,
      [user.id, tokenHash, req.user.id]
    );
    await client.query("UPDATE users SET invitation_status='INVITED', invited_at=now(), updated_at=now() WHERE id=$1", [user.id]);
  });
  const setupUrl = setupPasswordUrl(token);
  const delivery = await sendEmail({
    to: user.email,
    subject: "Your LOLA Admin invitation",
    body: `You have been invited to LOLA Admin. Set your password here: ${setupUrl}`,
    html: brandedEmailHtml("You have been invited to LOLA Admin. Use the secure link below to set your password.", { firstName: user.first_name || user.name.split(" ")[0], ctaLabel: "Set Password", ctaUrl: setupUrl })
  }).then((result) => ({ ok: true, result })).catch((error) => {
    logger.error({
      err: error,
      action: "user_invitation_resend",
      userId: user.id,
      recipient: user.email,
      code: error?.code,
      statusCode: error?.statusCode
    }, "LOLA Admin invitation resend email delivery failed");
    return { ok: false, errorCode: error?.code || "EMAIL_SEND_FAILED" };
  });
  await query(
    `UPDATE users
     SET invitation_delivery_status=$2,
         invitation_delivery_attempted_at=now(),
         invitation_delivery_error_code=$3,
         invitation_delivery_provider=$4,
         invitation_delivery_message_id=$5,
         updated_at=now()
     WHERE id=$1`,
    [
      user.id,
      delivery.ok ? "SENT_TO_PROVIDER" : "FAILED",
      delivery.ok ? null : delivery.errorCode,
      delivery.ok ? delivery.result?.provider || null : null,
      delivery.ok ? delivery.result?.providerMessageId || null : null
    ]
  );
  await writeAudit({
    req,
    action: delivery.ok ? "user_invitation_resent" : "user_invitation_delivery_failed",
    entity: "user",
    entityId: user.id,
    after: {
      email_delivery: delivery.ok ? "SENT_TO_PROVIDER" : "FAILED",
      email_error_code: delivery.ok ? null : delivery.errorCode
    }
  });
  res.status(201).json({
    ok: true,
    deliveryError: !delivery.ok,
    deliveryErrorCode: delivery.ok ? null : delivery.errorCode
  });
}));

adminRouter.post("/users/:id/password-reset", requirePermission("password_resets.send"), asyncHandler(async (req, res) => {
  await assertManagedUser(req, req.params.id);
  const user = (await query("SELECT id, name, email FROM users WHERE id=$1 AND deleted_at IS NULL AND active=true", [req.params.id])).rows[0];
  if (!user) throw notFound("User");
  const { token, tokenHash } = createAccountToken();
  await query(`INSERT INTO user_account_tokens (user_id, token_hash, token_type, expires_at, created_by) VALUES ($1,$2,'PASSWORD_RESET',now() + interval '2 hours',$3)`, [user.id, tokenHash, req.user.id]);
  const resetUrl = setupPasswordUrl(token);
  const delivery = await sendEmail({
    to: user.email,
    subject: "Reset your LOLA Admin password",
    body: `Reset your password: ${resetUrl}`,
    html: brandedEmailHtml(
      "A LOLA Admin password reset was requested. Use the secure link below to set a new password.",
      { firstName: user.name.split(" ")[0], ctaLabel: "Reset Password", ctaUrl: resetUrl }
    )
  }).then((result) => ({ ok: true, result })).catch((error) => {
    logger.error({
      err: error,
      action: "user_password_reset_send",
      userId: user.id,
      recipient: user.email,
      code: error?.code,
      statusCode: error?.statusCode
    }, "LOLA Admin password reset email delivery failed");
    return { ok: false, errorCode: error?.code || "EMAIL_SEND_FAILED" };
  });
  await writeAudit({
    req,
    action: delivery.ok ? "password_reset_sent" : "password_reset_delivery_failed",
    entity: "user",
    entityId: user.id,
    after: {
      email_delivery: delivery.ok ? "SENT_TO_PROVIDER" : "FAILED",
      email_error_code: delivery.ok ? null : delivery.errorCode
    }
  });
  res.status(201).json({
    ok: true,
    deliveryError: !delivery.ok,
    deliveryErrorCode: delivery.ok ? null : delivery.errorCode
  });
}));
adminRouter.get("/media-library", ...listRoute("media_library", ["filename", "alt_text", "storage_key"], "read:website"));
adminRouter.get("/website-content", ...listRoute("website_content", ["content_key", "title", "seo_title"], "read:website"));
adminRouter.get("/website-hero-slides", ...listRoute("website_hero_slides", ["headline", "caption", "cta_label"], "read:website"));
adminRouter.get("/website-gallery-items", ...listRoute("website_gallery_items", ["title", "caption"], "read:website"));
adminRouter.get("/testimonials", ...listRoute("testimonials", ["client_name", "event_type", "quote"], "read:website"));
adminRouter.get("/faqs", ...listRoute("faqs", ["question", "answer"], "read:website"));
adminRouter.get("/document-templates", ...listRoute("document_templates", ["name", "template_type"], "read:settings"));

const packageSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  short_description: z.string().optional().nullable(),
  starting_price: money.nullable(),
  website_key: z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/).optional().nullable(),
  experience_id: uuid.optional().nullable(),
  pricing_mode: z.enum(["STARTING", "CUSTOM"]).optional(),
  website_features: z.array(z.string()).optional(),
  website_custom_heading: z.string().optional().nullable(),
  website_home_description: z.string().optional().nullable(),
  website_status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  currency: z.string().default("USD"),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  most_popular: z.boolean().default(false),
  display_order: z.coerce.number().int().default(0),
  duration: z.coerce.number().optional().nullable(),
  included_hours: z.coerce.number().optional().nullable(),
  default_deposit: z.coerce.number().optional().nullable(),
  proposal_description: z.string().optional().nullable(),
  website_description: z.string().optional().nullable(),
  show_on_website: z.boolean().optional(),
  website_short_description: z.string().optional().nullable(),
  website_image_media_id: uuid.optional().nullable(),
  website_display_order: z.coerce.number().int().optional(),
  website_featured: z.boolean().optional()
}).strip();

async function enforceMostPopular(client, id, mostPopular, experienceId) {
  if (mostPopular) {
    await client.query("UPDATE packages SET most_popular=false WHERE id <> $1 AND experience_id IS NOT DISTINCT FROM $2::uuid AND deleted_at IS NULL", [id, experienceId || null]);
  }
}

adminRouter.post("/packages", requirePermission("write:content"), validate(packageSchema), asyncHandler(async (req, res) => {
  req.body.website_status ||= "DRAFT";
  if (req.body.website_status === "PUBLISHED") assertCanPublish(req);
  const inserted = await transaction(async (client) => {
    if (req.body.most_popular) await client.query("UPDATE packages SET most_popular=false WHERE experience_id IS NOT DISTINCT FROM $1::uuid AND deleted_at IS NULL", [req.body.experience_id || null]);
    const fields = Object.keys(req.body);
    const values = Object.entries(req.body).map(([key, value]) => key === "website_features" ? JSON.stringify(value) : value);
    const result = await client.query(`INSERT INTO packages (${fields.join(",")}) VALUES (${fields.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values);
    return result.rows[0];
  });
  await writeAudit({ req, action: "package_changed", entity: "package", entityId: inserted.id, after: inserted });
  res.status(201).json(inserted);
}));

adminRouter.patch("/packages/:id", requirePermission("write:content"), validate(packageSchema.partial()), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM packages WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Package");
  if (before.rows[0].website_status === "PUBLISHED" || req.body.website_status === "PUBLISHED") assertCanPublish(req);
  const updated = await transaction(async (client) => {
    let duration;try{duration=catalogDurationPatch(before.rows[0],req.body);}catch(error){throw new AppError(error.message,422,'PACKAGE_DURATION_INVALID');}
    const patch={...req.body,...duration};
    const fields = Object.keys(cleanPatch(patch, ["name", "description", "short_description", "starting_price", "currency", "active", "featured", "most_popular", "display_order", "duration", "included_hours", "default_deposit", "proposal_description", "website_description", "show_on_website", "website_short_description", "website_image_media_id", "website_display_order", "website_featured", "website_key", "experience_id", "pricing_mode", "website_features", "website_custom_heading", "website_home_description", "website_status", ...(duration.pricing_profile?["pricing_profile"]:[])]));
    if (!fields.length) throw new AppError("No supported fields to update.", 400, "NO_FIELDS");
    if (req.body.most_popular) await enforceMostPopular(client, req.params.id, true, req.body.experience_id ?? before.rows[0].experience_id);
    const values = fields.map((field) => ["website_features","pricing_profile"].includes(field) ? JSON.stringify(patch[field]) : patch[field]);
    values.push(req.params.id);
    const result = await client.query(`UPDATE packages SET ${fields.map((field, i) => `${field}=$${i + 1}`).join(", ")}, updated_at=now() WHERE id=$${values.length} AND deleted_at IS NULL RETURNING *`, values);
    return (await client.query("SELECT * FROM packages WHERE id=$1", [req.params.id])).rows[0];
  });
  await writeAudit({ req, action: "package_changed", entity: "package", entityId: req.params.id, before: before.rows[0], after: updated });
  res.json(updated);
}));

const experienceSchema = z.object({
  website_status: z.enum(["DRAFT","PUBLISHED","ARCHIVED"]).optional(),
  name: z.string().min(1),
  slug: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  proposal_description: z.string().optional().nullable(),
  features: z.array(z.string()).optional(),
  active: z.boolean().default(true),
  display_order: z.coerce.number().int().default(0),
  default_pricing: money.optional().nullable(),
  base_price: money.optional(),
  default_duration: z.coerce.number().int().optional(),
  setup_duration: z.coerce.number().int().optional().nullable(),
  breakdown_duration: z.coerce.number().int().optional().nullable(),
  equipment_required: z.array(z.string()).optional(),
  staff_required: z.coerce.number().int().optional(),
  show_on_website: z.boolean().optional(),
  website_name: z.string().optional().nullable(),
  website_short_description: z.string().optional().nullable(),
  website_long_description: z.string().optional().nullable(),
  website_heading: z.string().optional().nullable(),
  website_kicker: z.string().optional().nullable(),
  website_label: z.string().optional().nullable(),
  website_featured: z.boolean().optional(),
  cover_image_media_id: uuid.optional().nullable()
}).passthrough();

adminRouter.post("/experiences", requirePermission("write:content"), validate(experienceSchema), asyncHandler(async (req, res) => {
  if (req.body.website_status === "PUBLISHED") assertCanPublish(req);
  const body = { ...req.body, slug: req.body.slug || req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") };
  if (Array.isArray(body.features)) body.features = JSON.stringify(body.features);
  if (Array.isArray(body.equipment_required)) body.equipment_required = JSON.stringify(body.equipment_required);
  const fields = Object.keys(body);
  const values = Object.values(body);
  const inserted = await query(`INSERT INTO experiences (${fields.join(",")}) VALUES (${fields.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values);
  await writeAudit({ req, action: "experience_changed", entity: "experience", entityId: inserted.rows[0].id, after: inserted.rows[0] });
  res.status(201).json(inserted.rows[0]);
}));

adminRouter.patch("/experiences/:id", requirePermission("write:content"), validate(experienceSchema.partial()), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM experiences WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Experience");
  if (before.rows[0].website_status === "PUBLISHED" || req.body.website_status === "PUBLISHED") assertCanPublish(req);
  const body = { ...req.body };
  if (Array.isArray(body.features)) body.features = JSON.stringify(body.features);
  if (Array.isArray(body.equipment_required)) body.equipment_required = JSON.stringify(body.equipment_required);
  const updated = await updateById({ table: "experiences", id: req.params.id, body, allowed: ["website_heading", "website_kicker", "website_label", "website_status", "name", "slug", "description", "proposal_description", "features", "active", "display_order", "default_pricing", "base_price", "default_duration", "setup_duration", "breakdown_duration", "equipment_required", "staff_required", "show_on_website", "website_name", "website_short_description", "website_long_description", "website_featured", "cover_image_media_id"] });
  await writeAudit({ req, action: "experience_changed", entity: "experience", entityId: req.params.id, before: before.rows[0], after: updated });
  res.json(updated);
}));

const addonSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  price: money,
  pricing_type: z.enum(["FIXED", "PER_HOUR", "PER_UNIT", "PER_GUEST", "CUSTOM"]),
  taxable: z.boolean().default(true),
  active: z.boolean().default(true),
  display_order: z.coerce.number().int().default(0),
  proposal_description: z.string().optional().nullable()
}).passthrough();

adminRouter.post("/addons", requirePermission("write:content"), validate(addonSchema), asyncHandler(async (req, res) => {
  const fields = Object.keys(req.body);
  const values = Object.values(req.body);
  const inserted = await query(`INSERT INTO addons (${fields.join(",")}) VALUES (${fields.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values);
  await writeAudit({ req, action: "addon_changed", entity: "addon", entityId: inserted.rows[0].id, after: inserted.rows[0] });
  res.status(201).json(inserted.rows[0]);
}));

adminRouter.patch("/addons/:id", requirePermission("write:content"), validate(addonSchema.partial()), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM addons WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!before.rows[0]) throw notFound("Add-on");
  const updated = await updateById({ table: "addons", id: req.params.id, body: req.body, allowed: ["name", "description", "price", "pricing_type", "taxable", "active", "display_order", "proposal_description"] });
  await writeAudit({ req, action: "addon_changed", entity: "addon", entityId: req.params.id, before: before.rows[0], after: updated });
  res.json(updated);
}));

adminRouter.get("/integration-connections", requirePermission("read:integrations"), asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT id, category, provider, status, connected_account, last_successful_sync_at, last_error, created_at, updated_at
     FROM integration_connections
     WHERE deleted_at IS NULL
     ORDER BY category, provider`
  );
  res.json({ data: rows.rows });
}));

adminRouter.get("/integrations/overview", requirePermission("read:integrations"), asyncHandler(async (_req, res) => {
  res.json(await integrationOverview());
}));

adminRouter.patch("/integrations/:provider", requirePermission("write:integrations"), asyncHandler(async (req, res) => {
  if(['META','TIKTOK','GA4','MAILCHIMP'].includes(req.params.provider.toUpperCase())){
    if(req.body.status==='DISCONNECTED'||req.body.status==='DISABLED')return res.json(await disconnectExternal(req.params.provider.toUpperCase(),req));
    throw new AppError('Use the provider authorization and account selection controls.',422,'OAUTH_REQUIRED');
  }
  res.json(await updateIntegrationState({ provider: req.params.provider, patch: req.body }));
}));

adminRouter.post("/integrations/:provider/field-maps", requirePermission("write:integrations"), asyncHandler(async (req, res) => {
  res.status(201).json(await saveFieldMap({ provider: req.params.provider, providerEntity: req.body.providerEntity || req.body.form_id || "default", fieldMap: req.body.fieldMap || {} }));
}));

adminRouter.post("/integrations/:provider/test-lead", requirePermission("write:integrations"), asyncHandler(async (req, res) => {
  res.status(201).json(await ingestProviderLead({ provider: req.params.provider, payload: req.body.payload || sampleProviderLead(req.params.provider), testMode: true }));
}));

adminRouter.get("/integrations/failed-inbound", requirePermission("read:integrations"), asyncHandler(async (_req, res) => {
  res.json(await failedInboundLeads());
}));

adminRouter.post("/integrations/failed-inbound/:id/retry", requirePermission("write:integrations"), asyncHandler(async (req, res) => {
  const external=await retryExternalInbound(req.params.id,req);
  res.json(external||await retryInboundLead(req.params.id));
}));

adminRouter.post("/integrations/failed-inbound/:id/resolve", requirePermission("write:integrations"), asyncHandler(async (req, res) => {
  res.json(await resolveInboundLead(req.params.id));
}));

adminRouter.use("/campaigns",campaignRouter);

adminRouter.get("/communications/templates", requireAnyPermission("templates.view", "read:sales"), asyncHandler(async (_req, res) => {
  res.json(await listEmailTemplates());
}));

adminRouter.post("/communications/templates", requireAnyPermission("templates.manage", "write:sales"), asyncHandler(async (req, res) => {
  res.status(201).json(await createEmailTemplate(req.body, req.user));
}));

adminRouter.get("/communications/templates/:id", requireAnyPermission("templates.view", "read:sales"), asyncHandler(async (req, res) => {
  res.json(await getEmailTemplate(req.params.id));
}));

adminRouter.patch("/communications/templates/:id", requireAnyPermission("templates.manage", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await updateEmailTemplate(req.params.id, req.body, req.user));
}));

adminRouter.post("/communications/templates/:id/preview", requireAnyPermission("templates.view", "read:sales"), asyncHandler(async (req, res) => {
  res.json(await previewEmailTemplate(req.params.id, req.body.data || undefined));
}));

adminRouter.post("/communications/templates/:id/duplicate", requireAnyPermission("templates.manage", "write:sales"), asyncHandler(async (req, res) => {
  res.status(201).json(await duplicateEmailTemplate(req.params.id, req.user));
}));

adminRouter.post("/communications/templates/:id/activate", requireAnyPermission("templates.manage", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await setTemplateStatus(req.params.id, "ACTIVE", req.user));
}));

adminRouter.post("/communications/templates/:id/archive", requireAnyPermission("templates.manage", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await setTemplateStatus(req.params.id, "ARCHIVED", req.user));
}));

adminRouter.get("/communications", requireAnyPermission("communications.view", "read:sales"), asyncHandler(async (req, res) => {
  res.json(await listCommunications(req.query));
}));

adminRouter.get("/communications/automations", requireAnyPermission("automations.view", "read:sales"), asyncHandler(async (_req, res) => {
  res.json(await listAutomations());
}));

adminRouter.patch("/communications/automations/:id", requireAnyPermission("automations.manage", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await updateAutomation(req.params.id, req.body));
}));

adminRouter.post("/communications/automations/:id/test", requireAnyPermission("automations.manage", "write:sales"), asyncHandler(async (req, res) => {
  const automation = (await query("SELECT * FROM automations WHERE id=$1 AND deleted_at IS NULL", [req.params.id])).rows[0];
  if (!automation) throw notFound("Automation");
  res.status(201).json({ jobs: await triggerAutomations({ triggerKey: automation.trigger_key, entityType: req.body.entityType || "lead", entityId: req.body.entityId || null, payload: req.body.payload || automation.conditions || {} }) });
}));

adminRouter.post("/communications/drafts", requireAnyPermission("communications.send", "write:sales"), asyncHandler(async (req, res) => {
  res.status(201).json(await createCommunicationDraft(req.body, req.user));
}));

adminRouter.get("/communications/:id", requireAnyPermission("communications.view", "read:sales"), asyncHandler(async (req, res) => {
  res.json(await getCommunication(req.params.id));
}));

adminRouter.patch("/communications/:id", requireAnyPermission("communications.send", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await updateCommunicationDraft(req.params.id, req.body, req.user));
}));

adminRouter.post("/communications/:id/send", requireAnyPermission("communications.send", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await sendCommunication(req.params.id, req.user));
}));

adminRouter.post("/communications/:id/schedule", requireAnyPermission("communications.schedule", "write:sales"), asyncHandler(async (req, res) => {
  const body = z.object({ scheduled_at: z.string().min(1) }).parse(req.body);
  res.json(await scheduleCommunication(req.params.id, body.scheduled_at, req.user));
}));

adminRouter.post("/communications/:id/cancel", requireAnyPermission("communications.schedule", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await cancelCommunication(req.params.id));
}));

adminRouter.post("/communications/:id/retry", requireAnyPermission("communications.retry", "write:sales"), asyncHandler(async (req, res) => {
  res.json(await retryCommunication(req.params.id, req.user));
}));

adminRouter.post("/communications/jobs/process", requirePermission("write:settings"), asyncHandler(async (_req, res) => {
  res.json(await processDueJobs());
}));

adminRouter.post("/communications/send", requireAnyPermission("communications.compose", "communications.send", "write:sales"), asyncHandler(async (req, res) => {
  const body = z.object({
    to: z.string().email(),
    cc: z.string().optional().nullable(),
    bcc: z.string().optional().nullable(),
    subject: z.string().min(1),
    body: z.string().min(1),
    cta_label: z.string().optional().nullable(),
    cta_url: z.string().url().optional().nullable(),
    lead_id: uuid.optional().nullable(),
    client_id: uuid.optional().nullable(),
    event_id: uuid.optional().nullable(),
    proposal_id: uuid.optional().nullable(),
    invoice_id: uuid.optional().nullable(),
    payment_id: uuid.optional().nullable()
  }).parse(req.body);
  const draft = await createCommunicationDraft({
    recipient: body.to,
    cc: body.cc,
    bcc: body.bcc,
    subject: body.subject,
    body: body.body,
    html: brandedEmailHtml(body.body, { ctaLabel: body.cta_label || "Let's Stay Connected", ctaUrl: body.cta_url || "" }),
    template_key: "GENERIC",
    lead_id: body.lead_id,
    client_id: body.client_id,
    event_id: body.event_id,
    proposal_id: body.proposal_id,
    invoice_id: body.invoice_id,
    payment_id: body.payment_id,
    send_mode: "SEND_NOW"
  }, req.user);
  res.status(201).json(await sendCommunication(draft.id, req.user));
}));

adminRouter.get("/creative-approvals", requireAnyPermission("read:events", "approvals.manage", "write:operations"), asyncHandler(async (req, res) => {
  res.json(await listCreativeApprovals(req.query, req.user));
}));

adminRouter.post("/creative-approvals", requireAnyPermission("approvals.manage", "write:operations"), asyncHandler(async (req, res) => {
  res.status(201).json(await createCreativeApproval(req.body, req.user));
}));

adminRouter.get("/creative-approvals/:id", requireAnyPermission("read:events", "approvals.manage", "write:operations"), asyncHandler(async (req, res) => {
  res.json(await getCreativeApproval(req.params.id, req.user));
}));

adminRouter.patch("/creative-approvals/:id/name", requireAnyPermission("approvals.manage", "write:operations"), asyncHandler(async (req,res) => {
  res.json(await renameCreativeApproval(req.params.id,req.body,req));
}));

adminRouter.post("/creative-approvals/:id/revisions", requireAnyPermission("approvals.manage", "write:operations"), asyncHandler(async (req, res) => {
  res.status(201).json(await createApprovalRevision(req.params.id, req.body, req.user));
}));

adminRouter.post("/creative-approvals/:id/revoke", requireAnyPermission("approvals.manage", "write:operations"), asyncHandler(async (req,res)=>res.json(await revokeCreativeApproval(req.params.id,req))));

adminRouter.post("/creative-approvals/:id/send", requireAnyPermission("approvals.manage", "write:operations"), asyncHandler(async (req, res) => {
  res.status(201).json(await sendCreativeApprovalRequest(req.params.id, req.user, req));
}));

adminRouter.get("/calendar", requirePermission("read:events"), asyncHandler(async (req, res) => {
  res.json(await getOperationalCalendar({
    view: req.query.view || "month",
    date: req.query.date,
    filters: req.query,
    user: req.user
  }));
}));

adminRouter.get("/availability/check", requirePermission("read:events"), asyncHandler(async (req, res) => {
  res.json(await checkAvailability(req.query));
}));

adminRouter.post("/events/:id/equipment", requirePermission("write:events"), asyncHandler(async (req, res) => {
 const result=await transaction(async()=>{
  const { equipmentId, overrideMaintenance = false } = req.body;
  const event = await query("SELECT * FROM events WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!event.rows[0]) throw notFound("Event");
  const equipment = await query("SELECT * FROM equipment WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [equipmentId]);
  if (!equipment.rows[0]) throw notFound("Equipment");
  if (equipment.rows[0].status === "RETIRED") throw new AppError("Retired equipment cannot be assigned.", 409, "EQUIPMENT_RETIRED");
  if (equipment.rows[0].status === "MAINTENANCE" && (!overrideMaintenance || !requireAdminOverride(req))) {
    throw new AppError("This equipment is in maintenance and requires OWNER or ADMIN override.", 409, "EQUIPMENT_MAINTENANCE");
  }
  const existing=(await query("SELECT * FROM equipment_assignments WHERE event_id=$1 AND equipment_id=$2 AND released_at IS NULL",[req.params.id,equipmentId])).rows[0];
  if(existing)return existing;
  const availability = await checkAvailability({
    eventDate: event.rows[0].event_date,
    setupTime: event.rows[0].setup_time,
    startTime: event.rows[0].start_time,
    endTime: event.rows[0].end_time,
    breakdownTime: event.rows[0].breakdown_time,
    experienceId: event.rows[0].experience_id,
    eventId: req.params.id
  });
  const equipmentConflict = availability.conflicts.find((conflict) => conflict.type === "EQUIPMENT_CONFLICT" && conflict.records.some((record) => record.id === equipmentId));
  if (equipmentConflict) throw new AppError("This equipment is already reserved for an overlapping event.", 409, "EQUIPMENT_DOUBLE_BOOKED");
  const assigned = await query(
    "INSERT INTO equipment_assignments (event_id, equipment_id, assigned_by, lifecycle_status, checkout_notes) VALUES ($1,$2,$3,'RESERVED',$4) RETURNING *",
    [req.params.id, equipmentId, req.user.id, req.body.notes || null]
  );
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "equipment_assigned", summary: `${equipment.rows[0].name} assigned` });
  await writeAudit({ req, action: "equipment_assigned", entity: "event", entityId: req.params.id, after: assigned.rows[0] });
  return assigned.rows[0];
 });
 res.status(201).json(result);
}));

adminRouter.post("/events/:id/equipment/:assignmentId/:action", requireAnyPermission("write:operations", "read:attendant"), asyncHandler(async (req, res) => {
  res.json(await updateEquipmentLifecycle(req.params.id, req.params.assignmentId, req.params.action, req.body, req.user));
}));

adminRouter.delete("/events/:id/equipment/:assignmentId", requirePermission("write:events"), asyncHandler(async (req, res) => {
  const updated = await query("UPDATE equipment_assignments SET released_at=now() WHERE id=$1 AND event_id=$2 AND released_at IS NULL RETURNING *", [req.params.assignmentId, req.params.id]);
  if (!updated.rows[0]) throw notFound("Equipment assignment");
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "equipment_removed", summary: "Equipment assignment removed" });
  await writeAudit({ req, action: "equipment_removed", entity: "event", entityId: req.params.id, after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.post("/events/:id/staff", requirePermission("write:events"), asyncHandler(async (req, res) => {
 const result=await transaction(async()=>{
  const { staffProfileId, assignmentRole = "ATTENDANT", notes = null, call_time = null, instructions = null, lead_attendant = false } = req.body;
  const event = await query("SELECT * FROM events WHERE id=$1 AND deleted_at IS NULL", [req.params.id]);
  if (!event.rows[0]) throw notFound("Event");
  const staff = await query("SELECT * FROM staff_profiles WHERE id=$1 AND deleted_at IS NULL AND active=true FOR UPDATE", [staffProfileId]);
  if (!staff.rows[0]) throw notFound("Staff");
  if ((staff.rows[0].availability?.unavailable_dates || []).includes((event.rows[0].event_date instanceof Date ? event.rows[0].event_date.toISOString().slice(0,10) : String(event.rows[0].event_date).slice(0,10)))) throw new AppError("This staff member is unavailable on the event date.",409,"STAFF_UNAVAILABLE");
  const existing=(await query("SELECT * FROM staff_assignments WHERE event_id=$1 AND staff_profile_id=$2 AND released_at IS NULL",[req.params.id,staffProfileId])).rows[0];
  if(existing)return existing;
  const conflict = await query(
    `SELECT e.id, e.event_name, e.event_date, e.start_time, e.end_time, e.venue_name
     FROM staff_assignments sa
     JOIN events e ON e.id=sa.event_id
     WHERE sa.staff_profile_id=$1 AND sa.released_at IS NULL AND e.id <> $2
       AND event_unavailable_range(e.id) && event_unavailable_range($2)`,
    [staffProfileId, req.params.id]
  );
  if (conflict.rows[0]) throw new AppError("This staff member is already assigned to an overlapping event.", 409, "STAFF_DOUBLE_BOOKED", { conflict: conflict.rows[0] });
  const assigned = await query(
    "INSERT INTO staff_assignments (event_id, staff_profile_id, assignment_role, notes, call_time, instructions, lead_attendant) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *",
    [req.params.id, staffProfileId, assignmentRole, notes, call_time || event.rows[0].setup_time || null, instructions, Boolean(lead_attendant || assignmentRole === "LEAD_ATTENDANT")]
  );
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "staff_assigned", summary: `${staff.rows[0].name} assigned` });
  await writeAudit({ req, action: "staff_assigned", entity: "event", entityId: req.params.id, after: assigned.rows[0] });
  return assigned.rows[0];
 });
 res.status(201).json(result);
}));

adminRouter.patch("/events/:id/staff/:assignmentId", requirePermission("write:events"), asyncHandler(async (req, res) => {
  const body = cleanPatch(req.body, ["assignment_role", "notes", "call_time", "instructions", "lead_attendant"]);
  const fields = Object.keys(body);
  if (!fields.length) throw new AppError("No supported fields to update.", 400, "NO_FIELDS");
  const values = fields.map((field) => body[field]);
  values.push(req.params.assignmentId, req.params.id);
  const updated = await query(
    `UPDATE staff_assignments SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(", ")}
     WHERE id=$${values.length - 1} AND event_id=$${values.length} AND released_at IS NULL RETURNING *`,
    values
  );
  if (!updated.rows[0]) throw notFound("Staff assignment");
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "staff_assignment_changed", summary: "Staff assignment updated" });
  await writeAudit({ req, action: "staff_assignment_changed", entity: "event", entityId: req.params.id, after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.post("/events/:id/staff/:assignmentId/acknowledge", requirePermission("read:attendant"), asyncHandler(async (req, res) => {
  res.json(await acknowledgeAssignment(req.params.id, req.params.assignmentId, req.user, { status: "ACKNOWLEDGED" }));
}));

adminRouter.post("/events/:id/staff/:assignmentId/decline", requirePermission("read:attendant"), asyncHandler(async (req, res) => {
  res.json(await acknowledgeAssignment(req.params.id, req.params.assignmentId, req.user, { status: "DECLINED", reason: req.body.reason }));
}));

adminRouter.delete("/events/:id/staff/:assignmentId", requirePermission("write:events"), asyncHandler(async (req, res) => {
  const updated = await query("UPDATE staff_assignments SET released_at=now() WHERE id=$1 AND event_id=$2 AND released_at IS NULL RETURNING *", [req.params.assignmentId, req.params.id]);
  if (!updated.rows[0]) throw notFound("Staff assignment");
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "staff_removed", summary: "Staff assignment removed" });
  await writeAudit({ req, action: "staff_removed", entity: "event", entityId: req.params.id, after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

const taskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  due_date: z.string().date().optional().nullable(),
  assigned_user_id: uuid.optional().nullable(),
  lead_id: uuid.optional().nullable(),
  client_id: uuid.optional().nullable(),
  event_id: uuid.optional().nullable(),
  proposal_id: uuid.optional().nullable(),
  closure_reason: z.string().trim().min(1).max(4000).optional().nullable(),
  status: z.enum(taskStatuses).default("OPEN"),
  priority: z.enum(taskPriorities).default("NORMAL")
}).strict();

adminRouter.post("/tasks", requirePermission("write:tasks"), validate(taskSchema), asyncHandler(async (req, res) => {
  if(['DONE','CANCELLED'].includes(req.body.status)&&!req.body.closure_reason?.trim())throw new AppError('A resolution note is required to close a task.',422,'TASK_RESOLUTION_NOTE_REQUIRED');
  const fields = Object.keys(req.body);
  const values = Object.values(req.body);
  const inserted = await query(`INSERT INTO tasks (${fields.join(",")}) VALUES (${fields.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values);
  const entityType = req.body.event_id ? "event" : req.body.lead_id ? "lead" : req.body.client_id ? "client" : "task";
  const entityId = req.body.event_id || req.body.lead_id || req.body.client_id || inserted.rows[0].id;
  await recordActivity({ actorUserId: req.user.id, entityType, entityId, action: "task_created", summary: `Task created: ${req.body.title}` });
  await writeAudit({ req, action: "task_created", entity: "task", entityId: inserted.rows[0].id, after: inserted.rows[0] });
  res.status(201).json(inserted.rows[0]);
}));

adminRouter.patch("/tasks/:id", requirePermission("write:tasks"), validate(taskSchema.omit({status:true,priority:true}).partial().extend({status:z.enum(taskStatuses).optional(),priority:z.enum(taskPriorities).optional()})), asyncHandler(async (req, res) => {
  const updated = await transaction(async () => {
  const before = await query("SELECT * FROM tasks WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [req.params.id]);
  if (!before.rows[0]) throw notFound("Task");
  if(['DONE','CANCELLED'].includes(req.body.status)&&req.body.status!==before.rows[0].status&&!req.body.closure_reason?.trim())throw new AppError('A resolution note is required to close a task.',422,'TASK_RESOLUTION_NOTE_REQUIRED');
  if(['DONE','CANCELLED'].includes(req.body.status||before.rows[0].status)&&Object.hasOwn(req.body,'closure_reason')&&!req.body.closure_reason?.trim())throw new AppError('A closed task must retain its resolution note.',422,'TASK_RESOLUTION_NOTE_REQUIRED');
  const updated = await updateById({ table: "tasks", id: req.params.id, body: req.body, allowed: ["title", "description", "due_date", "assigned_user_id", "lead_id", "client_id", "event_id", "proposal_id", "status", "priority", "closure_reason"] });
  await recordActivity({ actorUserId: req.user.id, entityType: updated.event_id ? "event" : updated.lead_id ? "lead" : "task", entityId: updated.event_id || updated.lead_id || updated.id, action: updated.status === "DONE" ? "task_completed" : "task_edited", summary: updated.status === "DONE" ? `Task completed: ${updated.title}` : `Task edited: ${updated.title}` });
  await writeAudit({ req, action: updated.status === "DONE" ? "task_completed" : "task_edited", entity: "task", entityId: req.params.id, before: before.rows[0], after: updated });
  return updated;
  });
  res.json(updated);
}));

adminRouter.delete("/tasks/:id", requirePermission("write:tasks"), asyncHandler(async (req, res) => {
  const updated = await query("UPDATE tasks SET deleted_at=now(), updated_at=now() WHERE id=$1 AND deleted_at IS NULL RETURNING *", [req.params.id]);
  if (!updated.rows[0]) throw notFound("Task");
  await writeAudit({ req, action: "task_deleted", entity: "task", entityId: req.params.id, before: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.post("/events/:id/communications", requirePermission("write:events"), asyncHandler(async (req, res) => {
  const type = req.body.type === "OTHER" ? "NOTE" : req.body.type;
  const inserted = await query(
    `INSERT INTO communications (event_id, type, direction, subject, message_summary, occurred_at, user_id)
     VALUES ($1,$2,$3,$4,$5,COALESCE($6::timestamptz, now()),$7) RETURNING *`,
    [req.params.id, type, req.body.direction || "INTERNAL", req.body.subject || null, req.body.summary || req.body.message_summary, req.body.timestamp || null, req.user.id]
  );
  await recordActivity({ actorUserId: req.user.id, entityType: "event", entityId: req.params.id, action: "communication_logged", summary: "Communication logged" });
  res.status(201).json(inserted.rows[0]);
}));

const paymentSchema = z.object({
  event_id: uuid.optional().nullable(),
  client_id: uuid.optional().nullable(),
  invoice_id: uuid.optional().nullable(),
  amount: money.refine((value) => Number(value) > 0, "Payment amount must be greater than zero."),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  payment_method: z.enum(["CARD", "CASH", "CHECK", "BANK_TRANSFER", "ZELLE", "EXTERNAL_CARD", "OTHER"]),
  reference_number: z.string().optional().nullable(),
  payment_date: z.string(),
  notes: z.string().optional().nullable(),
  idempotency_key: z.string().optional().nullable()
});

adminRouter.post("/payments", requirePermission("write:finance"), validate(paymentSchema.refine(value=>value.invoice_id || (value.event_id && value.client_id), "Select an invoice or both a client and an event.")), asyncHandler(async (req, res) => {
  res.status(201).json(await recordManualPayment(req));
}));

adminRouter.get("/analytics", requirePermission("read:analytics"), asyncHandler(async (req, res) => {
  const [summary, revenueByMonth, byPackage, byExperience, sourcePerformance] = await Promise.all([
    reportingQuery(`SELECT
      (SELECT count(*)::int FROM leads WHERE date_trunc('month', created_at)=date_trunc('month', now())) AS leads_this_month,
      (SELECT count(*)::int FROM bookings WHERE date_trunc('month', created_at)=date_trunc('month', now())) AS bookings_this_month,
      (SELECT COALESCE(sum(total),0)::text FROM bookings) AS revenue_booked,
      (SELECT COALESCE(sum(amount_paid),0)::text FROM bookings) AS revenue_collected,
      (SELECT COALESCE(sum(balance_due),0)::text FROM bookings) AS outstanding_balance,
      (SELECT COALESCE(avg(total),0)::text FROM bookings) AS average_booking_value`),
    reportingQuery("SELECT to_char(created_at, 'YYYY-MM') AS month, sum(total)::text AS revenue FROM bookings GROUP BY 1 ORDER BY 1"),
    reportingQuery("SELECT p.name, count(DISTINCT ep.event_id)::int AS bookings FROM event_packages ep JOIN events e ON e.id=ep.event_id AND e.deleted_at IS NULL JOIN packages p ON p.id=ep.package_id GROUP BY p.name ORDER BY bookings DESC, p.name"),
    reportingQuery("SELECT x.name, count(DISTINCT ee.event_id)::int AS bookings FROM event_experiences ee JOIN events e ON e.id=ee.event_id AND e.deleted_at IS NULL JOIN experiences x ON x.id=ee.experience_id GROUP BY x.name ORDER BY bookings DESC, x.name"),
    reportingQuery("SELECT COALESCE(referral_source, lead_source, 'Unknown') AS source, count(*)::int AS leads, count(*) FILTER (WHERE status='WON')::int AS won FROM leads GROUP BY 1 ORDER BY leads DESC")
  ]);
  const [phase8, phase9] = await Promise.all([sourceQualityAnalytics(), operationsAnalytics()]);
  const dashboard = await getOperationalDashboard({range:req.query.range || "mtd",user:req.user});
  const metrics=Object.fromEntries(dashboard.groups.flatMap(g=>g.metrics).map(m=>[m.key,m.value]));
  res.json({
    summary: {leads:metrics.new_leads,bookings:metrics.bookings_won,booked_revenue:metrics.booked_revenue,collected_revenue:metrics.collected_revenue,outstanding_balance:metrics.outstanding_balance,average_booking_value:metrics.average_booking_value},
    sales: dashboard.sales,
    commerce:await keepsakesSalesReport({user:req.user,range:dashboard.sqlRange,bookingCollected:metrics.collected_revenue}),
    range:dashboard.sqlRange,
    metricDefinitions:dashboard.metricDefinitions,
    revenueByMonth: dashboard.trends.map(row=>({month:row.bucket,revenue:row.booked_revenue})),
    bookingsByPackage: byPackage.rows,
    bookingsByExperience: byExperience.rows,
    leadSourcePerformance: sourcePerformance.rows,
    sourceQuality: phase8.sourceQuality,
    campaignPerformance: phase8.campaignPerformance,
    operationsSummary: phase9.operationsSummary,
    incidentsByType: phase9.incidentsByType,
    equipmentUsage: phase9.equipmentUsage
  });
}));

function sampleProviderLead(provider) {
  return {
    external_lead_id: `test-${Date.now()}`,
    form_id: "test-form",
    form_name: `${String(provider).toUpperCase()} Test Form`,
    full_name: "Taylor Demo",
    email: `test-${Date.now()}@example.com`,
    phone: "555-0108",
    event_type: "Wedding",
    event_date: "2026-10-24",
    city: "Dallas",
    state: "TX",
    campaign_name: "Phase 8 Test Campaign",
    source_subtype: String(provider).toUpperCase() === "META" ? "INSTAGRAM" : String(provider).toUpperCase()
  };
}

adminRouter.get("/search", requirePermission("read:admin"), asyncHandler(async (req, res) => {
  res.json({ data: await searchAdmin(req.user,req.query.q) });
}));

adminRouter.get("/audit-logs",requirePermission("read:audit"),asyncHandler(async(req,res)=>{
 const values=[],where=["a.deleted_at IS NULL"];
 for(const [key,column] of [["actor","u.name"],["action","a.action"],["entity","a.entity"]])if(req.query[key]){values.push(`%${String(req.query[key]).slice(0,150)}%`);where.push(`${column} ILIKE $${values.length}`);}
 for(const [key,op] of [["from",">="],["to","<"]])if(req.query[key]){const value=z.string().date().parse(req.query[key]);values.push(value);where.push(`a.created_at ${op} $${values.length}::date${key==='to'?" + interval '1 day'":""}`);}
 const page=Math.max(1,Math.min(100000,Math.floor(Number(req.query.page))||1)),pageSize=Math.max(1,Math.min(50,Math.floor(Number(req.query.pageSize))||50));
 const count=(await query(`SELECT count(*)::int total FROM audit_logs a LEFT JOIN users u ON u.id=COALESCE(a.actor_user_id,a.user_id) WHERE ${where.join(' AND ')}`,values)).rows[0].total;
 const result=await query(`SELECT COALESCE(a.before_json,a.before_value) AS before,COALESCE(a.after_json,a.after_value) AS after,a.id,a.action,a.entity,a.entity_id,a.created_at,COALESCE(u.name,'System') AS actor_name,
 COALESCE(a.after_value->>'name',a.after_value->>'event_name',a.after_value->>'proposal_number',a.after_value->>'invoice_number',a.before_value->>'name',initcap(a.entity)) AS target_label
 FROM audit_logs a LEFT JOIN users u ON u.id=COALESCE(a.actor_user_id,a.user_id) WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC,a.id LIMIT $${values.length+1} OFFSET $${values.length+2}`, [...values,pageSize,(page-1)*pageSize]);
 res.json({data:result.rows.map(row=>({...row,before:redactAudit(row.before),after:redactAudit(row.after),changes:auditChanges(row.before,row.after)})),pagination:{page,pageSize,total:count}});
}));

adminRouter.get("/settings", requirePermission("read:settings"), asyncHandler(async (_req, res) => {
  const settings = await query("SELECT * FROM business_settings LIMIT 1");
  res.json(settings.rows[0]);
}));

const settingsSchema = z.object({
  default_planning_due_days:z.coerce.number().int().min(0).max(365).optional(),
  default_creative_due_days:z.coerce.number().int().min(0).max(365).optional(),
  business_name: z.string().min(1).optional(),
  legal_business_name: z.string().optional().nullable(),
  business_email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  website: z.string().optional().nullable(),
  service_area: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  timezone: z.string().refine(value=>{try{new Intl.DateTimeFormat("en",{timeZone:value});return true;}catch{return false;}},"Use a valid timezone.").optional(),
  business_week_start: z.coerce.number().int().min(0).max(6).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  sales_tax_percent: z.coerce.number().min(0).max(100).optional(),
  default_deposit_percent: z.coerce.number().min(0).max(100).optional(),
  default_balance_due_days: z.coerce.number().int().min(0).optional(),
  invoice_prefix: z.string().min(1).optional(),
  proposal_prefix: z.string().min(1).optional(),
  next_invoice_number: z.coerce.number().int().positive().optional(),
  next_proposal_number: z.coerce.number().int().positive().optional(),
  proposal_default_intro: z.string().optional(),
  proposal_default_next_steps: z.string().optional(),
  proposal_default_terms: z.string().optional(),
  proposal_default_validity_days: z.coerce.number().int().positive().optional(),
  proposal_acceptance_wording: z.string().optional(),
  invoice_default_payment_terms: z.string().optional(),
  invoice_default_notes: z.string().optional(),
  invoice_default_due_days: z.coerce.number().int().positive().optional(),
  brand_line: z.string().optional(),
  booking_confirmation_policy: z.enum(["MANUAL", "PROPOSAL_ACCEPTED", "DEPOSIT_PAID", "FULL_PAYMENT"]).optional(),
  default_deposit_type: z.enum(["PERCENTAGE", "FIXED"]).optional(),
  default_deposit_value: z.coerce.number().min(0).optional(),
  default_balance_due_days_before_event: z.coerce.number().int().min(0).optional(),
  default_equipment_turnaround_buffer_minutes: z.coerce.number().int().min(0).optional(),
  default_staff_travel_buffer_minutes: z.coerce.number().int().min(0).optional(),
  setup_warning_minutes: z.coerce.number().int().min(0).optional(),
  event_start_warning_minutes: z.coerce.number().int().min(0).optional(),
  equipment_return_warning_hours: z.coerce.number().int().min(0).optional(),
  delivery_default_expiration_days: z.coerce.number().int().min(1).optional().nullable(),
  stripe_enabled: z.boolean().optional(),
  paypal_enabled: z.boolean().optional(),
  offline_payment_instructions: z.string().optional(),
  default_setup_buffer_minutes: z.coerce.number().int().min(0).optional(),
  default_breakdown_buffer_minutes: z.coerce.number().int().min(0).optional(),
  lead_assignment_mode: z.enum(["MANUAL", "ROUND_ROBIN", "SPECIFIC_USER", "BY_SOURCE"]).optional(),
  lead_assignment_user_id: uuid.optional().nullable(),
  lead_assignment_rules: z.record(z.string(), z.string()).optional(),
  auto_acknowledge_website_leads: z.boolean().optional(),
  auto_acknowledge_social_leads: z.boolean().optional(),
  sms_escalations: z.object({event_24h:z.boolean(),overdue_balance:z.boolean(),urgent_operations:z.boolean(),overdue_days:z.number().int().min(1).max(90),email_delay_hours:z.number().int().min(0).max(168).optional()}).optional(),
  business_hours: z.record(z.string(), z.array(z.string())).optional(),
  google_review_url: z.string().optional().nullable(),
  facebook_review_url: z.string().optional().nullable(),
  other_review_url: z.string().optional().nullable()
}).passthrough();

adminRouter.patch("/settings/payment-checkout", requirePermission("write:settings"), validate(z.object({
  stripe_enabled: z.boolean()
})), asyncHandler(async (req, res) => {
  const before = await query("SELECT id, stripe_enabled FROM business_settings LIMIT 1");
  const existing = before.rows[0];
  if (!existing) throw notFound("Settings");
  const updated = await query(
    "UPDATE business_settings SET stripe_enabled=$1, updated_at=now() WHERE id=$2 RETURNING id, stripe_enabled",
    [req.body.stripe_enabled, existing.id]
  );
  await writeAudit({
    req,
    action: "payment_checkout_settings_changed",
    entity: "business_settings",
    entityId: existing.id,
    before: existing,
    after: updated.rows[0]
  });
  res.json(updated.rows[0]);
}));

adminRouter.patch("/settings", requirePermission("write:settings"), validate(settingsSchema), asyncHandler(async (req, res) => {
  const before = await query("SELECT * FROM business_settings LIMIT 1");
  const existing = before.rows[0];
  if (!existing) throw notFound("Settings");
  const body = cleanPatch(req.body, ["business_name", "legal_business_name", "business_email", "phone", "website", "service_area", "address", "timezone", "business_week_start", "currency", "sales_tax_percent", "default_deposit_percent", "default_balance_due_days", "invoice_prefix", "proposal_prefix", "next_invoice_number", "next_proposal_number", "proposal_default_intro", "proposal_default_next_steps", "proposal_default_terms", "proposal_default_validity_days", "proposal_acceptance_wording", "invoice_default_payment_terms", "invoice_default_notes", "invoice_default_due_days", "brand_line", "booking_confirmation_policy", "default_deposit_type", "default_deposit_value", "default_balance_due_days_before_event", "default_equipment_turnaround_buffer_minutes", "default_staff_travel_buffer_minutes", "setup_warning_minutes", "event_start_warning_minutes", "equipment_return_warning_hours", "delivery_default_expiration_days", "stripe_enabled", "paypal_enabled", "offline_payment_instructions", "default_setup_buffer_minutes", "default_breakdown_buffer_minutes", "lead_assignment_mode", "lead_assignment_user_id", "lead_assignment_rules", "auto_acknowledge_website_leads", "auto_acknowledge_social_leads", "sms_escalations", "business_hours", "google_review_url", "facebook_review_url", "other_review_url"]);
  const fields = Object.keys(body);
  if (!fields.length) throw new AppError("No supported fields to update.", 400, "NO_FIELDS");
  const values = fields.map((field) => body[field]);
  values.push(existing.id);
  const updated = await query(`UPDATE business_settings SET ${fields.map((field, index) => `${field}=$${index + 1}`).join(", ")}, updated_at=now() WHERE id=$${values.length} RETURNING *`, values);
  await writeAudit({ req, action: "settings_changed", entity: "business_settings", entityId: existing.id, before: existing, after: updated.rows[0] });
  res.json(updated.rows[0]);
}));

adminRouter.get('/integrations/marketplace',requirePermission('read:integrations'),asyncHandler(async(req,res)=>res.json(await integrationMarketplace(req.query))));
adminRouter.get('/integrations/catalog',requirePermission('read:integrations'),asyncHandler(async(req,res)=>res.json(await integrationCatalog())));
adminRouter.post('/integrations/:provider/local-test',requirePermission('write:settings'),asyncHandler(async(req,res)=>res.json(await testIntegration(req.params.provider,req.user))));
adminRouter.patch('/sms-consent/:type/:id',requirePermission('write:sales'),asyncHandler(async(req,res)=>{
 const body=z.object({consented:z.boolean(),source:z.string().trim().max(240).optional()}).parse(req.body);
 res.json(await setSmsConsent({entityType:req.params.type,entityId:z.string().uuid().parse(req.params.id),...body,req}));
}));
adminRouter.post('/sms-escalations',requirePermission('write:events'),asyncHandler(async(req,res)=>{
 const body=z.object({entityType:z.enum(['event','invoice']),entityId:z.string().uuid(),rule:z.enum(['event_24h','overdue_balance','urgent_operations']),reason:z.string().max(180).optional(),occurrence:z.string().max(80).optional()}).parse(req.body);
 res.json(await queueSmsEscalation(body));
}));
adminRouter.post('/invoices/:id/revoke-access',requirePermission('write:finance'),asyncHandler(async(req,res)=>{
 const row=(await query('UPDATE invoices SET token_revoked_at=now() WHERE id=$1 RETURNING id',[z.string().uuid().parse(req.params.id)])).rows[0];
 if(!row)throw new AppError('Invoice not found.',404,'INVOICE_NOT_FOUND');
 await writeAudit({req,action:'invoice_access_revoked',entity:'invoice',entityId:row.id});res.json(row);
}));

adminRouter.get('/dashboard/sales-records',requirePermission('read:finance'),asyncHandler(async(req,res)=>{
  const {from,to,category,bucket}=z.object({
    from:z.string().datetime(),to:z.string().datetime(),category:z.enum(Object.keys(revenueDefinitions)),
    bucket:z.string().regex(/^\d{4}-\d{2}(-\d{2}( \d{2}:00)?)?$/).optional()
  }).parse(req.query);
  const timezone=(await query('SELECT timezone FROM business_settings LIMIT 1')).rows[0]?.timezone||'America/Chicago';
  const format=bucket?.length===7?'YYYY-MM':bucket?.length===16?'YYYY-MM-DD HH24:00':'YYYY-MM-DD';
  res.json(await salesRevenue([from,to],timezone,format,{category,bucket}));
}));
adminRouter.get('/dashboard/revenue-records',requirePermission('read:finance'),asyncHandler(async(req,res)=>res.json(await revenueRecords(req.query))));

adminRouter.get('/data-review',requirePermission('read:settings'),asyncHandler(async(req,res)=>res.json(await reviewData(req.query,req.user))));
adminRouter.patch('/data-review/:type/:id',requirePermission('write:settings'),asyncHandler(async(req,res)=>res.json(await classifyData(req))));

adminRouter.post('/invoices/:id/reissue-access',requirePermission('write:finance'),asyncHandler(async(req,res)=>{
 const token=crypto.randomBytes(24).toString('hex');
 const row=(await query('UPDATE invoices SET secure_token=$1,token_revoked_at=NULL,token_expires_at=NULL WHERE id=$2 AND deleted_at IS NULL RETURNING id',[token,z.string().uuid().parse(req.params.id)])).rows[0];
 if(!row)throw new AppError('Invoice not found.',404,'NOT_FOUND');
 await writeAudit({req,action:'invoice_access_reissued',entity:'invoice',entityId:row.id});res.json({id:row.id});
}));

adminRouter.get('/proposal-assets',requirePermission('write:sales'),asyncHandler(async(_req,res)=>{const rows=await query("SELECT id,filename,alt_text,mime_type FROM media_library WHERE deleted_at IS NULL AND visibility<>'ARCHIVED' AND permission_state='APPROVED' AND mime_type IN('image/jpeg','image/png') ORDER BY created_at DESC LIMIT 200");res.json({data:rows.rows});}));
adminRouter.post('/proposal-assets',requirePermission('write:sales'),asyncHandler(async(req,res)=>{const b=z.object({filename:z.string().min(1).max(160),mimeType:z.enum(['image/jpeg','image/png']),data:z.string().min(1).max(14*1024*1024)}).parse(req.body);const media=await uploadMedia({...req,body:{...b,visibility:'PRIVATE',permissionState:'APPROVED',mediaType:'IMAGE',tags:['proposal-visual']}});await writeAudit({req,action:'proposal_asset_uploaded',entity:'media_library',entityId:media.id});res.status(201).json({id:media.id,filename:media.filename});}));
adminRouter.get('/proposal-assets/:id/file',requirePermission('write:sales'),asyncHandler(async(req,res)=>{const row=(await query("SELECT storage_key,mime_type FROM media_library WHERE id=$1 AND deleted_at IS NULL AND permission_state='APPROVED' AND mime_type IN('image/jpeg','image/png')",[z.string().uuid().parse(req.params.id)])).rows[0];if(!row)throw notFound('Asset');res.set('Cache-Control','private, no-store').type(row.mime_type).send(await getStorageProvider().get(row.storage_key));}));

for (const [kind, permission] of [["invoices", "write:finance"], ["proposals", "write:sales"]]) {
  adminRouter.post(`/${kind}/:id/ensure-access`, requirePermission(permission), asyncHandler(async (req, res) => {
    res.json(await recoverDocumentAccess(kind, z.string().uuid().parse(req.params.id), req));
  }));
}
