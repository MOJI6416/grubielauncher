export function eachRun(
  count: number,
  matches: (along: number) => boolean,
  write: (from: number, to: number) => void,
): void {
  let start = -1;
  for (let along = 0; along <= count; along += 1) {
    const active = along < count && matches(along);
    if (active && start < 0) start = along;
    if (!active && start >= 0) {
      write(start, along);
      start = -1;
    }
  }
}

export function eachRectangle(
  columns: number,
  rows: number,
  matches: (column: number, row: number) => boolean,
  write: (column: number, row: number, width: number, height: number) => void,
): void {
  const taken = new Uint8Array(columns * rows);
  const free = (column: number, row: number) =>
    !taken[row * columns + column] && matches(column, row);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (!free(column, row)) continue;

      let width = 1;
      while (column + width < columns && free(column + width, row)) width += 1;

      let height = 1;
      const rowFits = (next: number) => {
        for (let step = 0; step < width; step += 1) {
          if (!free(column + step, next)) return false;
        }
        return true;
      };
      while (row + height < rows && rowFits(row + height)) height += 1;

      for (let line = 0; line < height; line += 1) {
        const start = (row + line) * columns + column;
        taken.fill(1, start, start + width);
      }
      write(column, row, width, height);
      column += width - 1;
    }
  }
}
