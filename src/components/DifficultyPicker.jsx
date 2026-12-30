import { TROPE_DIFFICULTIES } from '../data/tropeSettings.js';

export default function DifficultyPicker({ id, totalTropes, onChange }) {
  const custom = !TROPE_DIFFICULTIES.some((difficulty) => difficulty.totalTropes === totalTropes);
  return (
    <>
      <label htmlFor={id}>Game difficulty</label>
      <select id={id} value={totalTropes} onChange={(event) => onChange(Number(event.target.value))}>
        {TROPE_DIFFICULTIES.map((difficulty) => (
          <option key={difficulty.totalTropes} value={difficulty.totalTropes}>
            {difficulty.label} — {difficulty.totalTropes} tropes
          </option>
        ))}
        {custom && <option value={totalTropes}>Custom — {totalTropes} tropes</option>}
      </select>
      <p className="hint">
        Fewer unique tropes means more overlap between boards and generally quicker bingos. Boards always have 25
        spaces. Custom tropes are added on top; the available genre pool can limit the total.
      </p>
    </>
  );
}
