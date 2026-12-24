export interface OvertureAsset
{
  readonly url: string;
  readonly size: number;
  readonly etag: string;
  readonly bbox: readonly [number, number, number, number] | null;
}

/** Overture's revision suffix is numeric, including multiple revisions on the same date. */
export function compareOvertureReleases(first: string, second: string): number
{
  return first.slice(0, 10).localeCompare(second.slice(0, 10))
    || Number(first.slice(11)) - Number(second.slice(11));
}
