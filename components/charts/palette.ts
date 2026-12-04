// Data colours (fill + darker border of the same hue), matching globals.css.
export interface Swatch {
  fill: string;
  stroke: string;
}

export const SERIES = {
  list: [
    { fill: "#3b82f6", stroke: "#1d4ed8" }, // blue
    { fill: "#22c55e", stroke: "#15803d" }, // green
    { fill: "#f97316", stroke: "#c2410c" }, // orange
    { fill: "#facc15", stroke: "#a16207" }, // yellow
    { fill: "#ef4444", stroke: "#b91c1c" }, // red
  ] as Swatch[],
  grey: { fill: "#d9d9d9", stroke: "#bdbdbd" } as Swatch,
};
