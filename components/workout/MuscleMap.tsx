import { MUSCLES, MuscleId, musclesFor } from "@/lib/muscles";

/*
 * The key under the 3D figure: which muscles do the main work and which help.
 * The figure colours the same muscles, solid for the main ones and a lighter wash for the helpers.
 */
export function MuscleMap({ exerciseId }: { exerciseId: string }) {
  const work = musclesFor(exerciseId);
  if (!work) return null;
  const names = (ids: MuscleId[]) => ids.map((m) => MUSCLES[m].name).join(", ");

  return (
    <p className="muscle-map">
      <span className="mm-key">
        <span className="mm-swatch mm-main" aria-hidden="true" />
        <strong>Main:</strong> {names(work.main)}
      </span>
      {work.also.length > 0 && (
        <span className="mm-key">
          <span className="mm-swatch mm-also" aria-hidden="true" />
          <strong>Helpers:</strong> {names(work.also)}
        </span>
      )}
    </p>
  );
}
