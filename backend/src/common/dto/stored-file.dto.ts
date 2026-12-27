/** A file stored by an upload endpoint, to reference from a later request. */
export class StoredFileDto {
  fileId: string;
}

/** An uploaded image with a signed URL to show it straight away. */
export class StoredFileWithUrlDto extends StoredFileDto {
  url: string;
}
