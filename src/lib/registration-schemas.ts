/**
 * Backwards-compatible re-export module for registration validation schemas.
 * Canonical definitions live in `@/lib/validations/registration-schemas`.
 */
export {
  mobileNumberSchema,
  teamMemberSchema,
  individualRegistrationSchema,
  teamRegistrationSchema,
  registrationActionSchema,
  RegisterForEventInputSchema,
  type RegistrationActionInput,
  type RegistrationActionResult,
  type RegisterForEventInput,
  type RegistrationPassData,
} from "@/lib/validations/registration-schemas";
