import { SPECIFIC, SpecificId, specificFor } from "@/lib/muscles";

/*
 * The key under the 3D figure: the specific muscles that do the main work and the ones that help.
 * The figure colours the same muscles, solid for the main ones and a lighter wash for the helpers.
 * A muscle that sits under others (and so isn't drawn) is marked "deep".
 */
export function MuscleMap({ exerciseId }: { exerciseId: string }) {
  const work = specificFor(exerciseId);
  if (!work) return null;
  const names = (ids: SpecificId[]) =>
    ids.map((m) => SPECIFIC[m].name + (SPECIFIC[m].deep ? " (deep)" : "")).join(", ");

  return (
    <p className="muscle-map">
      <span className="mm-key">
        <span className="mm-swatch mm-main" aria-hidden="true" />
        <span>
          <strong>Main:</strong> {names(work.main)}
        </span>
      </span>
      {work.also.length > 0 && (
        <span className="mm-key">
          <span className="mm-swatch mm-also" aria-hidden="true" />
          <span>
            <strong>Helpers:</strong> {names(work.also)}
          </span>
        </span>
      )}
    </p>
  );
}
