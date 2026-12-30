/** One `resource:action` key a role can hold. */
export class PermissionDto {
  key: string;
  action: string;
}

/** The keys of one resource, in catalog order. */
export class PermissionGroupDto {
  resource: string;
  permissions: PermissionDto[];
}
