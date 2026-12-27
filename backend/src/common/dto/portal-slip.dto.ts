/**
 * A printed sign-in slip: the phone (else email) the person signs in with
 * and a one-time password, shown only now. They choose their own password
 * at first sign-in.
 */
export class PortalSlipDto {
  signInWith: string;
  temporaryPassword: string;
}
