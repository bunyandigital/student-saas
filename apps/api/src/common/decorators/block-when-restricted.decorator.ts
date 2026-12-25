import { SetMetadata } from '@nestjs/common';

/**
 * Marks an endpoint that a RESTRICTED or ARCHIVED tenant may not call.
 * PRD 5.3 (c): Restricted keeps full read access but cannot add students or send SMS.
 */
export const BLOCK_WHEN_RESTRICTED_KEY = 'blockWhenRestricted';
export const BlockWhenRestricted = () => SetMetadata(BLOCK_WHEN_RESTRICTED_KEY, true);
