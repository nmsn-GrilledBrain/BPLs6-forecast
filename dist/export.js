/* Render the share card locally, including selections that are still blank. */
window.exportPrediction = async function exportPrediction({ game, number, date, teams, matches }) {
  if (document.fonts) await document.fonts.ready;
  const width = 1080;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("画像を作成できませんでした。");

  const palette = {
    page: "#f4f4f1", paper: "#ffffff", ink: "#171918", accent: "#ff691d",
    line: "#d5d7d1", gray: "#535953", blank: "#686c66"
  };
  const sans = '"Hiragino Sans", "Yu Gothic", Meiryo, "Noto Sans JP", sans-serif';
  const condensed = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  const draw = [];
  const margin = 44;
  const cardWidth = width - 2 * margin;
  const half = cardWidth / 2;
  const pad = 25;
  const segment = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("ja", { granularity: "grapheme" })
    : null;

  function font(size, weight, face) {
    return weight + " " + size + "px " + face;
  }
  function rect(x, y, w, h, color) {
    draw.push(() => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    });
  }
  function label(value, x, y, size, weight = 600, color = palette.ink, face = sans) {
    draw.push(() => {
      ctx.font = font(size, weight, face);
      ctx.fillStyle = color;
      ctx.textBaseline = "top";
      ctx.fillText(value, x, y);
    });
  }
  function wrap(value, maxWidth, size, weight, face) {
    ctx.font = font(size, weight, face);
    const rows = [];
    for (const paragraph of String(value).split(/\r?\n/u)) {
      let row = "";
      for (const word of paragraph.match(/\s+|[\x21-\x7e]+|[^\x00-\x7f]+/gu) || []) {
        if (row && ctx.measureText(row + word).width <= maxWidth) {
          row += word;
          continue;
        }
        if (/^\s+$/u.test(word)) continue;
        if (row && /^[\x21-\x7e]+$/u.test(word) && ctx.measureText(word).width <= maxWidth) {
          rows.push(row.trimEnd());
          row = word;
          continue;
        }
        const characters = segment ? Array.from(segment.segment(word), part => part.segment) : Array.from(word);
        for (const character of characters) {
          if (row && ctx.measureText(row + character).width > maxWidth) {
            rows.push(row.trimEnd());
            row = "";
          }
          row += character;
        }
      }
      rows.push(row.trimEnd());
    }
    return rows;
  }
  function block(value, x, y, maxWidth, size, weight, color, lineHeight, face = sans) {
    const rows = wrap(value, maxWidth, size, weight, face);
    rows.forEach((row, index) => label(row, x, y + index * lineHeight, size, weight, color, face));
    return y + rows.length * lineHeight;
  }

  const fixture = /^\d+$/.test(String(number)) ? "第" + number + "試合" : String(number ?? "");
  rect(0, 0, width, 187, palette.ink);
  rect(0, 0, 14, 187, palette.accent);
  label("BEMANI PRO LEAGUE   /   SEASON 6", margin, 29, 25, 700, palette.accent, condensed);
  label("選曲予想", margin - 2, 74, 76, 900, palette.paper);
  const gameFont = font(40, 800, condensed);
  ctx.font = gameFont;
  const gameWidth = ctx.measureText(game).width;
  rect(width - margin - gameWidth - 44, 81, gameWidth + 44, 64, palette.accent);
  label(game, width - margin - gameWidth - 22, 92, 40, 800, palette.ink, condensed);

  let y = 223;
  y = block(["レギュラーステージ", fixture, date].filter(Boolean).join("   /   "),
    margin, y, cardWidth, 27, 700, palette.gray, 40);
  y += 14;
  const nameWidth = half - 60;
  const teamRows = teams.map(name => wrap(name, nameWidth, 42, 800, sans));
  const teamHeight = Math.max(...teamRows.map(rows => rows.length)) * 55;
  teamRows.forEach((rows, i) => {
    rows.forEach((row, r) => label(row, margin + i * half + (i ? pad : 0), y + r * 55, 42, 800));
  });
  label("vs", margin + half - 45, y + 12, 25, 800, palette.gray, condensed);
  y += teamHeight + 24;

  for (const match of matches) {
    const cardY = y;
    const layersStart = draw.length;
    y = block(String(match.label), margin + pad, y + 18, cardWidth - 2 * pad,
      32, 800, palette.paper, 42);
    if (match.condition) {
      y = block(String(match.condition), margin + pad, y, cardWidth - 2 * pad,
        25, 600, "#eceee9", 37);
    }
    y += 15;
    const headerEnd = y;
    const sidesEnd = match.sides.map((side, i) => {
      const x = margin + half * i + pad;
      const available = half - 2 * pad;
      let top = y + 22;
      top = block(teams[i], x, top, available, 24, 800, palette.gray, 34);
      const playerNames = (side.players.length ? side.players : [""]).map(name => name || "未選択");
      top = block(playerNames.join("  /  "), x, top + 6, available, 31, 700,
        side.players.some(Boolean) ? palette.ink : palette.blank, 43);
      rect(x, top + 9, available, 2, palette.line);
      top += 25;
      const songs = side.songs.length ? side.songs : [""];
      songs.forEach((song, n) => {
        const hasSeveral = songs.length > 1;
        if (hasSeveral) label(String(n + 1).padStart(2, "0"), x, top + 6, 19, 700, palette.gray, condensed);
        const indent = hasSeveral ? 39 : 0;
        top = block(song || "選曲未入力", x + indent, top, available - indent, 30,
          song ? 700 : 500, song ? palette.ink : palette.blank, 42);
        if (n + 1 < songs.length) top += 11;
      });
      return top;
    });
    y = Math.max(...sidesEnd) + 17;
    rect(margin + half, headerEnd, 2, y - headerEnd, palette.line);
    if (match.fixed) {
      rect(margin, y, cardWidth, 2, palette.line);
      y = block(String(match.fixed), margin + pad, y + 14, cardWidth - 2 * pad,
        25, 600, palette.gray, 35) + 10;
    }
    const note = match.note?.trim();
    if (note) {
      rect(margin, y, cardWidth, 2, palette.line);
      label("備考", margin + pad, y + 15, 22, 700, palette.gray);
      y = block(note, margin + pad, y + 47, cardWidth - 2 * pad,
        27, 500, palette.ink, 37) + 13;
    }
    // The card height follows the measured content.
    const foreground = draw.splice(layersStart);
    rect(margin, cardY, cardWidth, y - cardY, palette.paper);
    rect(margin, cardY, cardWidth, headerEnd - cardY, palette.ink);
    rect(margin, cardY, 8, headerEnd - cardY, palette.accent);
    draw.push(...foreground);
    y += 25;
  }
  const height = Math.ceil(y + 15);
  // Keep very long, multiline notes within a practical canvas size.
  const scale = Math.min(1, 8000 / height);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = palette.page;
  ctx.fillRect(0, 0, width, height);
  draw.forEach(operation => operation());
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error("PNG画像を作成できませんでした。"));
  }, "image/png"));
};
