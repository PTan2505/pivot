declare module "virtual:charts" {
  interface Series {
    name: string;
    values: number[];
  }
  export const charts: {
    columns(o: { title: string; labels: string[]; series: Series[]; mark?: number; height?: number }): string;
    pie(o: {
      title: string;
      slices: { name: string; value: number }[];
      middle?: [string, string];
      mark?: number;
    }): string;
  };
}
declare module "*.svg?raw" {
  const svg: string;
  export default svg;
}
declare module "*/chart.mjs" {
  export const browserScript: () => string;
}
