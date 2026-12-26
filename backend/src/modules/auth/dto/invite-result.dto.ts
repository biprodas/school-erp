/**
 * `InviteResult` for the OpenAPI document: which way the person was
 * invited, and the field that goes with it.
 */
export class InviteResultDto {
  userId: string;
  /**
   * `email`: an activation link was sent. `slip`: phone only, hand over
   * `temporaryPassword` (shown only now). `existing_account`: they sign in
   * with the account they have.
   */
  delivery: 'email' | 'slip' | 'existing_account';
  activationExpiresAt?: Date;
  temporaryPassword?: string;
}
