import { TID } from "@/redactorium/constants/testIds";
import { SAMPLES } from "@/redactorium/lib/samples";

// One button per sample file, so each kind of user can see the tool on data like theirs.
export default function SamplePicker({ onSample }) {
  return (
    <div className="red-samples" role="group" aria-labelledby="red-samples-label">
      <span id="red-samples-label" className="red-samples-label">Try a sample:</span>
      {SAMPLES.map((s, i) => (
        <button key={s.id} type="button" className="text-action" data-sample={s.id}
          data-testid={i === 0 ? TID.useSampleBtn : undefined}
          onClick={(e) => { e.stopPropagation(); onSample(s.id); }}>{s.label}</button>
      ))}
    </div>
  );
}
