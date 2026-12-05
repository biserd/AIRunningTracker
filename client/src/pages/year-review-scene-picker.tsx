import { isReviewCityScene, reviewCityScenes, type ReviewCityScene } from "@shared/yearReviewNarrative";

export function ReviewScenePicker({ value, onChange }: { value: ReviewCityScene; onChange: (value: ReviewCityScene) => void }) {
  return <label className="recap-scene-picker">
    <span>Artwork city</span>
    <select className="recap-action" value={value} onChange={event => {
      if (isReviewCityScene(event.target.value)) onChange(event.target.value);
    }}>
      {Object.entries(reviewCityScenes).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
    </select>
  </label>;
}
