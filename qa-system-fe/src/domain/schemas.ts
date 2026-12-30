import { z } from 'zod';

/** Shared by the browser and the Vite file store plugin (TECHNICAL §5). */
export const COMPANY_ID_RE = /^[a-z0-9-]{2,40}$/;
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected yyyy-MM-dd');
const nullableDate = isoDate.nullable();

export const i18nText = z.object({ en: z.string(), ar: z.string() });
export const toneSchema = z.enum(['success', 'danger', 'warning', 'neutral']);

export const optionSchema = z.object({ key: z.string().min(1), label: i18nText, points: z.number().min(0) });
export const criterionSchema = z.object({
  key: z.string().min(1),
  label: i18nText,
  weight: z.number().positive(),
  options: z.array(optionSchema),
});
export const decisionSchema = z.object({
  key: z.string().min(1),
  label: i18nText,
  tone: toneSchema,
  linkedCriterion: z.string().nullable(),
  linkedOption: z.string().nullable(),
});
export const bandSchema = z.object({
  key: z.string().min(1),
  label: i18nText,
  minPercent: z.number().min(0).max(100),
  tone: toneSchema,
});
export const templateSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().min(1),
  criteria: z.array(criterionSchema),
  decisions: z.array(decisionSchema),
  bands: z.array(bandSchema),
});

export const formMetaSchema = z.object({
  title: z.string(),
  code: z.string(),
  issueNo: z.string(),
  issueDate: z.string(),
});
export const materialTypeSchema = z.object({ prefix: z.string().min(1), type: z.enum(['API', 'EXCIPIENT', 'OTHER']) });

export const companySchema = z.object({
  id: z.string().regex(COMPANY_ID_RE),
  name: z.string().min(1),
  shortName: z.string().min(1),
  department: z.string(),
  logoDataUrl: z.string().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  qcNoPattern: z.string().includes('{n}'),
  materialTypes: z.array(materialTypeSchema),
  forms: z.object({ consignment: formMetaSchema, performance: formMetaSchema }),
  expiryWarningDays: z.number().int().min(0),
  templates: z.array(templateSchema).min(1),
  activeTemplateVersion: z.number().int().positive(),
  active: z.boolean(),
  createdAt: z.string(),
});

export const consignmentSchema = z.object({
  id: z.string().min(1),
  serial: z.number().int().positive(),
  qcNo: z.string().min(1),
  rmCode: z.string().min(1),
  rmName: z.string().min(1),
  supplierBatchNo: z.string(),
  sapBatchNo: z.string().nullable(),
  mfgDate: nullableDate,
  expDate: nullableDate,
  receivedDate: nullableDate,
  supplierId: z.string().min(1),
  manufacturerName: z.string(),
  manufacturerCountry: z.string().nullable(),
  decision: z.string().min(1),
  templateVersion: z.number().int().positive(),
  scores: z.record(z.string(), z.string().nullable()),
  remarks: z.string().nullable(),
  repeatGroupId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  createdBy: z.string(),
  updatedBy: z.string(),
});

export const supplierSchema = z.object({
  id: z.string().min(1),
  erpCode: z.string().nullable(),
  name: z.string().min(1),
  street: z.string().nullable(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  inErpMaster: z.boolean(),
  active: z.boolean(),
});

export const evaluationStatus = z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED']);
export const evaluationLineSchema = z.object({
  consignmentId: z.string(),
  qcNo: z.string(),
  rmName: z.string(),
  batchNo: z.string(),
  points: z.number(),
  percent: z.number(),
  complete: z.boolean(),
});
export const evaluationSchema = z.object({
  id: z.string().min(1),
  number: z.string().min(1),
  supplierId: z.string().min(1),
  rmCode: z.string().nullable(),
  periodFrom: nullableDate,
  periodTo: nullableDate,
  includeUnscored: z.boolean(),
  templateVersion: z.number().int().positive(),
  lines: z.array(evaluationLineSchema),
  sumPercent: z.number(),
  batches: z.number().int().min(0),
  average: z.number(),
  bandKey: z.string().nullable(),
  status: evaluationStatus,
  preparedBy: z.string(),
  preparedAt: z.string(),
  reviewedBy: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewComment: z.string().nullable(),
});

export const repeatGroupSchema = z.object({
  id: z.string().min(1),
  serials: z.array(z.number().int()),
  consignmentIds: z.array(z.string()),
});

export const roleSchema = z.enum(['QA_MANAGER', 'QA_OFFICER', 'VIEWER']);
export const appUserSchema = z.object({
  id: z.string().min(1),
  /** Sign-in name, lower case (QA-30). Defaulted when parsing older documents; the server fills it by migration. */
  username: z.string().default(''),
  name: z.string().min(1),
  title: z.string(),
  platformAdmin: z.boolean(),
  active: z.boolean().default(true),
  memberships: z.array(z.object({ companyId: z.string().regex(COMPANY_ID_RE), role: roleSchema })),
});
/** Admin view of a user (GET /api/admin/users): adds credential status, never the hash. */
export const adminUserSchema = appUserSchema.extend({
  hasPassword: z.boolean(),
  mustChangePassword: z.boolean(),
  lockedUntil: z.string().nullable(),
  passwordChangedAt: z.string().nullable(),
});
export const companySummarySchema = z.object({
  id: z.string().regex(COMPANY_ID_RE),
  name: z.string().min(1),
  shortName: z.string().min(1),
  primaryColor: z.string(),
  logoDataUrl: z.string().nullable(),
  active: z.boolean(),
  hasSeed: z.boolean().optional(),
});

const header = { revision: z.number().int().min(0), updatedAt: z.string().optional() };
export const platformDocSchema = z.object({
  ...header,
  companies: z.array(companySummarySchema),
  users: z.array(appUserSchema),
});
export const companyDocSchema = z.object({ ...header, company: companySchema });
const col = <T extends z.ZodType>(item: T) => z.object({ ...header, items: z.array(item) });
export const consignmentsDocSchema = col(consignmentSchema);
export const suppliersDocSchema = col(supplierSchema);
export const evaluationsDocSchema = col(evaluationSchema);
export const repeatGroupsDocSchema = col(repeatGroupSchema);

export const COLLECTIONS = ['company', 'consignments', 'suppliers', 'evaluations', 'repeat-groups'] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export const collectionSchemas = {
  company: companyDocSchema,
  consignments: consignmentsDocSchema,
  suppliers: suppliersDocSchema,
  evaluations: evaluationsDocSchema,
  'repeat-groups': repeatGroupsDocSchema,
} as const;

export const bundleSchema = z.object({
  format: z.literal('spell-qa-company-bundle'),
  version: z.literal(1),
  exportedAt: z.string(),
  company: companyDocSchema,
  consignments: consignmentsDocSchema,
  suppliers: suppliersDocSchema,
  evaluations: evaluationsDocSchema,
  repeatGroups: repeatGroupsDocSchema,
});

export const createCompanyBodySchema = z.object({
  company: companySchema,
  templateId: z.string().optional(),
  memberships: z.array(z.object({ userId: z.string(), role: roleSchema })).optional(),
  newUsers: z.array(appUserSchema).optional(),
});

export type I18nText = z.infer<typeof i18nText>;
export type Tone = z.infer<typeof toneSchema>;
export type TemplateOption = z.infer<typeof optionSchema>;
export type TemplateCriterion = z.infer<typeof criterionSchema>;
export type TemplateDecision = z.infer<typeof decisionSchema>;
export type TemplateBand = z.infer<typeof bandSchema>;
export type EvaluationTemplate = z.infer<typeof templateSchema>;
export type FormMeta = z.infer<typeof formMetaSchema>;
export type Company = z.infer<typeof companySchema>;
export type Consignment = z.infer<typeof consignmentSchema>;
export type Supplier = z.infer<typeof supplierSchema>;
export type EvaluationLine = z.infer<typeof evaluationLineSchema>;
export type PerformanceEvaluation = z.infer<typeof evaluationSchema>;
export type EvaluationStatus = z.infer<typeof evaluationStatus>;
export type RepeatGroup = z.infer<typeof repeatGroupSchema>;
export type Role = z.infer<typeof roleSchema>;
export type AppUser = z.infer<typeof appUserSchema>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export type CompanySummary = z.infer<typeof companySummarySchema>;
export type MaterialType = 'API' | 'EXCIPIENT' | 'OTHER';
export type PlatformDoc = z.infer<typeof platformDocSchema>;
export type CompanyDoc = z.infer<typeof companyDocSchema>;
export type CollectionDoc<T> = { revision: number; updatedAt?: string; items: T[] };
export type CompanyBundle = z.infer<typeof bundleSchema>;
export type CreateCompanyBody = z.infer<typeof createCompanyBodySchema>;

/** GET /api/license (LICENSE_DESIGN §3). */
export interface LicenseStatus {
  installationId: string;
  source: 'env' | 'file';
  licensed: boolean;
  failure: 'MISSING' | 'INVALID' | 'OTHER_INSTALLATION' | 'EXPIRED' | null;
  licensee: string | null;
  issued: string | null;
  expires: string | null;
  daysLeft: number | null;
}
