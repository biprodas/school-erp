import type { SlugCheck } from "~/lib/tenancy/slug-check"

/** `POST /public/signup/preview`: what an emailed link will create. */
export interface SignupPreview {
  schoolName: string
  slug: string
  ownerName: string
  email: string
  /** ISO time the link stops working. */
  expiresAt: string
  /** Whether the address is still free (someone may have taken it since). */
  slugCheck: SlugCheck
  /** The email already has an account; it keeps its password. */
  existingAccount: boolean
}
