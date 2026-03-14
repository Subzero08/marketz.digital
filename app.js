const imageInput = document.getElementById('imageInput');
const processButton = document.getElementById('processButton');
const downloadButton = document.getElementById('downloadButton');
const colorCount = document.getElementById('colorCount');
const colorCountValue = document.getElementById('colorCountValue');
const cellSize = document.getElementById('cellSize');
const cellSizeValue = document.getElementById('cellSizeValue');
const legend = document.getElementById('legend');
const outputCanvas = document.getElementById('outputCanvas');
const outputCtx = outputCanvas.getContext('2d');

let loadedImage = null;

colorCount.addEventListener('input', () => {
  colorCountValue.textContent = colorCount.value;
});

cellSize.addEventListener('input', () => {
  cellSizeValue.textContent = cellSize.value;
});

imageInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) {
    loadedImage = null;
    processButton.disabled = true;
    return;
  }

  const image = await createImageBitmap(file);
  loadedImage = image;
  processButton.disabled = false;
  drawPreview(image);
});

processButton.addEventListener('click', () => {
  if (!loadedImage) return;
  generatePaintByNumbers(loadedImage, Number(colorCount.value), Number(cellSize.value));
});

downloadButton.addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = 'paint-by-numbers.png';
  link.href = outputCanvas.toDataURL('image/png');
  link.click();
});

function drawPreview(image) {
  const { width, height } = fitWithin(image.width, image.height, 1000, 750);
  outputCanvas.width = width;
  outputCanvas.height = height;
  outputCtx.clearRect(0, 0, width, height);
  outputCtx.drawImage(image, 0, 0, width, height);
}

function generatePaintByNumbers(image, k, cell) {
  const fit = fitWithin(image.width, image.height, 1000, 750);
  const width = fit.width;
  const height = fit.height;

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = width;
  tempCanvas.height = height;
  const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
  tempCtx.drawImage(image, 0, 0, width, height);
  const imageData = tempCtx.getImageData(0, 0, width, height);

  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);

  const cellColors = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      cellColors.push(averageCellColor(imageData, col * cell, row * cell, cell, cell));
    }
  }

  const palette = kMeansPalette(cellColors, k, 10);
  const cellIndices = cellColors.map((color) => closestColorIndex(color, palette));

  outputCanvas.width = width;
  outputCanvas.height = height;
  outputCtx.fillStyle = '#fff';
  outputCtx.fillRect(0, 0, width, height);

  outputCtx.strokeStyle = '#d0d0d0';
  outputCtx.lineWidth = 1;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const i = row * cols + col;
      const x = col * cell;
      const y = row * cell;
      const w = Math.min(cell, width - x);
      const h = Math.min(cell, height - y);

      outputCtx.strokeRect(x, y, w, h);

      const number = String(cellIndices[i] + 1);
      const fontSize = Math.max(9, Math.floor(cell * 0.5));
      outputCtx.font = `${fontSize}px sans-serif`;
      outputCtx.textAlign = 'center';
      outputCtx.textBaseline = 'middle';
      outputCtx.fillStyle = '#555';
      outputCtx.fillText(number, x + w / 2, y + h / 2);
    }
  }

  renderLegend(palette);
  downloadButton.disabled = false;
}

function fitWithin(sourceWidth, sourceHeight, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight, 1);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

function averageCellColor(imageData, startX, startY, width, height) {
  const { data } = imageData;
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  const endX = Math.min(startX + width, imageData.width);
  const endY = Math.min(startY + height, imageData.height);

  for (let y = startY; y < endY; y += 1) {
    for (let x = startX; x < endX; x += 1) {
      const idx = (y * imageData.width + x) * 4;
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      count += 1;
    }
  }

  if (!count) return [255, 255, 255];
  return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
}

function kMeansPalette(points, k, iterations) {
  if (!points.length) return [];

  const centroids = [];
  const usedIndices = new Set();
  while (centroids.length < Math.min(k, points.length)) {
    const idx = Math.floor(Math.random() * points.length);
    if (usedIndices.has(idx)) continue;
    usedIndices.add(idx);
    centroids.push([...points[idx]]);
  }

  for (let iter = 0; iter < iterations; iter += 1) {
    const clusters = centroids.map(() => ({ sum: [0, 0, 0], count: 0 }));

    points.forEach((point) => {
      const index = closestColorIndex(point, centroids);
      const cluster = clusters[index];
      cluster.sum[0] += point[0];
      cluster.sum[1] += point[1];
      cluster.sum[2] += point[2];
      cluster.count += 1;
    });

    centroids.forEach((centroid, idx) => {
      const cluster = clusters[idx];
      if (!cluster.count) return;
      centroid[0] = Math.round(cluster.sum[0] / cluster.count);
      centroid[1] = Math.round(cluster.sum[1] / cluster.count);
      centroid[2] = Math.round(cluster.sum[2] / cluster.count);
    });
  }

  return centroids;
}

function closestColorIndex(color, palette) {
  let winner = 0;
  let minDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < palette.length; i += 1) {
    const p = palette[i];
    const dr = color[0] - p[0];
    const dg = color[1] - p[1];
    const db = color[2] - p[2];
    const distance = dr * dr + dg * dg + db * db;

    if (distance < minDistance) {
      minDistance = distance;
      winner = i;
    }
  }

  return winner;
}

function renderLegend(palette) {
  legend.innerHTML = '';
  palette.forEach((color, i) => {
    const item = document.createElement('li');
    item.className = 'legend-item';

    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.backgroundColor = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;

    const label = document.createElement('span');
    label.textContent = `${i + 1}: rgb(${color[0]}, ${color[1]}, ${color[2]})`;

    item.append(swatch, label);
    legend.append(item);
  });
}
