import type { AdminRole, ISODate, Language } from '@/domain/types'
import type { AccessLevel, AdminModule } from '@/auth/permissions'

// Types propres au back-office (le modèle partagé vit dans domain/types.ts)

/** Auteur d'une action, enregistré dans le journal d'audit */
export type Actor = { id: string; name: string }

/** Actions tracées — libellés : `admin:auditActions.<action>` */
export type AuditAction =
  | 'userEnable'
  | 'userDisable'
  | 'userResetPassword'
  | 'partnerValidate'
  | 'partnerBlock'
  | 'partnerUnblock'
  | 'establishmentValidate'
  | 'establishmentReject'
  | 'establishmentRequestChanges'
  | 'establishmentDisable'
  | 'eventValidate'
  | 'eventReject'
  | 'eventFeature'
  | 'eventUnfeature'
  | 'eventQuota'
  | 'listingValidate'
  | 'listingReject'
  | 'mediaApprove'
  | 'mediaReject'
  | 'mediaRequirements'
  | 'bookingCancel'
  | 'bookingModify'
  | 'bookingRehouse'
  | 'penaltyWaive'
  | 'cancellationForceMajeure'
  | 'payoutApprove'
  | 'payoutRetry'
  | 'paymentReconcile'
  | 'refundCreate'
  | 'claimReply'
  | 'claimRequestInfo'
  | 'claimAssign'
  | 'claimForward'
  | 'claimResolve'
  | 'claimClose'
  | 'claimReject'
  | 'assistantTakeover'
  | 'assistantReply'
  | 'assistantClose'
  | 'assistantSettings'
  | 'knowledgeCreate'
  | 'knowledgeUpdate'
  | 'knowledgeDelete'
  | 'categoryCreate'
  | 'categoryUpdate'
  | 'categoryDelete'
  | 'placeCreate'
  | 'placeUpdate'
  | 'placeDelete'
  | 'contentUpdate'
  | 'emailTemplateUpdate'
  | 'rolesUpdate'
  | 'adminRoleAssign'
  | 'settingsUpdate'
  | 'profileUpdate'

/** Type d'objet concerné — libellés : `admin:auditObjects.<type>` */
export type AuditObjectType =
  | 'user'
  | 'partner'
  | 'establishment'
  | 'event'
  | 'listing'
  | 'media'
  | 'booking'
  | 'cancellation'
  | 'payment'
  | 'payout'
  | 'claim'
  | 'conversation'
  | 'knowledge'
  | 'category'
  | 'place'
  | 'content'
  | 'emailTemplate'
  | 'role'
  | 'settings'

export type AuditEntry = {
  id: string
  at: ISODate
  actorId: string
  actorName: string
  action: AuditAction
  objectType: AuditObjectType
  objectId: string
  objectLabel: string
  reason?: string
}

/** Paramètres de la plateforme (CDC §10, §17) — valeurs par défaut issues de domain/rules.ts */
export type PlatformSettings = {
  clientFreeChangeHours: number
  cancellationLimitHours: number
  clientLatePenaltyRate: number
  partnerPenaltyRate: number
  partnerCancellationTolerance: number
  partnerCancellationWindowMonths: number
  claimFirstResponseHours: number
  serviceFeeStayRate: number
  serviceFeeTicketRate: number
  serviceFeeRentRate: number
  payoutApprovalThreshold: number
  pendingPaymentExpiryMinutes: number
}

/** Matrice éditable des permissions (copie locale de ADMIN_PERMISSIONS) */
export type RoleMatrix = Record<AdminRole, Record<AdminModule, AccessLevel[]>>

/** Période du tableau de bord */
export type StatsPeriod = 'today' | '7d' | '30d' | '90d' | '12m'

/** Texte bilingue des contenus éditables */
export type Localized = Record<Language, string>
