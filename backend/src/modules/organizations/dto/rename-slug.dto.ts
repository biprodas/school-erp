import { IsDefined, IsString } from 'class-validator';
import { IsSlug } from '~/shared/slug/reserved-slugs';

export class RenamedSlugDto {
  slug: string;

  /** Redirects to the new one for 12 months. */
  previousSlug: string;
}

export class RenameSlugDto {
  @IsDefined()
  @IsString()
  @IsSlug()
  slug: string;
}
