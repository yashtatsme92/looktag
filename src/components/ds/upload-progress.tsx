import { progressNow } from "@/lib/loading/progress";

/** 3px ink bar. Progress, not a skeleton. It shows as soon as a value exists. */
export function UploadProgress({ value }: { value: number | null }) {
  if (value == null) return null;
  const now = progressNow(value);
  return (
    <div
      className="upload-progress"
      role="progressbar"
      aria-label="Uploading photo"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={now}
    >
      <span style={{ width: `${now}%` }} />
    </div>
  );
}
